import { mkdir, open, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import type { MediaLink } from "../app/lib/recommendations/types";
import {
  buildFastMossVideoPaths,
  parseFastMossVideoRow,
  selectBestFastMossVideo,
  type FastMossVideoCandidate,
  type RawFastMossVideoRow,
} from "./fastmoss-video";

export type FastMossBrowserRunner = (args: string[], input?: string) => string | Promise<string>;

const VIDEO_ROWS_SCRIPT = `JSON.stringify(Array.from(document.querySelectorAll("a[href*='/media-source/video/']"))
  .map(anchor => {
    const container = anchor.closest("tr, li, [class*='card'], [class*='item']") || anchor.parentElement;
    return {
      sourceUrl: anchor.href || "",
      thumbnailUrl: container?.querySelector("img")?.src || "",
      text: container?.innerText?.trim() || ""
    };
  })
  .filter((row, index, rows) => row.sourceUrl && rows.findIndex(candidate => candidate.sourceUrl === row.sourceUrl) === index))`;

const DOWNLOAD_CONTROL_SCRIPT = `(() => {
  document.querySelectorAll("[data-codex-fastmoss-download]").forEach(element => element.removeAttribute("data-codex-fastmoss-download"));
  const control = Array.from(document.querySelectorAll("button, a")).find(element => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const visible = !element.hidden && element.getAttribute("aria-hidden") !== "true"
      && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0"
      && rect.width > 0 && rect.height > 0;
    return visible && /^(?:下载|下载视频|视频下载|Download)$/i.test(element.textContent?.trim() || "");
  });
  if (!control) return false;
  control.setAttribute("data-codex-fastmoss-download", "true");
  return true;
})()`;

interface ProductMatch {
  productUrl: string;
  sales7d: number;
}

export interface CollectFastMossReferenceVideoOptions {
  root: string;
  date: string;
  slug: string;
  productMatches: ProductMatch[];
  checkedAt: string;
  run: FastMossBrowserRunner;
}

function media(best: FastMossVideoCandidate, checkedAt: string, available: boolean, publicUrl?: string): MediaLink {
  return {
    type: "video",
    title: "FastMoss 最佳参考视频",
    url: available ? publicUrl! : best.sourceUrl,
    ...(best.thumbnailUrl ? { thumbnailUrl: best.thumbnailUrl } : {}),
    sourceUrl: best.sourceUrl,
    ...(best.author ? { author: best.author } : {}),
    ...(best.durationSeconds !== undefined ? { durationSeconds: best.durationSeconds } : {}),
    plays: best.plays,
    sales: best.sales,
    salesAmountMxn: best.salesAmountMxn,
    ...(best.publishedAt ? { publishedAt: best.publishedAt } : {}),
    note: available
      ? "按带货销量优先、播放量辅助自动选择"
      : "已找到参考视频，但本次暂未下载；可打开 FastMoss 来源查看",
    accessState: available ? "available" : "unverified",
    direct: available,
    checkedAt,
    sourceTitle: "FastMoss",
  };
}

async function validMp4(filePath: string): Promise<boolean> {
  let file;
  try {
    file = await open(filePath, "r");
    const stat = await file.stat();
    if (stat.size <= 12) return false;
    const header = Buffer.alloc(8);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    return bytesRead === 8 && header.subarray(4, 8).equals(Buffer.from("ftyp"));
  } catch {
    return false;
  } finally {
    try {
      await file?.close();
    } catch {
      // File-system cleanup errors are handled as an unavailable download.
    }
  }
}

async function removeInvalid(filePath: string): Promise<void> {
  if (await validMp4(filePath)) return;
  try {
    await unlink(filePath);
  } catch {
    // Missing or inaccessible partial files do not block recommendations.
  }
}

function rawRows(value: unknown): RawFastMossVideoRow[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is RawFastMossVideoRow => {
    if (!row || typeof row !== "object") return false;
    const candidate = row as Partial<RawFastMossVideoRow>;
    return typeof candidate.sourceUrl === "string"
      && candidate.sourceUrl.startsWith("https://www.fastmoss.com/")
      && candidate.sourceUrl.includes("/media-source/video/")
      && typeof candidate.thumbnailUrl === "string"
      && typeof candidate.text === "string";
  });
}

export async function collectFastMossReferenceVideo({
  root,
  date,
  slug,
  productMatches,
  checkedAt,
  run,
}: CollectFastMossReferenceVideoOptions): Promise<MediaLink | null> {
  const product = [...productMatches].sort((a, b) => b.sales7d - a.sales7d)[0];
  if (!product) return null;

  let best: FastMossVideoCandidate | null = null;
  let filePath = "";
  try {
    await run(["open", `${product.productUrl.split("#")[0]}#related_videos`]);
    await run(["wait", "500"]);
    const rows = rawRows(JSON.parse(await run(["eval", "--stdin"], VIDEO_ROWS_SCRIPT)));
    best = selectBestFastMossVideo(rows.map(parseFastMossVideoRow));
    if (!best) return null;

    const paths = buildFastMossVideoPaths(root, date, slug);
    filePath = paths.filePath;
    await mkdir(dirname(filePath), { recursive: true });
    if (await validMp4(filePath)) return media(best, checkedAt, true, paths.publicUrl);
    await removeInvalid(filePath);

    await run(["open", best.sourceUrl]);
    await run(["wait", "1500"]);
    const marked = await run(["eval", "--stdin"], DOWNLOAD_CONTROL_SCRIPT);
    if (marked !== "true") return media(best, checkedAt, false);

    await run(["download", "[data-codex-fastmoss-download='true']", filePath]);
    if (await validMp4(filePath)) return media(best, checkedAt, true, paths.publicUrl);
    await removeInvalid(filePath);
  } catch {
    if (filePath) await removeInvalid(filePath);
  }

  return best ? media(best, checkedAt, false) : null;
}
