import config from "../../../data/platform-decisions/latest.json";
import {
  STATIC_FASTMOSS_BATCH,
  type FastMossHomepageBatch,
} from "../fastmoss/static-data";
import {
  PLATFORM_DECISION_CHANNELS,
  type PlatformDecisionBatch,
  type PlatformDecisionConfig,
  type PlatformDecisionConfigItem,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function requireText(item: Record<string, unknown>, field: string): string {
  const value = item[field];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`平台决策字段 ${field} 必须是非空文本`);
  }
  return value;
}

function validateConfig(value: unknown): PlatformDecisionConfig {
  if (!isRecord(value)) throw new Error("平台决策配置必须是对象");
  const date = requireText(value, "date");
  const decisions = value.decisions;
  const platformMessage = "平台决策必须恰好按 TikTok Mexico、Temu Mexico、Mercado Libre Mexico 顺序提供，不能缺失或重复";
  if (!Array.isArray(decisions) || decisions.length !== PLATFORM_DECISION_CHANNELS.length ||
    !decisions.every((item, index) => isRecord(item) && item.channel === PLATFORM_DECISION_CHANNELS[index])) {
    throw new Error(platformMessage);
  }

  const parsed = decisions.map((item, index): PlatformDecisionConfigItem => {
    if (!isRecord(item)) throw new Error(platformMessage);
    if (item.validationSource !== "fastmoss") {
      throw new Error(`平台决策 ${PLATFORM_DECISION_CHANNELS[index]} 的 validationSource 当前只能是 fastmoss`);
    }
    return {
      channel: PLATFORM_DECISION_CHANNELS[index],
      slug: requireText(item, "slug"),
      productZh: requireText(item, "productZh"),
      productEs: requireText(item, "productEs"),
      whyRecommended: requireText(item, "whyRecommended"),
      riskZh: requireText(item, "riskZh"),
      nextAction: requireText(item, "nextAction"),
      validationSource: "fastmoss",
    };
  });

  if (new Set(parsed.map((item) => item.slug)).size !== parsed.length) {
    throw new Error("平台决策 slug 不能重复");
  }
  return { date, decisions: parsed };
}

export function buildPlatformDecisionBatch(
  configValue: unknown,
  fastMossBatch: FastMossHomepageBatch,
): PlatformDecisionBatch {
  const platformConfig = validateConfig(configValue);
  const isSameDate = platformConfig.date === fastMossBatch.date;
  return {
    date: platformConfig.date,
    checkedAt: isSameDate ? fastMossBatch.checkedAt : null,
    decisions: platformConfig.decisions.map((item) => {
      const validation = isSameDate
        ? fastMossBatch.candidates.find((candidate) => candidate.slug === item.slug) ?? null
        : null;
      return {
        ...item,
        status: validation?.verdict ?? "pending",
        validation,
      };
    }),
  };
}

export const STATIC_PLATFORM_DECISION_BATCH = buildPlatformDecisionBatch(
  config,
  STATIC_FASTMOSS_BATCH,
);
