import { expect, it } from "vitest";
import { mergeReportSources, mergeStaticReports } from "../app/lib/recommendations/all-static";
import { SAMPLE_REPORT } from "../app/lib/recommendations/sample";
import { makeDailyBrief } from "./fixtures/daily-brief";

it("merges nested daily products into legacy detail data", () => {
  const brief = makeDailyBrief();
  const reports = mergeStaticReports([SAMPLE_REPORT], [brief]);
  for (const recommendation of brief.recommendations) {
    expect(reports.some((report) => report.slug === recommendation.report.slug)).toBe(true);
  }
});

it("keeps database reports and static reports in the same archive", () => {
  const brief = makeDailyBrief();
  const databaseReport = makeDailyBrief().recommendations[0].report;
  const reports = mergeReportSources([databaseReport], [SAMPLE_REPORT], [brief]);

  expect(reports.some((report) => report.slug === databaseReport.slug)).toBe(true);
  expect(reports.some((report) => report.slug === SAMPLE_REPORT.slug)).toBe(true);
  expect(reports.filter((report) => report.slug === databaseReport.slug)).toHaveLength(1);
});

it("merges FastMoss-validated reports into the same history without duplicate slugs", () => {
  const fastMossReport = {
    ...makeDailyBrief().recommendations[0].report,
    date: "2026-07-17",
    slug: "fastmoss-history-product",
  };
  const reports = mergeStaticReports([SAMPLE_REPORT], [], [fastMossReport, fastMossReport]);

  expect(reports[0].slug).toBe(fastMossReport.slug);
  expect(reports.filter((report) => report.slug === fastMossReport.slug)).toHaveLength(1);
});
