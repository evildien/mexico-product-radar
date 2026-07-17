import { describe, expect, it } from "vitest";
import { buildTrendSummary } from "../app/lib/trends/summary";
import { makeReport } from "./fixtures/report";

describe("buildTrendSummary", () => {
  it("summarizes only recorded dates and evidence without extrapolation", () => {
    const reports = [
      makeReport({ date: "2026-07-17", slug: "motion-light", category: "智能家居电器", platforms: ["TK", "MKD"], verdict: "recommend", trend: { status: "rising", label: "上升", evidence: [] } }),
      makeReport({ date: "2026-07-17", slug: "smart-plug", category: "智能家居电器", platforms: ["TK"], verdict: "watch" }),
      makeReport({ date: "2026-07-14", slug: "luggage-scale", category: "旅行电子配件", platforms: ["TM"], verdict: "recommend", trend: { status: "stable", label: "稳定", evidence: [] } }),
    ];

    const summary = buildTrendSummary(reports);

    expect(summary).toMatchObject({
      reportCount: 3,
      dateCount: 2,
      earliestDate: "2026-07-14",
      latestDate: "2026-07-17",
      hasEnoughHistory: false,
      recommendCount: 2,
      watchCount: 1,
      risingCount: 1,
    });
    expect(summary.platforms).toEqual([
      { platform: "TK", count: 2 },
      { platform: "MKD", count: 1 },
      { platform: "TM", count: 1 },
    ]);
    expect(summary.categories).toEqual([
      { category: "智能家居电器", count: 2 },
      { category: "旅行电子配件", count: 1 },
    ]);
    expect(summary.recentReports.map((report) => report.slug)).toEqual(["motion-light", "smart-plug", "luggage-scale"]);
  });

  it("requires seven distinct recorded dates before claiming trend history", () => {
    const reports = Array.from({ length: 7 }, (_, index) => makeReport({ date: `2026-07-${String(index + 1).padStart(2, "0")}`, slug: `product-${index}` }));
    expect(buildTrendSummary(reports).hasEnoughHistory).toBe(true);
  });
});
