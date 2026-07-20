import { mkdir, open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MediaLink } from "../app/lib/recommendations/types";
import { FastMossApiError, listFastMossProductVideos, type FastMossApiVideo } from "./fastmoss-api";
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
  productId?: string;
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
  apiKey?: string;
  listVideos?: typeof listFastMossProductVideos;
}

function media(best: FastMossVideoCandidate, checkedAt: string, available: boolean, publicUrl?: string): MediaLink {
  const embedded = !available && Boolean(best.tiktokUrl);
  return {
    type: "video",
    title: "FastMoss 最佳参考视频",
    url: available ? publicUrl! : best.tiktokUrl ?? best.sourceUrl,
    ...(best.tiktokUrl ? { tiktokUrl: best.tiktokUrl } : {}),
    ...(best.thumbnailUrl ? { thumbnailUrl: best.thumbnailUrl } : {}),
    sourceUrl: best.sourceUrl,
    ...(best.author ? { author: best.author } : {}),
    ...(best.durationSeconds !== undefined ? { durationSeconds: best.durationSeconds } : {}),
    plays: best.plays,
    sales: best.sales,
    salesAmountMxn: best.salesAmountMxn,
    ...(best.publishedAt ? { publishedAt: best.publishedAt } : {}),
    note: available || embedded
      ? "按带货销量优先、播放量辅助自动选择"
      : "已找到参考视频，但本次暂未下载；可打开 FastMoss 来源查看",
    accessState: available || embedded ? "available" : "unverified",
    direct: available || embedded,
    checkedAt,
    sourceTitle: "FastMoss",
  };
}

function videoCandidate(video: FastMossApiVideo): FastMossVideoCandidate {
  const publishedAt = typeof video.createdAt === "string"
    ? video.createdAt.slice(0, 10)
    : new Date(video.createdAt < 10_000_000_000 ? video.createdAt * 1000 : video.createdAt).toISOString().slice(0, 10);
  return {
    sourceUrl: video.fastMossUrl,
    tiktokUrl: video.tikTokUrl,
    thumbnailUrl: video.coverUrl,
    author: video.creatorId ? `@${video.creatorId.replace(/^@/, "")}` : undefined,
    durationSeconds: video.durationSeconds,
    plays: video.playCount,
    sales: video.sales,
    salesAmountMxn: video.gmvMxn,
    ...(publishedAt ? { publishedAt } : {}),
  };
}

async function validMp4(filePath: string): Promise<boolean> {
  let file;
  try {
    file = await open(filePath, "r");
    const stat = await file.stat();
    const required = new Set(["ftyp", "moov", "mdat"]);
    let position = 0;
    while (position < stat.size) {
      const header = Buffer.alloc(8);
      if ((await file.read(header, 0, 8, position)).bytesRead !== 8) return false;
      const size32 = header.readUInt32BE();
      const type = header.toString("ascii", 4, 8);
      let boxSize = size32;
      let headerSize = 8;
      if (size32 === 1) {
        const extended = Buffer.alloc(8);
        if ((await file.read(extended, 0, 8, position + 8)).bytesRead !== 8) return false;
        const size64 = extended.readBigUInt64BE();
        if (size64 > BigInt(Number.MAX_SAFE_INTEGER)) return false;
        boxSize = Number(size64);
        headerSize = 16;
      } else if (size32 === 0) {
        boxSize = stat.size - position;
      }
      if (boxSize < headerSize || position + boxSize > stat.size) return false;
      required.delete(type);
      position += boxSize;
    }
    return position === stat.size && required.size === 0;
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

async function removeFile(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch {
    // Missing cleanup targets do not block recommendations.
  }
}

async function sourceMatches(filePath: string, sourceUrl: string): Promise<boolean> {
  try {
    const value = JSON.parse(await readFile(filePath, "utf8")) as { sourceUrl?: unknown };
    return value.sourceUrl === sourceUrl;
  } catch {
    return false;
  }
}

async function moveIfPresent(from: string, to: string): Promise<boolean> {
  try {
    await rename(from, to);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

async function replaceVideo(videoPart: string, filePath: string, sourcePart: string, sourcePath: string): Promise<void> {
  const videoBackup = `${filePath}.bak`;
  const sourceBackup = `${sourcePath}.bak`;
  await removeFile(videoBackup);
  await removeFile(sourceBackup);
  let oldVideo = false;
  let oldSource = false;
  let newVideo = false;
  let newSource = false;
  try {
    oldVideo = await moveIfPresent(filePath, videoBackup);
    oldSource = await moveIfPresent(sourcePath, sourceBackup);
    await rename(videoPart, filePath);
    newVideo = true;
    await rename(sourcePart, sourcePath);
    newSource = true;
  } catch (error) {
    if (newSource) await removeFile(sourcePath);
    if (newVideo) await removeFile(filePath);
    if (oldVideo) await rename(videoBackup, filePath);
    if (oldSource) await rename(sourceBackup, sourcePath);
    throw error;
  }
  await removeFile(videoBackup);
  await removeFile(sourceBackup);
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
  apiKey = process.env.FASTMOSS_API_KEY,
  listVideos = listFastMossProductVideos,
}: CollectFastMossReferenceVideoOptions): Promise<MediaLink | null> {
  const product = [...productMatches].sort((a, b) => b.sales7d - a.sales7d)[0];
  if (!product) return null;

  if (apiKey && product.productId) {
    try {
      const bestApiVideo = selectBestFastMossVideo((await listVideos(product.productId, apiKey)).map(videoCandidate));
      if (!bestApiVideo) return null;
      const paths = buildFastMossVideoPaths(root, date, slug);
      const sourcePath = `${paths.filePath}.source.json`;
      if (await validMp4(paths.filePath) && await sourceMatches(sourcePath, bestApiVideo.sourceUrl)) {
        return media(bestApiVideo, checkedAt, true, paths.publicUrl);
      }
      return media(bestApiVideo, checkedAt, false);
    } catch (error) {
      const reason = error instanceof FastMossApiError ? error.message : "unexpected error";
      console.warn(`[FastMoss] OpenAPI video lookup failed (${reason}); using browser fallback.`);
    }
  }

  let best: FastMossVideoCandidate | null = null;
  let filePath = "";
  let videoPart = "";
  let sourcePart = "";
  try {
    await run(["open", `${product.productUrl.split("#")[0]}#related_videos`]);
    await run(["wait", "500"]);
    const rows = rawRows(JSON.parse(await run(["eval", "--stdin"], VIDEO_ROWS_SCRIPT)));
    best = selectBestFastMossVideo(rows.map(parseFastMossVideoRow));
    if (!best) return null;

    const paths = buildFastMossVideoPaths(root, date, slug);
    filePath = paths.filePath;
    const sourcePath = `${filePath}.source.json`;
    videoPart = `${filePath}.part`;
    sourcePart = `${sourcePath}.part`;
    await mkdir(dirname(filePath), { recursive: true });
    if (await validMp4(filePath) && await sourceMatches(sourcePath, best.sourceUrl)) {
      return media(best, checkedAt, true, paths.publicUrl);
    }
    await removeFile(videoPart);
    await removeFile(sourcePart);

    await run(["open", best.sourceUrl]);
    await run(["wait", "1500"]);
    const marked = await run(["eval", "--stdin"], DOWNLOAD_CONTROL_SCRIPT);
    if (marked !== "true") return media(best, checkedAt, false);

    await run(["download", "[data-codex-fastmoss-download='true']", videoPart]);
    if (!await validMp4(videoPart)) {
      await removeFile(videoPart);
      return media(best, checkedAt, false);
    }
    await writeFile(sourcePart, `${JSON.stringify({ sourceUrl: best.sourceUrl })}\n`, "utf8");
    await replaceVideo(videoPart, filePath, sourcePart, sourcePath);
    return media(best, checkedAt, true, paths.publicUrl);
  } catch {
    if (videoPart) await removeFile(videoPart);
    if (sourcePart) await removeFile(sourcePart);
  }

  return best ? media(best, checkedAt, false) : null;
}
