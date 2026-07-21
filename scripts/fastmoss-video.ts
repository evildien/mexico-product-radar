import { resolve } from "node:path";
import type { MediaLink } from "../app/lib/recommendations/types";

const LOCAL_FASTMOSS_VIDEO = /^\/media\/fastmoss-videos\/\d{4}-\d{2}-\d{2}\/[a-z0-9]+(?:-[a-z0-9]+)*\.mp4$/;
const FASTMOSS_VIDEO_PATH = /^\/(?:zh\/)?media-source\/video\/[A-Za-z0-9_-]+\/?$/;

export function isFastMossVideo(item: MediaLink): boolean {
  if (item.type !== "video") return false;
  if (LOCAL_FASTMOSS_VIDEO.test(item.url)) return true;
  if (!item.sourceUrl) return false;
  try {
    const sourceUrl = new URL(item.sourceUrl);
    return sourceUrl.hostname === "www.fastmoss.com" && FASTMOSS_VIDEO_PATH.test(sourceUrl.pathname);
  } catch {
    return false;
  }
}

export interface RawFastMossVideoRow {
  sourceUrl: string;
  thumbnailUrl: string;
  text: string;
}

export interface FastMossVideoCandidate {
  sourceUrl: string;
  tiktokUrl?: string;
  thumbnailUrl?: string;
  author?: string;
  durationSeconds?: number;
  plays: number;
  sales: number;
  salesAmountMxn: number;
  publishedAt?: string;
}

function compactMetric(value?: string): number {
  const match = value?.replaceAll(",", "").match(/(\d+(?:\.\d+)?)\s*(亿|万|K|M)?/i);
  if (!match) return 0;

  const multipliers: Record<string, number> = { 亿: 1e8, 万: 1e4, K: 1e3, M: 1e6 };
  const decimals = match[1].split(".")[1]?.length ?? 0;
  return Number(match[1].replace(".", "")) * (multipliers[match[2]?.toUpperCase()] ?? 1) / 10 ** decimals;
}

export function parseFastMossVideoRow(row: RawFastMossVideoRow): FastMossVideoCandidate {
  const metric = (label: string) => row.text.match(new RegExp(`${label}\\s*[:：]?\\s*(?:MX\\$)?\\s*([\\d,.]+\\s*(?:亿|万|K|M)?)`, "i"))?.[1];
  const author = row.text.match(/(?:^|[^\p{L}\p{N}_.-])(@[\p{L}\p{N}_.-]+)/u)?.[1];
  const duration = row.text.match(/(?<!\d)(\d{1,4})\s*s(?![\p{L}\p{N}])/iu)?.[1];
  const publishedAt = row.text.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/)?.[1];

  return {
    sourceUrl: row.sourceUrl,
    ...(row.thumbnailUrl ? { thumbnailUrl: row.thumbnailUrl } : {}),
    ...(author ? { author } : {}),
    ...(duration ? { durationSeconds: Number(duration) } : {}),
    plays: compactMetric(metric("播放量")),
    sales: compactMetric(metric("销量")),
    salesAmountMxn: compactMetric(metric("销售额")),
    ...(publishedAt ? { publishedAt } : {}),
  };
}

export function selectBestFastMossVideo(videos: FastMossVideoCandidate[]): FastMossVideoCandidate | null {
  return [...videos].sort((a, b) =>
    b.sales - a.sales
    || b.plays - a.plays
    || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
  )[0] ?? null;
}

export function buildFastMossVideoPaths(root: string, date: string, slug: string): { filePath: string; publicUrl: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("FastMoss视频路径参数无效");
  }

  return {
    filePath: resolve(root, "public/media/fastmoss-videos", date, `${slug}.mp4`),
    publicUrl: `/media/fastmoss-videos/${date}/${slug}.mp4`,
  };
}

export function mergeFastMossVideo(media: MediaLink[], video: MediaLink): MediaLink[] {
  return [...media.filter((item) => !isFastMossVideo(item)), video];
}
