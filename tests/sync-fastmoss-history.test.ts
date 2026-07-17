import { expect, it } from "vitest";
import { generateFastMossHistoryModule, isPublishableFastMossBatch } from "../scripts/sync-fastmoss-history";
import { makeReport } from "./fixtures/report";
import { buildFastMossRecommendation } from "../app/lib/fastmoss/report";

function batch(validated = true) {
  return {
    candidates: [{
      report: makeReport(),
      ...(validated ? { fastMossValidation: {
        source: "fastmoss",
        checkedAt: "2026-07-17T01:00:00.000Z",
        verdict: "watch",
        reason: "已有真实成交，继续观察。",
        sales7dTotal: 10,
        topSales7d: 8,
        matches: [],
      } } : {}),
    }],
  };
}

it("generates a newest-first FastMoss history module", () => {
  const output = generateFastMossHistoryModule(["2026-07-16.json", "2026-07-17.json"]);

  expect(output.indexOf("2026-07-17.json")).toBeLessThan(output.indexOf("2026-07-16.json"));
  expect(output).toContain("STATIC_FASTMOSS_REPORTS");
  expect(output).toContain("buildFastMossRecommendation");
});

it("uses the FastMoss verdict and keeps its evidence on the historical report", () => {
  const report = buildFastMossRecommendation(makeReport(), {
    source: "fastmoss",
    checkedAt: "2026-07-17T01:00:00.000Z",
    verdict: "recommend",
    reason: "近7日销量达到测试门槛。",
    sales7dTotal: 350,
    topSales7d: 292,
    matches: [{ productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/1" }],
  });

  expect(report.verdict).toBe("recommend");
  expect(report.fastMossValidation).toMatchObject({ sales7dTotal: 350, matchedCount: 1 });
  expect(report.nextAction).toContain("安排样品测试");
});

it("publishes only batches whose every candidate has FastMoss validation", () => {
  expect(isPublishableFastMossBatch(batch())).toBe(true);
  expect(isPublishableFastMossBatch(batch(false))).toBe(false);
});

it("rejects a batch with incomplete FastMoss evidence instead of publishing it", () => {
  const value = batch() as { candidates: Array<{ fastMossValidation: Record<string, unknown> }> };
  delete value.candidates[0].fastMossValidation.reason;

  expect(() => isPublishableFastMossBatch(value)).toThrow("判断原因");
});
