import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlatformDecisionDashboard } from "../app/components/platform-decision-dashboard";
import type { PlatformDecisionBatch } from "../app/lib/platform-decisions/types";

const batch: PlatformDecisionBatch = {
  date: "2026-07-17",
  checkedAt: "2026-07-17T13:20:00.000Z",
  decisions: [
    {
      channel: "tiktok-mx",
      slug: "motion-light",
      productZh: "USB-C 人体感应灯",
      productEs: "Lámpara con sensor",
      whyRecommended: "短视频能直观展示自动亮灯场景。",
      riskZh: "续航表现仍需用样品复核。",
      nextAction: "采购两个样品测试夜间感应。",
      validationSource: "fastmoss",
      status: "recommend",
      validation: {
        rank: 1,
        slug: "motion-light",
        productZh: "USB-C 人体感应灯",
        productEs: "Lámpara con sensor",
        verdict: "recommend",
        sales7dTotal: 328,
        topSales7d: 268,
        matchedCount: 2,
        reason: "外部市场已有成交。",
        risk: "续航虚标。",
        requiredTitleGroups: [["lampara"], ["sensor"]],
        excludedTitleTerms: ["solar"],
        topProductUrl: "https://www.fastmoss.com/zh/e-commerce/detail/1",
      },
    },
    {
      channel: "temu-mx",
      slug: "smart-plug",
      productZh: "Wi-Fi 智能插座",
      productEs: "Enchufe inteligente",
      whyRecommended: "价格带适合 Temu 的冲动购买。",
      riskZh: "NOM 认证成本需要先确认。",
      nextAction: "向供应商索取认证文件和报价。",
      validationSource: "fastmoss",
      status: "watch",
      validation: {
        rank: 2,
        slug: "smart-plug",
        productZh: "Wi-Fi 智能插座",
        productEs: "Enchufe inteligente",
        verdict: "watch",
        sales7dTotal: 106,
        topSales7d: 52,
        matchedCount: 8,
        reason: "外部市场有成交但强度一般。",
        risk: "NOM 认证风险。",
        requiredTitleGroups: [["enchufe"], ["wifi"]],
        excludedTitleTerms: ["regleta"],
        topProductUrl: null,
      },
    },
    {
      channel: "mercado-libre-mx",
      slug: "soap-dispenser",
      productZh: "红外感应皂液器",
      productEs: "Dispensador automático",
      whyRecommended: "家庭清洁场景和平台客群匹配。",
      riskZh: "泵体堵塞会带来售后风险。",
      nextAction: "先做连续出液和防水测试。",
      validationSource: "fastmoss",
      status: "reject",
      validation: {
        rank: 3,
        slug: "soap-dispenser",
        productZh: "红外感应皂液器",
        productEs: "Dispensador automático",
        verdict: "reject",
        sales7dTotal: 12,
        topSales7d: 7,
        matchedCount: 3,
        reason: "成交信号偏弱。",
        risk: "泵体堵塞。",
        requiredTitleGroups: [["dispensador"], ["sensor"]],
        excludedTitleTerms: ["cepillo"],
        topProductUrl: "https://www.fastmoss.com/zh/e-commerce/detail/3",
      },
    },
  ],
};

function render(value: PlatformDecisionBatch = batch, today = "2026-07-17") {
  return renderToStaticMarkup(<PlatformDecisionDashboard batch={value} today={today} />);
}

function cards(html: string) {
  return html.match(/<article class="platform-decision-card">[\s\S]*?<\/article>/g) ?? [];
}

describe("PlatformDecisionDashboard", () => {
  it("shows three equal platform decisions with the business essentials visible", () => {
    const html = render();
    const decisionCards = cards(html);

    expect(html).toContain("今日三平台新品建议");
    expect(html).toContain('<h1 id="platform-decision-title">今日三平台新品建议</h1>');
    expect(decisionCards).toHaveLength(3);
    expect(decisionCards.every((card) => card.includes('class="platform-decision-card__heading"'))).toBe(true);
    expect(html).not.toContain("platform-card__heading");
    expect(decisionCards[0]).toContain("TikTok Mexico");
    expect(decisionCards[0]).toContain("<h3>USB-C 人体感应灯</h3>");
    expect(decisionCards[0]).toContain("建议打样");
    expect(decisionCards[1]).toContain("Temu Mexico");
    expect(decisionCards[1]).toContain("Wi-Fi 智能插座");
    expect(decisionCards[1]).toContain("继续观察");
    expect(decisionCards[2]).toContain("Mercado Libre Mexico");
    expect(decisionCards[2]).toContain("红外感应皂液器");
    expect(decisionCards.every((card) => card.includes("查看详细依据"))).toBe(true);

    batch.decisions.forEach((decision, index) => {
      const visible = decisionCards[index].split("<details")[0];
      expect(visible).toContain(decision.whyRecommended);
      expect(visible).toContain(decision.riskZh);
      expect(visible).toContain(decision.nextAction);
      expect(visible).not.toContain(decision.validation?.risk);
    });
  });

  it("explains the shared FastMoss validation and avoids ranking language", () => {
    const html = render();
    const decisionCards = cards(html);

    expect(html).toContain("三个产品均已由 FastMoss 完成外部市场验证");
    expect(decisionCards[1]).toContain("FastMoss 当前提供的是外部市场验证信号，不是该平台官方销量。");
    expect(decisionCards[2]).toContain("FastMoss 当前提供的是外部市场验证信号，不是该平台官方销量。");
    expect(html).not.toMatch(/TOP|winner|SHORTLIST|LATEST VERIFIED DECISION|全局第一|rank/i);
  });

  it("labels an older batch as the most recent valid edition", () => {
    const html = render(batch, "2026-07-18");

    expect(html).toContain("最近一期三平台新品建议");
    expect(html).toContain("最近一次有效数据：2026-07-17");
    expect(html).not.toContain("今日三平台新品建议");
  });

  it("keeps a pending card neutral and does not link to a full analysis", () => {
    const pendingBatch: PlatformDecisionBatch = {
      ...batch,
      decisions: batch.decisions.map((decision, index) => index === 2
        ? { ...decision, status: "pending", validation: null }
        : decision),
    };
    const pendingCard = cards(render(pendingBatch))[2];

    expect(pendingCard).toContain("等待数据验证");
    expect(pendingCard).toContain("FastMoss 尚未完成验证，不能据此判断市场销量。");
    expect(pendingCard).not.toContain("建议打样");
    expect(pendingCard).not.toContain("查看完整产品分析");
    expect(pendingCard).not.toContain("/recommendations/soap-dispenser");
    const html = render(pendingBatch);
    expect(html).not.toContain("三个产品均已由 FastMoss 完成外部市场验证");
    expect(html).not.toContain("三个产品均已用 FastMoss 做外部市场验证");
    expect(html).toContain("本期候选正在按 FastMoss 外部市场信号逐一验证，缺失数据的产品不会给出打样结论。");
  });

  it("labels a rejected decision as not moving forward", () => {
    const rejectBatch: PlatformDecisionBatch = {
      ...batch,
      decisions: batch.decisions.map((decision, index) => index === 0
        ? { ...decision, status: "reject" }
        : decision),
    };
    const rejectedCard = cards(render(rejectBatch))[0];

    expect(rejectedCard).toContain("USB-C 人体感应灯");
    expect(rejectedCard).toContain("暂不推进");
    expect(rejectedCard).not.toContain("建议打样");
  });

  it("treats pending status as unvalidated even when validation data is present", () => {
    const inconsistentBatch: PlatformDecisionBatch = {
      ...batch,
      decisions: batch.decisions.map((decision, index) => index === 2
        ? { ...decision, status: "pending" }
        : decision),
    };
    const html = render(inconsistentBatch);
    const pendingCard = cards(html)[2];

    expect(pendingCard).toContain("等待数据验证");
    expect(pendingCard).not.toContain("查看完整产品分析");
    expect(pendingCard).not.toContain("/recommendations/soap-dispenser");
    expect(html).not.toContain("三个产品均已由 FastMoss 完成外部市场验证");
    expect(html).toContain("本期候选正在按 FastMoss 外部市场信号逐一验证，缺失数据的产品不会给出打样结论。");
  });

  it("treats zero matches as insufficient data instead of a sales conclusion", () => {
    const zeroMatchBatch: PlatformDecisionBatch = {
      ...batch,
      decisions: batch.decisions.map((decision, index) => index === 1 && decision.validation
        ? { ...decision, validation: { ...decision.validation, matchedCount: 0, sales7dTotal: 0, topSales7d: 0 } }
        : decision),
    };
    const temuCard = cards(render(zeroMatchBatch))[1];

    expect(temuCard).toContain("近 7 日相关销量：数据不足");
    expect(temuCard).not.toContain("近 7 日相关销量：0");
    expect(temuCard).not.toContain("头部商品销量：0");
  });

  it("renders FastMoss and analysis links only when their data exists", () => {
    const decisionCards = cards(render());

    expect(decisionCards[0]).toContain('href="https://www.fastmoss.com/zh/e-commerce/detail/1"');
    expect(decisionCards[0]).toContain('href="/recommendations/motion-light"');
    expect(decisionCards[1]).not.toContain("打开 FastMoss 头部商品");
    expect(decisionCards[1]).toContain('href="/recommendations/smart-plug"');
    expect(decisionCards[2]).toContain('href="https://www.fastmoss.com/zh/e-commerce/detail/3"');
    expect(decisionCards[2]).toContain('href="/recommendations/soap-dispenser"');
  });
});
