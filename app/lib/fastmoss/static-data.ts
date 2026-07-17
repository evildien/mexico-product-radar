import batch from "../../../data/inbox/validated/latest.json";
import type { Verdict } from "../recommendations/types";

export interface FastMossHomepageCandidate {
  rank: number;
  slug: string;
  productZh: string;
  productEs: string;
  verdict: Verdict;
  sales7dTotal: number;
  topSales7d: number;
  matchedCount: number;
  reason: string;
  risk: string;
  requiredTitleGroups: string[][];
  excludedTitleTerms: string[];
  topProductUrl: string | null;
}

export interface FastMossHomepageBatch {
  date: string;
  checkedAt: string;
  candidates: FastMossHomepageCandidate[];
}

const verdictOrder: Record<Verdict, number> = { recommend: 0, watch: 1, reject: 2 };

function asVerdict(value: string): Verdict {
  if (value === "recommend" || value === "watch" || value === "reject") return value;
  throw new Error(`FastMoss 首页数据结论无效：${value}`);
}

const candidates = batch.candidates.map((candidate) => {
  const validation = candidate.fastMossValidation;
  if (!validation) throw new Error(`FastMoss 首页数据缺少验证结果：${candidate.slug}`);
  return {
    rank: 0,
    slug: candidate.slug,
    productZh: candidate.report.product.zh,
    productEs: candidate.report.product.es,
    verdict: asVerdict(validation.verdict),
    sales7dTotal: validation.sales7dTotal,
    topSales7d: validation.topSales7d,
    matchedCount: validation.matches.length,
    reason: validation.reason,
    risk: candidate.report.risks[0] ?? "风险待复核",
    requiredTitleGroups: candidate.fastMossMatch.requiredTitleGroups,
    excludedTitleTerms: candidate.fastMossMatch.excludedTitleTerms,
    topProductUrl: validation.matches[0]?.productUrl ?? null,
  };
}).sort((left, right) => verdictOrder[left.verdict] - verdictOrder[right.verdict] || right.sales7dTotal - left.sales7dTotal)
  .map((candidate, index) => ({ ...candidate, rank: index + 1 }));

export const STATIC_FASTMOSS_BATCH: FastMossHomepageBatch = {
  date: batch.date,
  checkedAt: candidates.length ? batch.candidates.map((candidate) => candidate.fastMossValidation.checkedAt).sort().at(-1) ?? batch.importedAt : batch.importedAt,
  candidates,
};
