import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildFastMossRecommendation } from "../app/lib/fastmoss/report";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isPublishableFastMossBatch(value: unknown): boolean {
  if (!isObject(value) || !Array.isArray(value.candidates) || value.candidates.length === 0) return false;
  return value.candidates.every((candidate) => {
    if (!isObject(candidate)) throw new Error("FastMoss 历史候选格式无效");
    if (!isObject(candidate.fastMossValidation)) return false;
    buildFastMossRecommendation(candidate.report, candidate.fastMossValidation);
    return true;
  });
}

export function generateFastMossHistoryModule(inputFiles: string[]): string {
  const files = [...inputFiles].sort((left, right) => right.localeCompare(left));
  const imports = files
    .map((file, index) => `import batch${index} from "../../../data/inbox/validated/${file}";`)
    .join("\n");
  const batches = files.map((_, index) => `batch${index}`).join(", ");
  const prefix = imports ? `${imports}\n` : "";
  return `${prefix}import type { RecommendationReport } from "../recommendations/types";\nimport { buildFastMossRecommendation } from "./report";\n\nconst batches = [${batches}] as unknown as Array<{ candidates: Array<{ report: unknown; fastMossValidation: unknown }> }>;\n\nexport const STATIC_FASTMOSS_REPORTS: RecommendationReport[] = batches\n  .flatMap((batch) => batch.candidates.map((candidate) => buildFastMossRecommendation(candidate.report, candidate.fastMossValidation)))\n  .filter((report, index, reports) => reports.findIndex((item) => item.slug === report.slug) === index)\n  .sort((left, right) => right.date.localeCompare(left.date));\n`;
}

export async function syncFastMossHistory(root: string): Promise<number> {
  const dataDir = resolve(root, "data/inbox/validated");
  await mkdir(dataDir, { recursive: true });
  const files = (await readdir(dataDir))
    .filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file))
    .sort();
  const publishable: string[] = [];
  for (const file of files) {
    const batch = JSON.parse(await readFile(resolve(dataDir, file), "utf8"));
    if (isPublishableFastMossBatch(batch)) publishable.push(file);
  }
  const outputPath = resolve(root, "app/lib/fastmoss/history-data.ts");
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, generateFastMossHistoryModule(publishable), "utf8");
  return publishable.length;
}

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  const root = resolve(dirname(scriptPath), "..");
  const count = await syncFastMossHistory(root);
  console.log(`已同步 ${count} 期 FastMoss 验证历史`);
}
