import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DailyRanking } from "../app/components/daily-ranking";
import { makeDailyBrief } from "./fixtures/daily-brief";

it("uses the unified platform decision dashboard and keeps the historical archive", async () => {
  const home = await readFile("app/page.tsx", "utf8");
  const component = await readFile("app/components/three-platform-brief.tsx", "utf8");
  const card = await readFile("app/components/platform-recommendation-card.tsx", "utf8");
  const dailyBrief = await readFile("app/components/daily-brief.tsx", "utf8");
  const detailPage = await readFile("app/recommendations/[slug]/page.tsx", "utf8");
  expect(home).toContain("<PlatformDecisionDashboard");
  expect(home).toContain("STATIC_PLATFORM_DECISION_BATCH");
  expect(home).not.toContain("FastMossValidationSection");
  expect(home).not.toContain("ThreePlatformBrief");
  expect(home).not.toContain("getLatestDailyBrief");
  expect(home).not.toContain("STATIC_FASTMOSS_BATCH");
  expect(home).toContain("const reports = await getAllReports();");
  expect(home.match(/\bawait\b/g) ?? []).toHaveLength(1);
  expect(home).toContain('<span className="eyebrow">ARCHIVE</span>');
  expect(home).toContain("<h2>历史推荐</h2>");
  expect(home).toContain('<div className="history-grid">');
  expect(component).toContain("三平台机会对比"); expect(component).toContain("platform-analysis-details");
  expect(card).toContain("TikTok Shop Mexico"); expect(card).toContain("Temu Mexico"); expect(card).toContain("Mercado Libre Mexico");
  expect(card).not.toContain("Amazon Mexico");
  expect(card).toContain("MonthlyRevenueCard");
  expect(dailyBrief).toContain("MonthlyRevenueCard");
  expect(detailPage).toContain("MonthlyRevenueCard");
});

it("scopes the platform decision heading and status styles to the new cards", async () => {
  const dashboard = await readFile("app/components/platform-decision-dashboard.tsx", "utf8");
  const styles = await readFile("app/globals.css", "utf8");

  expect(dashboard).toContain('className="platform-decision-card__heading"');
  expect(dashboard).toContain('<h1 id="platform-decision-title">');
  expect(styles).toContain(".platform-decision-card__heading{");
  expect(styles).not.toContain(".platform-decision-card>header{");
  expect(styles).toContain(".platform-decision-card__heading .status--recommend{color:var(--teal)}");
  expect(styles).toContain(".platform-decision-card__heading .status--watch{color:var(--amber)}");
  expect(styles).toContain(".platform-decision-card__heading .status--reject{color:var(--red)}");
  expect(styles).toContain(".platform-decision-card__heading .status--pending{color:var(--muted)}");
  expect(styles).toContain('section[aria-labelledby="platform-decision-title"] h1{');
});

it("labels the ranking with the latest brief date instead of today", () => {
  const brief = makeDailyBrief();
  const html = renderToStaticMarkup(createElement(DailyRanking, { brief }));
  const alternateHtml = renderToStaticMarkup(createElement(DailyRanking, {
    brief: { ...brief, date: "2099-12-31" },
  }));

  expect(html).toContain("LATEST THREE-CHANNEL RANKING");
  expect(html).toContain("最近一期三平台排名 · 2026-07-14");
  expect(alternateHtml).toContain("最近一期三平台排名 · 2099-12-31");
  expect(html).not.toContain("TODAY&#x27;S RANKING");
  expect(html).not.toContain("今日三个产品排名");
});
