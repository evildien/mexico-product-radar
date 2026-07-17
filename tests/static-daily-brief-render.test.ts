import { expect, it } from "vitest";
import { renderDailyBriefPage, renderPlatformDecisionHome } from "../app/lib/static-site/render";
import { SAMPLE_REPORT } from "../app/lib/recommendations/sample";
import { STATIC_PLATFORM_DECISION_BATCH } from "../app/lib/platform-decisions/static-data";
import type { PlatformDecisionBatch } from "../app/lib/platform-decisions/types";
import { makeDailyBrief } from "./fixtures/daily-brief";

it("renders all three platforms and the unique priority pick", () => {
  const brief = makeDailyBrief();
  const html = renderDailyBriefPage(brief, { basePath: "/mexico-product-radar" });
  for (const item of brief.recommendations) expect(html).toContain(item.report.product.zh);
  expect(html).toContain("Temu Mexico");
  expect(html).not.toContain("Amazon Mexico");
  expect(html).toContain("如果只能测试一个产品");
  expect(html).toContain("/mexico-product-radar/recommendations/");
  expect(html).toContain("数据可信度");
  expect(html).toContain("证据覆盖");
  expect(html).toContain("最后核查");
  expect(html).toContain("A级");
  expect(html).toContain("可访问");
  expect(html).toContain("墨西哥三平台选品简报");
  expect(html).not.toContain("新品简报");
  expect(html).toContain("LATEST THREE-CHANNEL RANKING");
  expect(html).toContain("最近一期三平台排名 · 2026-07-14");
  expect(html).not.toContain("TODAY'S RANKING");
  expect(html).not.toContain("今日三个产品排名");
});

it("renders the ranking date from the daily brief", () => {
  const brief = { ...makeDailyBrief(), date: "2099-12-31", slug: "2099-12-31" };
  const html = renderDailyBriefPage(brief, { basePath: "/mexico-product-radar" });

  expect(html).toContain("最近一期三平台排名 · 2099-12-31");
  expect(html).not.toContain("最近一期三平台排名 · 2026-07-14");
});

it("renders one equal decision card for each platform without the old homepage ranking", () => {
  const html = renderPlatformDecisionHome(STATIC_PLATFORM_DECISION_BATCH, [SAMPLE_REPORT], { basePath: "/mexico-product-radar" }, "2026-07-17");
  expect(html.match(/class="platform-decision-card"/g)).toHaveLength(3);
  for (const label of ["TikTok Mexico", "Temu Mexico", "Mercado Libre Mexico"]) expect(html).toContain(label);
  for (const decision of STATIC_PLATFORM_DECISION_BATCH.decisions) {
    expect(html).toContain(decision.productZh);
    expect(html).toContain(decision.whyRecommended);
    expect(html).toContain(decision.riskZh);
    expect(html).toContain(decision.nextAction);
  }
  expect(html).toContain("建议打样");
  expect(html).toContain("继续观察");
  expect(html).toContain("查看详细依据");
  expect(html).toContain("不是该平台官方销量");
  expect(html).not.toContain("LATEST VERIFIED DECISION");
  expect(html).not.toContain("SHORTLIST");
  expect(html).not.toContain("LATEST THREE-CHANNEL RANKING");
  expect(html).not.toContain("TOP 1");
  expect(html).not.toContain("ranking-panel");
  expect(html).not.toContain("fastmoss-decision");
  expect(html).not.toContain("candidate-comparison");
});

it("renders stale and pending data honestly and escapes decision copy", () => {
  const unsafeBatch: PlatformDecisionBatch = {
    ...STATIC_PLATFORM_DECISION_BATCH,
    decisions: STATIC_PLATFORM_DECISION_BATCH.decisions.map((decision, index) => index === 2 ? {
      ...decision,
      productZh: "<script>alert(1)</script>",
      whyRecommended: "家居 & 清洁",
      status: "pending",
      validation: null,
    } : decision),
  };
  const html = renderPlatformDecisionHome(unsafeBatch, [SAMPLE_REPORT], { basePath: "/mexico-product-radar" }, "2026-07-18");
  expect(html).toContain("最近一期三平台新品建议");
  expect(html).toContain("最近一次有效数据：2026-07-17");
  expect(html).toContain("等待数据验证");
  expect(html).toContain("FastMoss 尚未完成验证");
  expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  expect(html).toContain("家居 &amp; 清洁");
  expect(html).not.toContain("<script>alert(1)</script>");
});
