export const PLATFORMS = ["TK", "AMZ", "ML", "TM"] as const;

export type Platform = (typeof PLATFORMS)[number];
export type Verdict = "recommend" | "watch" | "reject";
export type TrendStatus = "hot" | "rising" | "stable";
export type MediaType = "image" | "video";
export type EvidenceGrade = "A" | "B" | "C" | "D";
export type SourceAccessState = "available" | "login-restricted" | "blocked" | "invalid" | "replaced" | "unverified";
export type SourceType = "official-platform" | "official-trend" | "licensed-third-party" | "independent-trend" | "manufacturer-spec" | "supplier-spec";
export type ClaimMetric = "price" | "sold" | "rating" | "reviews" | "discount" | "demand" | "trend" | "specification" | "cost" | "monthly-sales" | "monthly-revenue" | "fx";

export interface MonthlyRevenueEstimate {
  status: "available" | "unavailable";
  sourceProductUrl: string | null;
  period: string | null;
  estimatedMonthlyUnitsMin: number | null;
  estimatedMonthlyUnitsMax: number | null;
  unitPrice: number | null;
  unitPriceCurrency: string | null;
  mxnPerUsd: number | null;
  fxCapturedAt: string | null;
  fxSourceUrl: string | null;
  fxPublisher: string | null;
  method: string | null;
  confidence: "high" | "medium" | "low" | null;
  sourceUrls: string[];
  unavailableReason: string | null;
}

export function isPlatform(value: string): value is Platform {
  return PLATFORMS.includes(value as Platform);
}

export interface SourceLink {
  title: string;
  url: string;
  capturedAt: string;
  note?: string;
  publisher?: string;
  grade?: EvidenceGrade;
  sourceType?: SourceType;
  accessState?: SourceAccessState;
  supports?: ClaimMetric[];
  geo?: string;
  timeWindow?: string;
  checkedAt?: string;
  isEstimated?: boolean;
  replacementUrl?: string;
}

export interface TrendEvidence extends SourceLink {
  signal: string;
}

export interface MediaLink {
  type: MediaType;
  title: string;
  url: string;
  thumbnailUrl?: string;
  tiktokUrl?: string;
  sourceUrl?: string;
  author?: string;
  durationSeconds?: number;
  plays?: number;
  sales?: number;
  salesAmountMxn?: number;
  publishedAt?: string;
  note?: string;
  accessState?: SourceAccessState;
  direct?: boolean;
  checkedAt?: string;
  sourceTitle?: string;
}

export interface RecommendationReport {
  date: string;
  slug: string;
  product: {
    zh: string;
    es: string;
    keywords: string[];
  };
  category: string;
  scenarios: string[];
  audience: string[];
  platforms: Platform[];
  metrics: {
    price: number | null;
    averageSellingPrice: number | null;
    currency: string;
    sold: number | null;
    rating: number | null;
    reviews: number | null;
    discount: number | null;
  };
  monthlyRevenueEstimate?: MonthlyRevenueEstimate;
  trend: {
    status: TrendStatus;
    label: string;
    evidence: TrendEvidence[];
  };
  reasons: string[];
  supplyChain: {
    purchaseUsdMin: number | null;
    purchaseUsdMax: number | null;
    retailMxnMin: number | null;
    retailMxnMax: number | null;
    logistics?: string;
  };
  electronics: {
    battery: string;
    charging: string;
    chip: string;
  };
  risks: string[];
  nextAction: string;
  verdict: Verdict;
  fastMossValidation?: {
    checkedAt: string;
    verdict: Verdict;
    reason: string;
    sales7dTotal: number;
    topSales7d: number;
    matchedCount: number;
    topProductUrl?: string;
  };
  media: MediaLink[];
  intelligence?: string;
  sources: SourceLink[];
}

export interface RecommendationListItem {
  date: string;
  slug: string;
  productZh: string;
  productEs: string;
  keywords: string[];
  category: string;
  platforms: Platform[];
  price: number | null;
  currency: string;
  trendStatus: TrendStatus;
  verdict: Verdict;
}
