/**
 * 调用 apibest.ai 的大模型为选品报告生成平台专项建议。
 *
 * 三条平台 prompt 并发执行，任一失败不阻塞其他。
 * 超时 30 s / 次，5xx / timeout 重试 1 次，4xx 不重试。
 *
 * Prompt 模板内联（绕过 vitest 跨文件函数引用问题）。
 */

import type { FastMossProductMatch } from "../../scripts/validate-fastmoss";
import type { IntelligenceResult, PlatformKey } from "./types";

const APIBEST_BASE = "https://apibest.ai/v1/chat/completions";
const MODEL = "gpt-5.6-sol";
const TIMEOUT_MS = 30_000;

// ---- Prompt helpers ----

function fmt(value: number | null | undefined, suffix = ""): string {
  if (value === null || value === undefined) return "数据暂未公开";
  return `${value}${suffix}`;
}

function sharedRules(): string {
  return [
    "要求：",
    "- 纯中文，不加 markdown 标记和编号",
    '- 数据标注为"数据暂未公开"的字段不要编造数值',
    "- 基于已知数据做合理推断，不虚构",
  ].join("\n");
}

interface PromptFields {
  title: string;
  priceMxn: number | null;
  rating: number | null;
  creatorOrderRate: number | null;
  sales7d: number;
  gmv7dMxn: number;
  totalSales: number;
  totalGmvMxn: number;
  relatedCreators: number;
  storeName: string;
}

function buildTikTokPrompt(f: PromptFields): string {
  return [
    "你是 TikTok Shop 墨西哥市场的商品选品专家。根据以下产品信息，给出 150-250 字的平台专项分析建议：",
    "",
    `- 产品名称：${f.title}`,
    `- 售价：${fmt(f.priceMxn, " MXN")}`,
    `- 店铺：${f.storeName}`,
    `- 评分：${fmt(f.rating, "/5")}`,
    `- 达人带货率：${fmt(f.creatorOrderRate, "%")}`,
    `- 近7天销量：${fmt(f.sales7d)}，GMV：${fmt(f.gmv7dMxn, " MXN")}`,
    `- 关联达人：${fmt(f.relatedCreators)}`,
    "",
    "请围绕以下方面分析：",
    "1. 该产品在 TikTok 上的短视频传播潜力",
    "2. 目标用户画像和痛点匹配度",
    "3. 采购成本与定价建议",
    "4. 达人合作与投流策略",
    "5. 近期的市场信号和增长机会",
    "",
    sharedRules(),
  ].join("\n");
}

function buildMLPrompt(f: PromptFields): string {
  return [
    "你是 Mercado Libre 墨西哥市场的商品选品专家。根据以下产品信息，给出 150-250 字的平台专项分析建议：",
    "",
    `- 产品名称：${f.title}`,
    `- 售价：${fmt(f.priceMxn, " MXN")}`,
    `- 店铺：${f.storeName}`,
    `- 评分：${fmt(f.rating, "/5")}`,
    `- 近7天销量：${fmt(f.sales7d)}，GMV：${fmt(f.gmv7dMxn, " MXN")}`,
    `- 累计销量：${fmt(f.totalSales)}，累计GMV：${fmt(f.totalGmvMxn, " MXN")}`,
    "",
    "请围绕以下方面分析：",
    "1. 墨西哥本地消费者的实际需求与购买场景",
    "2. 价格敏感度和价格带竞争力",
    "3. 平台搜索热度和竞争格局",
    "4. 物流适配与售后风险",
    "5. 站内推广机会（优惠券、套装、本地化标题）",
    "",
    sharedRules(),
  ].join("\n");
}

function buildTemuPrompt(f: PromptFields): string {
  return [
    "你是 Temu 墨西哥市场的商品选品专家。根据以下产品信息，给出 150-250 字的平台专项分析建议：",
    "",
    `- 产品名称：${f.title}`,
    `- 售价：${fmt(f.priceMxn, " MXN")}`,
    `- 店铺：${f.storeName}`,
    `- 评分：${fmt(f.rating, "/5")}`,
    `- 近7天销量：${fmt(f.sales7d)}，GMV：${fmt(f.gmv7dMxn, " MXN")}`,
    `- 累计销量：${fmt(f.totalSales)}，累计GMV：${fmt(f.totalGmvMxn, " MXN")}`,
    "",
    "请围绕以下方面分析：",
    "1. 低价定位与 Temu 用户匹配度",
    "2. 供应链优势与出厂价评估",
    "3. 同类竞品在 Temu 上的价格和销量表现",
    "4. 包邮策略下的利润空间",
    "5. 标题优化和主图吸引力的提升方向",
    "",
    sharedRules(),
  ].join("\n");
}

// ---- Public API ----

export async function generateIntelligence(
  match: FastMossProductMatch,
  platform: PlatformKey,
): Promise<IntelligenceResult | null> {
  const apiKey = process.env.APIBEST_API_KEY;
  if (!apiKey) return null;

  const fields: PromptFields = {
    title: match.title,
    priceMxn: match.priceMxn,
    rating: match.rating,
    creatorOrderRate: match.creatorOrderRate,
    sales7d: match.sales7d,
    gmv7dMxn: match.gmv7dMxn,
    totalSales: match.totalSales,
    totalGmvMxn: match.totalGmvMxn,
    relatedCreators: match.relatedCreators,
    storeName: match.storeName,
  };

  let prompt: string;
  switch (platform) {
    case "tiktok-mx": prompt = buildTikTokPrompt(fields); break;
    case "mercado-libre-mx": prompt = buildMLPrompt(fields); break;
    case "temu-mx": prompt = buildTemuPrompt(fields); break;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

      const response = await fetch(APIBEST_BASE, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 300,
          temperature: 0.3,
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      // 4xx: no retry
      if (response.status === 401 || response.status === 403 || response.status === 429) return null;
      if (response.status >= 400 && response.status < 500) return null;

      // 5xx: retry
      if (!response.ok) continue;

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { total_tokens?: number };
      };

      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text || text.length < 20) return null;

      return {
        platform,
        text,
        tokensUsed: data.usage?.total_tokens ?? 0,
      };
    } catch (err) {
      const isAbort = err instanceof DOMException && (err.name === "AbortError" || err.name === "TimeoutError");
      // or fallback for non-DOMException environments (Node.js)
      const isTimeout = err instanceof Error && err.name === "TimeoutError";
      if (isAbort || isTimeout) continue;
      // Other network errors: retry once
      if (attempt === 0) continue;
    }
  }

  return null;
}
