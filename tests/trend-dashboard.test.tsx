import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TrendDashboard } from "../app/components/trend-dashboard";
import type { FastMossHomepageBatch } from "../app/lib/fastmoss/static-data";
import { makeReport } from "./fixtures/report";

const batch: FastMossHomepageBatch = {
  date: "2026-07-17",
  checkedAt: "2026-07-17T01:08:47.833Z",
  candidates: [
    { rank: 1, slug: "motion-light", productZh: "USB-C充电式PIR人体感应灯", productEs: "Lámpara con sensor", verdict: "recommend", sales7dTotal: 350, topSales7d: 292, matchedCount: 2, reason: "真实成交达到门槛", risk: "续航虚标", requiredTitleGroups: [["lampara"], ["sensor"]], excludedTitleTerms: ["solar"], topProductUrl: "https://www.fastmoss.com/zh/e-commerce/detail/1" },
    { rank: 2, slug: "smart-plug", productZh: "Wi-Fi智能插座", productEs: "Enchufe inteligente", verdict: "watch", sales7dTotal: 101, topSales7d: 46, matchedCount: 8, reason: "销量未达强推荐", risk: "认证风险", requiredTitleGroups: [["enchufe"], ["wifi"]], excludedTitleTerms: [], topProductUrl: null },
  ],
};

describe("TrendDashboard", () => {
  it("shows verified snapshots and warns when history is too short for a trend curve", () => {
    const reports = [
      makeReport({ date: "2026-07-17", slug: "motion-light", product: { zh: "人体感应灯", es: "Lámpara", keywords: ["sensor"] }, platforms: ["TK", "MKD"], category: "智能家居电器", trend: { status: "rising", label: "上升", evidence: [] } }),
      makeReport({ date: "2026-07-14", slug: "luggage-scale", product: { zh: "便携行李秤", es: "Báscula", keywords: ["bascula"] }, platforms: ["TM"], category: "旅行电子配件" }),
    ];
    const html = renderToStaticMarkup(<TrendDashboard reports={reports} fastMossBatch={batch} />);

    expect(html).toContain("趋势与信号");
    expect(html).toContain("暂不生成长期趋势曲线");
    expect(html).toContain("近7日真实销量快照");
    expect(html).toContain("USB-C充电式PIR人体感应灯");
    expect(html).toContain("平台证据覆盖");
    expect(html).toContain("品类出现频次");
    expect(html).toContain("近期推荐记录");
    expect(html).toContain('href="/recommendations/motion-light"');
  });
});
