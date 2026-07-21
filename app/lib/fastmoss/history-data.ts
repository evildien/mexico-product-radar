import batch0 from "../../../data/inbox/validated/2026-07-20.json";
import batch1 from "../../../data/inbox/validated/2026-07-17.json";
import batch2 from "../../../data/inbox/validated/2026-07-16.json";
import type { RecommendationReport } from "../recommendations/types";
import { buildFastMossRecommendation } from "./report";

const batches = [batch0, batch1, batch2] as unknown as Array<{ candidates: Array<{ report: unknown; fastMossValidation: unknown }> }>;

export const STATIC_FASTMOSS_REPORTS: RecommendationReport[] = batches
  .flatMap((batch) => batch.candidates.map((candidate) => buildFastMossRecommendation(candidate.report, candidate.fastMossValidation)))
  .filter((report, index, reports) => reports.findIndex((item) => item.slug === report.slug) === index)
  .sort((left, right) => right.date.localeCompare(left.date));
