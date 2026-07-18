import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateReport } from "../app/lib/recommendations/validate";
import type { RecommendationReport, SourceLink } from "../app/lib/recommendations/types";
import type { FastMossValidation } from "./validate-fastmoss";
import { isFastMossVideo } from "./fastmoss-video";
import { syncFastMossHistory } from "./sync-fastmoss-history";

export interface WebResearchCandidate {
  slug: string;
  report: RecommendationReport;
  collectedBy: "codex-web";
  fastMossMatch: FastMossMatchProfile;
  fastMossValidation?: FastMossValidation;
}

export interface FastMossMatchProfile {
  query: string;
  requiredTitleGroups: string[][];
  excludedTitleTerms: string[];
}

export interface WebResearchPackage {
  candidates: WebResearchCandidate[];
}

export interface ImportedWebResearch {
  schemaVersion: 1;
  date: string;
  importedAt: string;
  collectedBy: "codex-web";
  candidates: WebResearchCandidate[];
  audit: {
    candidateCount: number;
    sourceCount: number;
    estimatedSourceCount: number;
    sourceUrls: string[];
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateSourceMetadata(source: SourceLink, label: string): void {
  if (!source.accessState) throw new Error(`${label}缺少 accessState`);
  if (typeof source.isEstimated !== "boolean") throw new Error(`${label}缺少 isEstimated`);
  if (!source.capturedAt) throw new Error(`${label}缺少 capturedAt`);
}

function validateFastMossMatchProfile(value: unknown, label: string): FastMossMatchProfile {
  if (!isObject(value) || typeof value.query !== "string" || value.query.trim() === "") throw new Error(`${label} FastMoss 匹配规则缺少查询词`);
  if (!Array.isArray(value.requiredTitleGroups) || value.requiredTitleGroups.length === 0 || value.requiredTitleGroups.some((group) =>
    !Array.isArray(group) || group.length === 0 || group.some((term) => typeof term !== "string" || term.trim() === "")
  )) throw new Error(`${label} FastMoss 匹配规则的必含词组无效`);
  if (!Array.isArray(value.excludedTitleTerms) || value.excludedTitleTerms.some((term) => typeof term !== "string" || term.trim() === "")) {
    throw new Error(`${label} FastMoss 匹配规则的排除词无效`);
  }
  return value as unknown as FastMossMatchProfile;
}

function normalizeFastMossTitle(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX");
}

export function titleMatchesFastMossProfile(title: string, profile: FastMossMatchProfile): boolean {
  const normalizedTitle = normalizeFastMossTitle(title);
  return profile.requiredTitleGroups.every((group) => group.some((term) => normalizedTitle.includes(normalizeFastMossTitle(term))))
    && profile.excludedTitleTerms.every((term) => !normalizedTitle.includes(normalizeFastMossTitle(term)));
}

function validateElectricChipScope(report: RecommendationReport, label: string): void {
  const power = `${report.electronics.battery} ${report.electronics.charging}`;
  if (!/(可充电|充电式|USB(?:-C)?(?:供电|充电)|市电供电|交流电|直流电|插电|电源供电|锂电池|纽扣电池|(?:AAA|AA)电池|battery|rechargeable|mains-powered|USB-powered)/i.test(power)) {
    throw new Error(`${label}必须是带电或用电产品，并提供明确供电依据`);
  }

  const chip = report.electronics.chip;
  const hasChip = /(芯片|MCU|控制器|控制板|微控制器|模组|传感器|E-?Marker|chip|controller|microcontroller|module|sensor)/i.test(chip);
  const deniesChip = /(?:无|不含|没有)(?:任何)?(?:芯片|电子控制|控制器|控制板|MCU|模组|传感器)/i.test(chip);
  const hypotheticalChip = /(?:可能|或许|如果|若(?:有|含)?).{0,30}(?:芯片|E-?Marker|MCU|控制器|模组|传感器)/i.test(chip);
  if (!hasChip || deniesChip || hypotheticalChip) throw new Error(`${label}芯片依据必须明确，不能只写可能存在`);
}

function validateFastMossValidation(value: unknown, label: string, profile: FastMossMatchProfile): FastMossValidation {
  if (!isObject(value) || value.source !== "fastmoss" || value.market !== "MX") throw new Error(`${label}格式无效`);
  if (typeof value.query !== "string" || value.query.trim() === "") throw new Error(`${label}缺少查询词`);
  if (value.query !== profile.query) throw new Error(`${label}查询词与匹配规则不一致`);
  if (typeof value.checkedAt !== "string" || Number.isNaN(Date.parse(value.checkedAt))) throw new Error(`${label}核查时间无效`);
  if (value.sourceUrl !== "https://www.fastmoss.com/zh/e-commerce/search") throw new Error(`${label}来源地址无效`);
  if (!(value.verdict === "recommend" || value.verdict === "watch" || value.verdict === "reject")) throw new Error(`${label}结论无效`);
  if (typeof value.reason !== "string" || value.reason.trim() === "") throw new Error(`${label}缺少判断原因`);
  for (const field of ["sales7dTotal", "topSales7d"] as const) {
    if (typeof value[field] !== "number" || !Number.isFinite(value[field]) || value[field] < 0) throw new Error(`${label}${field}无效`);
  }
  if (!Array.isArray(value.matches) || value.matches.length > 10) throw new Error(`${label}商品明细无效`);
  value.matches.forEach((match, index) => {
    const matchLabel = `${label}商品明细${index + 1}`;
    if (!isObject(match)) throw new Error(`${matchLabel}无效`);
    if (typeof match.title !== "string" || match.title.trim() === "" || typeof match.storeName !== "string" || match.storeName.trim() === "") throw new Error(`${matchLabel}名称无效`);
    if (!titleMatchesFastMossProfile(match.title, profile)) throw new Error(`${matchLabel}标题不符合匹配规则`);
    for (const [field, path] of [["productUrl", "/zh/e-commerce/detail/"], ["storeUrl", "/zh/shop-marketing/detail/"]] as const) {
      if (typeof match[field] !== "string") throw new Error(`${matchLabel}${field}无效`);
      const url = new URL(match[field]);
      if (url.protocol !== "https:" || url.hostname !== "www.fastmoss.com" || !url.pathname.startsWith(path)) throw new Error(`${matchLabel}${field}无效`);
    }
    for (const field of ["sales7d", "gmv7dMxn", "totalSales", "totalGmvMxn", "relatedCreators"] as const) {
      if (typeof match[field] !== "number" || !Number.isFinite(match[field]) || match[field] < 0) throw new Error(`${matchLabel}${field}无效`);
    }
    for (const field of ["priceMxn", "rating", "creatorOrderRate"] as const) {
      if (match[field] !== null && (typeof match[field] !== "number" || !Number.isFinite(match[field]) || match[field] < 0)) throw new Error(`${matchLabel}${field}无效`);
    }
  });
  return value as unknown as FastMossValidation;
}

export function validateWebResearchPackage(value: unknown): WebResearchPackage {
  if (!isObject(value) || !Array.isArray(value.candidates) || value.candidates.length === 0) {
    throw new Error("研究包必须包含至少一个 candidates");
  }

  const seen = new Set<string>();
  const candidates = value.candidates.map((candidate, index) => {
    if (!isObject(candidate)) throw new Error(`候选${index + 1}格式无效`);
    if (typeof candidate.slug !== "string" || candidate.slug.trim() === "") throw new Error(`候选${index + 1}缺少 slug`);
    if (candidate.collectedBy !== "codex-web") throw new Error(`候选${index + 1}的 collectedBy 必须是 codex-web`);
    if (seen.has(candidate.slug)) throw new Error(`研究包内存在重复 slug：${candidate.slug}`);
    seen.add(candidate.slug);

    const fastMossMatch = validateFastMossMatchProfile(candidate.fastMossMatch, `候选${index + 1}`);
    const report = validateReport(candidate.report);
    if (report.media.filter(isFastMossVideo).length > 1) {
      throw new Error(`候选${index + 1}每个商品最多一条 FastMoss 视频`);
    }
    if (report.slug !== candidate.slug) throw new Error(`候选${index + 1}的 slug 与 report.slug 不一致`);
    validateElectricChipScope(report, `候选${index + 1}`);
    const sources = [...report.sources, ...report.trend.evidence];
    if (sources.length === 0) throw new Error(`候选${index + 1}缺少来源`);
    sources.forEach((source, sourceIndex) => validateSourceMetadata(source, `候选${index + 1}来源${sourceIndex + 1}`));

    const fastMossValidation = candidate.fastMossValidation === undefined
      ? undefined
      : validateFastMossValidation(candidate.fastMossValidation, `候选${index + 1} FastMoss 验证`, fastMossMatch);
    return { slug: candidate.slug, report, collectedBy: "codex-web" as const, fastMossMatch, ...(fastMossValidation ? { fastMossValidation } : {}) };
  });

  return { candidates };
}

export function buildImportedWebResearch(pkg: WebResearchPackage, importedAt = new Date().toISOString()): ImportedWebResearch {
  const reports = pkg.candidates.flatMap(({ report }) => [...report.sources, ...report.trend.evidence]);
  const sourceUrls = [...new Set(reports.map((source) => source.url))];
  return {
    schemaVersion: 1,
    date: pkg.candidates[0].report.date,
    importedAt,
    collectedBy: "codex-web",
    candidates: pkg.candidates,
    audit: {
      candidateCount: pkg.candidates.length,
      sourceCount: reports.length,
      estimatedSourceCount: reports.filter((source) => source.isEstimated).length,
      sourceUrls,
    },
  };
}

export async function importWebResearch(root: string, inputFile: string, replace = false): Promise<{ outputFile: string; audit: ImportedWebResearch["audit"] }> {
  const inputPath = isAbsolute(inputFile) ? inputFile : resolve(root, inputFile);
  const pkg = validateWebResearchPackage(JSON.parse(await readFile(inputPath, "utf8")));
  const dates = new Set(pkg.candidates.map(({ report }) => report.date));
  if (dates.size !== 1) throw new Error("一个研究包只能包含同一日期的候选");

  const outputPath = resolve(root, "data/inbox/validated", `${pkg.candidates[0].report.date}.json`);
  if (!replace) {
    try {
      await readFile(outputPath);
      throw new Error(`待审核文件已存在，未覆盖：${relative(root, outputPath)}；如需替换请使用 --replace`);
    } catch (error) {
      if (error instanceof Error && !String(error.message).includes("ENOENT")) throw error;
    }
  }

  const imported = buildImportedWebResearch(pkg);
  const serialized = `${JSON.stringify(imported, null, 2)}\n`;
  const latestPath = resolve(dirname(outputPath), "latest.json");
  const publishLatest = imported.candidates.every((candidate) => candidate.fastMossValidation !== undefined);
  let latestDate: string | null = null;
  if (publishLatest) {
    try {
      const latest = JSON.parse(await readFile(latestPath, "utf8"));
      if (!isObject(latest) || typeof latest.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(latest.date)) throw new Error("首页最新研究包日期无效");
      latestDate = latest.date;
    } catch (error) {
      if (!isObject(error) || error.code !== "ENOENT") throw error;
    }
  }
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, serialized, "utf8");
  if (publishLatest && (latestDate === null || imported.date >= latestDate)) await writeFile(latestPath, serialized, "utf8");
  await syncFastMossHistory(root);
  return { outputFile: outputPath, audit: imported.audit };
}

function parseArgs(args: string[]): { inputFile: string; replace: boolean } {
  const inputFile = args.find((arg) => !arg.startsWith("--"));
  if (!inputFile) throw new Error("用法：npm run data:import-web -- data/inbox/YYYY-MM-DD.json [--replace]");
  return { inputFile, replace: args.includes("--replace") };
}

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  try {
    const { inputFile, replace } = parseArgs(process.argv.slice(2));
    const result = await importWebResearch(resolve(dirname(scriptPath), ".."), inputFile, replace);
    console.log(`已保存待审核研究包：${result.outputFile}`);
    console.log(JSON.stringify(result.audit, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "公网研究包导入失败");
    process.exitCode = 1;
  }
}
