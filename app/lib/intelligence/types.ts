export type PlatformKey = "tiktok-mx" | "mercado-libre-mx" | "temu-mx";

export const PLATFORM_KEYS: PlatformKey[] = ["tiktok-mx", "mercado-libre-mx", "temu-mx"];

export interface IntelligenceResult {
  platform: PlatformKey;
  text: string;
  tokensUsed: number;
}
