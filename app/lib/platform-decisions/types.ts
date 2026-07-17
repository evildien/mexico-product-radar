import { DAILY_CHANNELS, type DailyChannel } from "../daily-briefs/types";
import type { FastMossHomepageCandidate } from "../fastmoss/static-data";
import type { Verdict } from "../recommendations/types";

export const PLATFORM_DECISION_CHANNELS = DAILY_CHANNELS;

export const PLATFORM_DECISION_LABELS: Record<DailyChannel, string> = {
  "tiktok-mx": "TikTok Mexico",
  "temu-mx": "Temu Mexico",
  "mercado-libre-mx": "Mercado Libre Mexico",
};

export interface PlatformDecisionConfigItem {
  channel: DailyChannel;
  slug: string;
  productZh: string;
  productEs: string;
  whyRecommended: string;
  riskZh: string;
  nextAction: string;
  validationSource: "fastmoss";
}

export interface PlatformDecisionConfig {
  date: string;
  decisions: PlatformDecisionConfigItem[];
}

export interface PlatformDecisionItem extends PlatformDecisionConfigItem {
  status: Verdict | "pending";
  validation: FastMossHomepageCandidate | null;
}

export interface PlatformDecisionBatch {
  date: string;
  checkedAt: string | null;
  decisions: PlatformDecisionItem[];
}
