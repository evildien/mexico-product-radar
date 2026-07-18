import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateDailyBrief } from "../app/lib/daily-briefs/validate";
import { validateReport } from "../app/lib/recommendations/validate";
import type { MediaLink, RecommendationReport, SourceAccessState, SourceLink } from "../app/lib/recommendations/types";

export type SourceCheckStatus = "reachable" | "unreachable";
export type SourceFailureClass = "http" | "redirect" | "timeout" | "network";

export interface SourceCheckResult {
  url: string;
  expectedAccessState: SourceAccessState | "unknown";
  status: SourceCheckStatus;
  httpStatus: number | null;
  finalUrl: string | null;
  checkedAt: string;
  durationMs: number;
  failureClass?: SourceFailureClass;
  error?: string;
}

export interface SourceVerificationAudit {
  checkedAt: string;
  results: SourceCheckResult[];
  summary: {
    total: number;
    reachable: number;
    unreachable: number;
    availableFailures: number;
  };
}

interface SourceCandidate {
  url: string;
  accessState?: SourceAccessState;
}

function addCandidate(candidates: Map<string, SourceCandidate>, source: SourceLink | MediaLink): void {
  const existing = candidates.get(source.url);
  if (existing?.accessState === "available" || source.accessState === undefined) return;
  candidates.set(source.url, { url: source.url, accessState: source.accessState });
}

function collectReportSources(candidates: Map<string, SourceCandidate>, report: RecommendationReport): void {
  report.sources.forEach((source) => addCandidate(candidates, source));
  report.trend.evidence.forEach((source) => addCandidate(candidates, source));
  report.media.forEach((media) => {
    if (!media.url.startsWith("/")) addCandidate(candidates, media);
  });
}

export async function collectSourceCandidates(root: string): Promise<SourceCandidate[]> {
  const candidates = new Map<string, SourceCandidate>();
  const reportsDir = resolve(root, "data/recommendations");
  const reportFiles = (await readdir(reportsDir).catch(() => [] as string[])).filter((file) => file.endsWith(".json"));
  for (const file of reportFiles) {
    collectReportSources(candidates, validateReport(JSON.parse(await readFile(resolve(reportsDir, file), "utf8"))));
  }

  const briefsDir = resolve(root, "data/daily-briefs");
  const briefFiles = (await readdir(briefsDir).catch(() => [] as string[])).filter((file) => file.endsWith(".json"));
  for (const file of briefFiles) {
    const brief = validateDailyBrief(JSON.parse(await readFile(resolve(briefsDir, file), "utf8")));
    brief.recommendations.forEach((item) => collectReportSources(candidates, item.report));
  }
  return [...candidates.values()].sort((left, right) => left.url.localeCompare(right.url));
}

export async function checkSource(
  candidate: SourceCandidate,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<SourceCheckResult> {
  const controller = new AbortController();
  const startedAt = Date.now();
  const checkedAt = new Date().toISOString();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetchImpl(candidate.url, {
      method: "GET",
      redirect: "follow",
      headers: { "user-agent": "mexico-product-radar-source-check/1.0" },
      signal: controller.signal,
    });
    const finalUrl = response.url || candidate.url;
    const isAuthRedirect = /\/(?:login|captcha|account-verification|verify)(?:[/?#]|$)/i.test(finalUrl);
    return {
      url: candidate.url,
      expectedAccessState: candidate.accessState ?? "unknown",
      status: response.ok && !isAuthRedirect ? "reachable" : "unreachable",
      httpStatus: response.status,
      finalUrl,
      checkedAt,
      durationMs: Date.now() - startedAt,
      ...(isAuthRedirect ? { failureClass: "redirect" as const, error: "跳转到认证或验证页面" } : response.ok ? {} : { failureClass: "http" as const }),
    };
  } catch (error) {
    return {
      url: candidate.url,
      expectedAccessState: candidate.accessState ?? "unknown",
      status: "unreachable",
      httpStatus: null,
      finalUrl: null,
      checkedAt,
      durationMs: Date.now() - startedAt,
      failureClass: timedOut ? "timeout" : "network",
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifySources(root: string, fetchImpl: typeof fetch = fetch): Promise<SourceCheckResult[]> {
  const candidates = await collectSourceCandidates(root);
  return Promise.all(candidates.map((candidate) => checkSource(candidate, fetchImpl)));
}

export function printResults(results: SourceCheckResult[], strict = false): void {
  for (const result of results) {
    const detail = result.httpStatus === null ? result.error ?? "请求失败" : "HTTP " + result.httpStatus;
    console.log("[" + result.status + "] " + result.expectedAccessState + " " + result.url + " (" + detail + ")");
  }
  const availableFailures = results.filter((result) => result.status === "unreachable" && result.expectedAccessState === "available");
  console.log("\\n核验 " + results.length + " 个唯一链接：" + results.filter((result) => result.status === "reachable").length + " 个可访问，" + results.filter((result) => result.status === "unreachable").length + " 个不可访问。");
  console.log("注意：可访问只代表 HTTP 请求成功，不代表页面中的价格、销量或趋势结论已被证明。");
  if (strict && availableFailures.length > 0) throw new Error(availableFailures.length + " 个标记为 available 的来源无法访问");
}

export function createAudit(results: SourceCheckResult[], checkedAt = new Date().toISOString()): SourceVerificationAudit {
  return {
    checkedAt,
    results,
    summary: {
      total: results.length,
      reachable: results.filter((result) => result.status === "reachable").length,
      unreachable: results.filter((result) => result.status === "unreachable").length,
      availableFailures: results.filter((result) => result.status === "unreachable" && result.expectedAccessState === "available").length,
    },
  };
}

export async function writeAuditFile(results: SourceCheckResult[], outputPath: string): Promise<void> {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(createAudit(results), null, 2) + "\n", "utf8");
}

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  const root = resolve(dirname(scriptPath), "..");
  const results = await verifySources(root);
  const outputFlagIndex = process.argv.indexOf("--out");
  const outputPath = outputFlagIndex >= 0 ? process.argv[outputFlagIndex + 1] : undefined;
  if (outputFlagIndex >= 0 && (!outputPath || outputPath.startsWith("--"))) throw new Error("--out 需要提供输出文件路径");
  if (outputPath) await writeAuditFile(results, resolve(root, outputPath));
  if (process.argv.includes("--json")) console.log(JSON.stringify(results, null, 2));
  else printResults(results, process.argv.includes("--strict"));
}
