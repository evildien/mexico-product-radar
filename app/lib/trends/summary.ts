import type { Platform, RecommendationReport } from "../recommendations/types";

const TREND_PLATFORMS = ["TK", "MKD", "TM"] as const satisfies readonly Platform[];

export function buildTrendSummary(reports: RecommendationReport[]) {
  const dates = [...new Set(reports.map((report) => report.date))].sort((left, right) => right.localeCompare(left));
  const categoryCounts = new Map<string, number>();
  for (const report of reports) categoryCounts.set(report.category, (categoryCounts.get(report.category) ?? 0) + 1);

  return {
    reportCount: reports.length,
    dateCount: dates.length,
    earliestDate: dates.at(-1) ?? null,
    latestDate: dates[0] ?? null,
    hasEnoughHistory: dates.length >= 7,
    recommendCount: reports.filter((report) => report.verdict === "recommend").length,
    watchCount: reports.filter((report) => report.verdict === "watch").length,
    risingCount: reports.filter((report) => report.trend.status === "rising").length,
    platforms: TREND_PLATFORMS.map((platform) => ({ platform, count: reports.filter((report) => report.platforms.includes(platform)).length })),
    categories: [...categoryCounts].map(([category, count]) => ({ category, count })).sort((left, right) => right.count - left.count || left.category.localeCompare(right.category, "zh-CN")),
    recentReports: [...reports].sort((left, right) => right.date.localeCompare(left.date) || left.slug.localeCompare(right.slug)).slice(0, 9),
  };
}
