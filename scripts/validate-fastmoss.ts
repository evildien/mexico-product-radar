import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { MediaLink, MonthlyRevenueEstimate, RecommendationReport } from "../app/lib/recommendations/types";
import { generateIntelligence as defaultGenerateIntelligence, type PromptFields } from "../app/lib/intelligence/generate";
import type { PlatformKey } from "../app/lib/intelligence/types";
import { mergeFastMossVideo } from "./fastmoss-video";
import { FastMossApiError, searchFastMossProducts, type FastMossApiProduct } from "./fastmoss-api";
import { collectFastMossReferenceVideo, type FastMossBrowserRunner } from "./fastmoss-video-browser";
import { titleMatchesFastMossProfile, validateWebResearchPackage, type FastMossMatchProfile, type WebResearchCandidate } from "./import-web-research";

export interface RawFastMossRow {
  cells: string[];
  productUrl: string;
  storeUrl: string;
}

export interface FastMossProductMatch {
  productId?: string;
  coverUrl?: string;
  title: string;
  productUrl: string;
  storeName: string;
  storeUrl: string;
  priceMxn: number | null;
  rating: number | null;
  creatorOrderRate: number | null;
  sales7d: number;
  gmv7dMxn: number;
  totalSales: number;
  totalGmvMxn: number;
  relatedCreators: number;
}

export interface FastMossValidation {
  source: "fastmoss";
  market: "MX";
  query: string;
  checkedAt: string;
  sourceUrl: "https://www.fastmoss.com/zh/e-commerce/search";
  verdict: "recommend" | "watch" | "reject";
  reason: string;
  sales7dTotal: number;
  topSales7d: number;
  matches: FastMossProductMatch[];
}

function compactNumber(value: string): number {
  const match = value.replaceAll(",", "").match(/[\d.]+/);
  if (!match) return 0;
  const multiplier = value.includes("亿") ? 100_000_000 : value.includes("万") ? 10_000 : 1;
  return Number(match[0]) * multiplier;
}

function nullableNumber(value: string | undefined): number | null {
  if (!value || value === "-") return null;
  const parsed = compactNumber(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseFastMossRow(row: RawFastMossRow): FastMossProductMatch {
  const productLines = row.cells[0]?.split("\n").map((line) => line.trim()).filter(Boolean) ?? [];
  const storeLines = row.cells[1]?.split("\n").map((line) => line.trim()).filter(Boolean) ?? [];
  const price = productLines.find((line) => line.startsWith("售价：MX$"))?.replace("售价：MX$", "");
  const rating = productLines.find((line) => /^[1-5](?:\.\d+)?$/.test(line));

  return {
    title: productLines[0] ?? "未知商品",
    productUrl: row.productUrl,
    storeName: storeLines[0] ?? "未知店铺",
    storeUrl: row.storeUrl,
    priceMxn: nullableNumber(price),
    rating: nullableNumber(rating),
    creatorOrderRate: nullableNumber(row.cells[2]),
    sales7d: compactNumber(row.cells[4] ?? ""),
    gmv7dMxn: compactNumber(row.cells[5] ?? ""),
    totalSales: compactNumber(row.cells[6] ?? ""),
    totalGmvMxn: compactNumber(row.cells[7] ?? ""),
    relatedCreators: compactNumber(row.cells[8] ?? ""),
  };
}

export function assessFastMossMatches(matches: FastMossProductMatch[]): Pick<FastMossValidation, "verdict" | "reason" | "sales7dTotal" | "topSales7d"> {
  const sales7dTotal = matches.reduce((sum, match) => sum + match.sales7d, 0);
  const topSales7d = Math.max(0, ...matches.map((match) => match.sales7d));
  if (topSales7d >= 100 || sales7dTotal >= 200) {
    return { verdict: "recommend", reason: "墨西哥站同类商品近7天销量达到测试门槛，有真实成交支撑。", sales7dTotal, topSales7d };
  }
  if (sales7dTotal > 0 || matches.length === 0) {
    return { verdict: "watch", reason: matches.length === 0 ? "未找到可核对商品，证据不足，不能据此否定候选。" : "已找到真实成交，但近7天销量尚未达到强推荐门槛。", sales7dTotal, topSales7d };
  }
  return { verdict: "reject", reason: "找到同类商品但近期没有成交，不建议进入当前测试批次。", sales7dTotal, topSales7d };
}

export function filterFastMossMatches(matches: FastMossProductMatch[], profile: FastMossMatchProfile): FastMossProductMatch[] {
  return matches.filter((match) => titleMatchesFastMossProfile(match.title, profile));
}

function browserCommand(): string {
  if (process.platform !== "win32") return "agent-browser";
  const appData = process.env.APPDATA ?? resolve(homedir(), "AppData", "Roaming");
  return resolve(appData, "npm", "node_modules", "agent-browser", "bin", "agent-browser-win32-x64.exe");
}

let browserBootstrapped = false;
const LOGIN_STATE_SCRIPT = `(document.body.innerText || "").includes("您当前是游客身份")
  || Array.from(document.querySelectorAll("div, span")).some((element) =>
    element.textContent?.trim() === "登录/注册" && element.getClientRects().length > 0)`;
const CAPTCHA_SCRIPT = `!!document.querySelector("iframe[src*='captcha'], [class*='captcha'], [id*='captcha']")`;

function runBrowser(args: string[], input?: string): Promise<string> {
  const loginBootstrapPath = resolve(dirname(fileURLToPath(import.meta.url)), "fastmoss-login-bootstrap.js");
  const launchArgs = ["--session", "fastmoss-validation", "--headed"];
  if (!browserBootstrapped || args[0] === "auth") launchArgs.push("--init-script", loginBootstrapPath);
  const browserArgs = [...launchArgs, ...args];
  return new Promise((resolveResult, reject) => {
    const child = spawn(browserCommand(), browserArgs, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    let settled = false;
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdout.destroy();
      child.stderr.destroy();
      if (error) reject(error);
      else {
        browserBootstrapped = true;
        resolveResult(stdout.trim());
      }
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(new Error(`FastMoss 浏览器命令超时：${args[0]}`));
    }, args[0] === "download" ? 120_000 : 45_000);
    child.on("error", (error) => finish(error));
    child.on("exit", (code) => finish(code === 0 ? undefined : new Error(stderr.trim() || stdout.trim() || `FastMoss 浏览器命令失败：${args[0]}`)));
    child.stdin.end(input);
  });
}

async function searchPageReady(run: FastMossBrowserRunner): Promise<boolean> {
  await run(["open", "https://www.fastmoss.com/zh/e-commerce/search"]);
  await run(["wait", "3000"]);
  await run(["press", "Escape"]);
  await run(["wait", "300"]);
  const searchVisible = await run(["eval", "--stdin"], `!!document.querySelector("input.ant-input[role='combobox']")`) === "true";
  const loggedOut = await run(["eval", "--stdin"], LOGIN_STATE_SCRIPT) === "true";
  return searchVisible && !loggedOut;
}

async function fastMossCaptchaVisible(run: FastMossBrowserRunner): Promise<boolean> {
  try {
    return await run(["eval", "--stdin"], CAPTCHA_SCRIPT) === "true";
  } catch {
    return false;
  }
}

export async function ensureFastMossSearchPage(run: FastMossBrowserRunner = runBrowser): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await searchPageReady(run)) return;
  }

  const currentUrl = await run(["get", "url"]);
  const loginVisible = await run(["eval", "--stdin"], `!!document.querySelector("input[type='password']")`) === "true";
  const loginEntryVisible = await run(["eval", "--stdin"], LOGIN_STATE_SCRIPT) === "true";
  if (!loginVisible && !loginEntryVisible && !/(?:login|sign-in|signin|auth)/i.test(currentUrl)) {
    throw new Error("FastMoss 搜索页结构已变化，已停止自动登录和数据写入。");
  }

  try {
    await run([
      "auth", "login", "fastmoss",
      "--username-selector", "#phone",
      "--password-selector", "#password",
      "--submit-selector", ".ant-modal button.ant-btn-primary",
    ]);
  } catch (error) {
    if (await fastMossCaptchaVisible(run)) {
      throw new Error("FastMoss 出现验证码，请在打开的浏览器中手动完成；系统不会绕过验证码。");
    }
    const message = error instanceof Error ? error.message : "";
    if (/(?:profile|credential).*?(?:missing|not found)|(?:missing|not found).*?(?:profile|credential)/i.test(message)) {
      throw new Error("FastMoss 登录已失效且本机尚未配置安全凭据。请先运行 npm.cmd run fastmoss:setup-auth；不要把密码发到聊天或写入项目文件。");
    }
    if (/(?:selector|#phone|#password).*?(?:timeout|timed out)|(?:timeout|timed out).*?(?:selector|#phone|#password)/i.test(message)) {
      throw new Error("FastMoss 登录页面未准备好或结构已变化，请稍后重试。");
    }
    throw new Error("FastMoss 自动登录失败，请稍后重试或手动检查登录状态。");
  }

  if (await searchPageReady(run)) return;
  if (await fastMossCaptchaVisible(run)) throw new Error("FastMoss 出现验证码，请在打开的浏览器中手动完成；系统不会绕过验证码。");
  throw new Error("FastMoss 自动登录后仍未进入商品搜索页；可能需要人工确认、账号验证或页面结构已变化。");
}

async function queryFastMossBrowser(query: string): Promise<FastMossProductMatch[]> {
  await ensureFastMossSearchPage();
  await runBrowser(["eval", "--stdin"], `document.querySelector(".ant-modal-close")?.click(); document.querySelector("input.ant-radio-button-input[value='MX']")?.click(); true`);
  let mexicoSelected = false;
  for (let attempt = 0; attempt < 5 && !mexicoSelected; attempt += 1) {
    await runBrowser(["wait", "1000"]);
    mexicoSelected = await runBrowser(["eval", "--stdin"], `document.querySelector("input.ant-radio-button-input[value='MX']")?.checked === true`) === "true";
  }
  if (!mexicoSelected) throw new Error("FastMoss 墨西哥市场筛选失败，已停止写入结果。");
  await runBrowser(["fill", "input.ant-input[role='combobox']", query]);
  await runBrowser(["press", "Enter"]);
  await runBrowser(["wait", "4000"]);

  const rows = JSON.parse(await runBrowser(["eval", "--stdin"], `Array.from(document.querySelectorAll("tbody tr"))
    .filter(row => row.querySelector("a[href*='/e-commerce/detail/']"))
    .slice(0, 10)
    .map(row => ({
      cells: Array.from(row.cells).map(cell => cell.innerText.trim()),
      productUrl: row.querySelector("a[href*='/e-commerce/detail/']")?.href || "",
      storeUrl: row.querySelector("a[href*='/shop-marketing/detail/']")?.href || ""
    }))`)) as RawFastMossRow[];
  return rows.filter((row) => row.productUrl.startsWith("https://www.fastmoss.com/")).map(parseFastMossRow);
}

export async function validateFastMossCandidate(candidate: WebResearchCandidate): Promise<WebResearchCandidate & { fastMossValidation: FastMossValidation }> {
  const query = candidate.fastMossMatch.query;
  const matches = filterFastMossMatches(await queryFastMoss(query), candidate.fastMossMatch);
  return {
    ...candidate,
    fastMossValidation: {
      source: "fastmoss",
      market: "MX",
      query,
      checkedAt: new Date().toISOString(),
      sourceUrl: "https://www.fastmoss.com/zh/e-commerce/search",
      ...assessFastMossMatches(matches),
      matches,
    },
  };
}

export interface FastMossQueryDependencies {
  apiKey?: string;
  apiSearch?: typeof searchFastMossProducts;
  browserSearch?: (query: string) => Promise<FastMossProductMatch[]>;
}

function apiProductMatch(product: FastMossApiProduct): FastMossProductMatch {
  return {
    productId: product.productId,
    coverUrl: product.coverUrl,
    title: product.title,
    productUrl: `https://www.fastmoss.com/zh/e-commerce/detail/${product.productId}`,
    storeName: product.shop.name,
    storeUrl: `https://www.fastmoss.com/zh/shop-marketing/detail/${product.shop.sellerId}`,
    priceMxn: product.priceMxn,
    rating: null,
    creatorOrderRate: null,
    sales7d: product.sales7d,
    gmv7dMxn: product.gmv7dMxn,
    totalSales: product.totalSales,
    totalGmvMxn: product.totalGmvMxn,
    relatedCreators: product.relatedCreators,
  };
}

export async function queryFastMoss(query: string, dependencies: FastMossQueryDependencies = {}): Promise<FastMossProductMatch[]> {
  const apiKey = dependencies.apiKey ?? process.env.FASTMOSS_API_KEY;
  const apiSearch = dependencies.apiSearch ?? searchFastMossProducts;
  const browserSearch = dependencies.browserSearch ?? queryFastMossBrowser;
  if (apiKey) {
    try {
      return (await apiSearch(query, apiKey)).map(apiProductMatch);
    } catch (error) {
      const reason = error instanceof FastMossApiError ? error.message : "unexpected error";
      console.warn(`[FastMoss] OpenAPI product search failed (${reason}); using browser fallback.`);
    }
  }
  return browserSearch(query);
}

export interface FastMossPackageDependencies {
  validateCandidate: typeof validateFastMossCandidate;
  collectVideo: typeof collectFastMossReferenceVideo;
  generateIntelligence?: typeof defaultGenerateIntelligence;
}

export const defaultDependencies: FastMossPackageDependencies = {
  validateCandidate: validateFastMossCandidate,
  collectVideo: collectFastMossReferenceVideo,
  generateIntelligence: defaultGenerateIntelligence,
};

function platformToKey(platform: string): PlatformKey | null {
  switch (platform) {
    case "TK": return "tiktok-mx";
    case "ML": return "mercado-libre-mx";
    case "TM": return "temu-mx";
    default: return null;
  }
}

function averageSellingPriceMxn(match: FastMossProductMatch): number | null {
  if (match.sales7d > 0 && match.gmv7dMxn > 0) {
    const value = match.gmv7dMxn / match.sales7d;
    if (Number.isFinite(value)) return Math.round(value * 100) / 100;
  }
  return null;
}

function toPromptFields(match: FastMossProductMatch): PromptFields {
  return {
    title: match.title,
    priceMxn: match.priceMxn,
    averageSellingPrice: averageSellingPriceMxn(match),
    rating: match.rating,
    creatorOrderRate: match.creatorOrderRate,
    sales7d: match.sales7d,
    gmv7dMxn: match.gmv7dMxn,
    totalSales: match.totalSales,
    totalGmvMxn: match.totalGmvMxn,
    relatedCreators: match.relatedCreators,
    storeName: match.storeName,
  };
}

function buildFastMossMonthlyRevenueEstimate(match: FastMossProductMatch, reportDate: string): MonthlyRevenueEstimate {
  const dailyAvg = match.sales7d > 0 ? match.sales7d / 7 : 0;
  const monthlyMin = Math.round(dailyAvg * 28);
  const monthlyMax = Math.round(dailyAvg * 31);
  const period = reportDate.slice(0, 7);
  return {
    status: "available",
    sourceProductUrl: match.productUrl ?? null,
    period,
    estimatedMonthlyUnitsMin: monthlyMin,
    estimatedMonthlyUnitsMax: monthlyMax,
    unitPrice: match.priceMxn ?? averageSellingPriceMxn(match),
    unitPriceCurrency: "MXN",
    mxnPerUsd: 17.5,
    fxCapturedAt: reportDate,
    fxSourceUrl: match.productUrl ?? null,
    fxPublisher: "FastMoss",
    method: `基于 FastMoss 墨西哥站近 7 天销量 ${match.sales7d} 件外推月销量，单价 ${match.priceMxn ?? averageSellingPriceMxn(match)} MXN，汇率 1 USD = 17.5 MXN。`,
    confidence: match.sales7d >= 100 ? "medium" : "low",
    sourceUrls: match.productUrl ? [match.productUrl] : [],
    unavailableReason: null,
  };
}

function mergeFastMossMetrics(report: RecommendationReport, match: FastMossProductMatch): RecommendationReport {
  const hasPrice = match.priceMxn !== null && match.priceMxn !== undefined;
  const monthlyRevenueEstimate = hasPrice || averageSellingPriceMxn(match) !== null
    ? buildFastMossMonthlyRevenueEstimate(match, report.date)
    : report.monthlyRevenueEstimate;
  return {
    ...report,
    metrics: {
      ...report.metrics,
      price: match.priceMxn ?? averageSellingPriceMxn(match) ?? report.metrics.price,
      currency: "MXN",
      sold: match.totalSales ?? report.metrics.sold ?? match.sales7d,
      averageSellingPrice: averageSellingPriceMxn(match),
    },
    supplyChain: {
      ...report.supplyChain,
      retailMxnMin: match.priceMxn ?? averageSellingPriceMxn(match) ?? report.supplyChain.retailMxnMin,
      retailMxnMax: match.priceMxn ?? averageSellingPriceMxn(match) ?? report.supplyChain.retailMxnMax,
    },
    monthlyRevenueEstimate,
  };
}

function mergeFastMossProductImage(
  media: MediaLink[],
  match: FastMossProductMatch | undefined,
  checkedAt: string,
): MediaLink[] {
  const retained = media.filter((item) => !(item.type === "image" && item.sourceTitle === "FastMoss 商品"));
  if (!match?.coverUrl) return retained;
  return [{
    type: "image",
    title: "FastMoss 头部商品主图",
    url: match.productUrl,
    thumbnailUrl: match.coverUrl,
    note: match.title,
    accessState: "available",
    direct: true,
    checkedAt,
    sourceTitle: "FastMoss 商品",
  }, ...retained];
}

export async function validateFastMossPackage(
  root: string,
  inputFile: string,
  replace = false,
  dependencies: FastMossPackageDependencies = defaultDependencies,
): Promise<string> {
  const inputPath = isAbsolute(inputFile) ? inputFile : resolve(root, inputFile);
  const pkg = validateWebResearchPackage(JSON.parse(await readFile(inputPath, "utf8")));
  const date = pkg.candidates[0].report.date;
  const outputPath = resolve(root, "data/inbox/fastmoss-validated", `${date}.json`);
  if (!replace && existsSync(outputPath)) throw new Error(`FastMoss 验证文件已存在，未覆盖：${relative(root, outputPath)}；如需替换请使用 --replace`);

  const candidates = [];
  for (const candidate of pkg.candidates) {
    const validated = await dependencies.validateCandidate(candidate);
    const match = validated.fastMossValidation.matches[0];
    const reportWithMetrics = match ? mergeFastMossMetrics(validated.report, match) : validated.report;
    const video = await dependencies.collectVideo({
      root,
      date: candidate.report.date,
      slug: candidate.report.slug,
      productMatches: validated.fastMossValidation.matches,
      checkedAt: validated.fastMossValidation.checkedAt,
      run: runBrowser,
    });
    const mediaWithProductImage = mergeFastMossProductImage(
      reportWithMetrics.media,
      validated.fastMossValidation.matches[0],
      validated.fastMossValidation.checkedAt,
    );
    const media = video === null ? mediaWithProductImage : mergeFastMossVideo(mediaWithProductImage, video);

    let intelligence: string | undefined;
    const generateIntel = dependencies.generateIntelligence ?? defaultGenerateIntelligence;
    if (match && generateIntel) {
      const primaryPlatform = candidate.report.platforms[0];
      const key = platformToKey(primaryPlatform);
      if (key) {
        try {
          const result = await generateIntel(toPromptFields(match), key);
          intelligence = result?.text ?? undefined;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`[intelligence] ${candidate.report.slug} 生成失败：${msg}`);
        }
      }
    }

    candidates.push({ ...validated, report: { ...reportWithMetrics, media, intelligence } });
  }
  const validatedPackage = validateWebResearchPackage({ candidates });
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify({ candidates: validatedPackage.candidates }, null, 2)}\n`, "utf8");
  return outputPath;
}

function parseArgs(args: string[]): { inputFile: string; replace: boolean } {
  const inputFile = args.find((arg) => !arg.startsWith("--"));
  if (!inputFile) throw new Error("用法：npm run data:validate-fastmoss -- data/inbox/YYYY-MM-DD.json [--replace]");
  return { inputFile, replace: args.includes("--replace") };
}

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  try {
    const { inputFile, replace } = parseArgs(process.argv.slice(2));
    const outputFile = await validateFastMossPackage(resolve(dirname(scriptPath), ".."), inputFile, replace);
    console.log(`FastMoss 验证完成：${outputFile}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "FastMoss 验证失败");
    process.exitCode = 1;
  }
}
