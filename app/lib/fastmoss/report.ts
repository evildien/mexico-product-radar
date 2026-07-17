import type { RecommendationReport, Verdict } from "../recommendations/types";
import { validateReport } from "../recommendations/validate";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function buildFastMossRecommendation(reportValue: unknown, validationValue: unknown): RecommendationReport {
  const report = validateReport(reportValue);
  if (!isObject(validationValue) || validationValue.source !== "fastmoss") throw new Error("FastMoss 验证格式无效");
  const verdict = validationValue.verdict;
  if (!(verdict === "recommend" || verdict === "watch" || verdict === "reject")) throw new Error("FastMoss 结论无效");
  if (typeof validationValue.checkedAt !== "string" || Number.isNaN(Date.parse(validationValue.checkedAt))) throw new Error("FastMoss 核查时间无效");
  if (typeof validationValue.reason !== "string" || validationValue.reason.trim() === "") throw new Error("FastMoss 判断原因无效");
  if (typeof validationValue.sales7dTotal !== "number" || typeof validationValue.topSales7d !== "number") throw new Error("FastMoss 销量无效");
  if (!Array.isArray(validationValue.matches)) throw new Error("FastMoss 匹配商品无效");
  const topMatch = validationValue.matches.find(isObject);
  const topProductUrl = typeof topMatch?.productUrl === "string" ? topMatch.productUrl : undefined;
  const nextAction = verdict === "recommend"
    ? "FastMoss 已确认达到测试门槛。下一步复核头部商品的价格、评论和产品形态，并安排样品测试。"
    : verdict === "watch"
      ? "FastMoss 已找到真实成交，但尚未达到强推荐门槛。继续观察近7日销量，暂不放大采购。"
      : "FastMoss 未显示近期有效成交。暂停该候选，等待新的需求证据后再复核。";
  return validateReport({
    ...report,
    verdict: verdict as Verdict,
    nextAction,
    fastMossValidation: {
      checkedAt: validationValue.checkedAt,
      verdict: verdict as Verdict,
      reason: validationValue.reason,
      sales7dTotal: validationValue.sales7dTotal,
      topSales7d: validationValue.topSales7d,
      matchedCount: validationValue.matches.length,
      ...(topProductUrl ? { topProductUrl } : {}),
    },
  });
}
