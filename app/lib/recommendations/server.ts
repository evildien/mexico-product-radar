import { getRecommendation, listRecommendations, type D1DatabaseLike } from "./repository";
import { STATIC_REPORTS } from "./static-data";
import type { RecommendationReport } from "./types";
import { STATIC_DAILY_BRIEFS } from "../daily-briefs/static-data";
import { mergeReportSources, mergeStaticReports } from "./all-static";
import { STATIC_FASTMOSS_REPORTS } from "../fastmoss/history-data";

function allStaticReports(): RecommendationReport[] {
  return mergeStaticReports(STATIC_REPORTS, STATIC_DAILY_BRIEFS, STATIC_FASTMOSS_REPORTS);
}

async function runtimeDb(): Promise<D1DatabaseLike | null> {
  try {
    // cloudflare:workers is only available in the Workers runtime; dynamic import keeps
    // local/static builds from failing when the module cannot be resolved.
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    const { env } = await import("cloudflare:workers");
    return (env as unknown as { DB?: D1DatabaseLike }).DB ?? null;
  } catch { return null; }
}

export async function getAllReports(): Promise<RecommendationReport[]> {
  const db = await runtimeDb();
  const staticReports = allStaticReports();
  if (!db) return staticReports;
  try {
    const reports = await listRecommendations(db, {});
    return mergeReportSources(reports, STATIC_REPORTS, STATIC_DAILY_BRIEFS, STATIC_FASTMOSS_REPORTS);
  } catch { return staticReports; }
}

export async function getReport(slug: string): Promise<RecommendationReport | null> {
  const fastMossReport = STATIC_FASTMOSS_REPORTS.find((report) => report.slug === slug);
  if (fastMossReport) return fastMossReport;
  const db = await runtimeDb();
  if (db) { try { const report = await getRecommendation(db, slug); if (report) return report; } catch { /* sample is available until migration */ } }
  return allStaticReports().find((report) => report.slug === slug) ?? null;
}
