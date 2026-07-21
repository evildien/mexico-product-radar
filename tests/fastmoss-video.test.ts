import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { MediaLink } from "../app/lib/recommendations/types";
import {
  buildFastMossVideoPaths,
  isFastMossVideo,
  mergeFastMossVideo,
  parseFastMossVideoRow,
  selectBestFastMossVideo,
  type FastMossVideoCandidate,
} from "../scripts/fastmoss-video";

describe("FastMoss video parsing", () => {
  it("recognizes the non-localized FastMoss API video path", () => {
    expect(isFastMossVideo({
      type: "video",
      title: "API video",
      url: "https://www.tiktok.com/@seller/video/123",
      sourceUrl: "https://www.fastmoss.com/media-source/video/123",
    })).toBe(true);
  });

  it.each([
    "https://www.fastmoss.com/media-source/video/",
    "https://www.fastmoss.com/media-source/video/123/anything",
  ])("rejects an incomplete or extended FastMoss video path: %s", (sourceUrl) => {
    expect(isFastMossVideo({
      type: "video",
      title: "Invalid API video",
      url: "https://www.tiktok.com/@seller/video/123",
      sourceUrl,
    })).toBe(false);
  });

  it("parses a FastMoss video row", () => {
    expect(parseFastMossVideoRow({
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/1",
      thumbnailUrl: "https://s.500fd.com/one.jpeg",
      text: "@seller-one\n10s\n销量 212\n销售额 MX$1.36万\n播放量 7.79万\n2026-06-13",
    })).toEqual({
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/1",
      thumbnailUrl: "https://s.500fd.com/one.jpeg",
      author: "@seller-one",
      durationSeconds: 10,
      sales: 212,
      salesAmountMxn: 13600,
      plays: 77900,
      publishedAt: "2026-06-13",
    });
  });

  it("parses flexible labels and inline author and duration tokens", () => {
    expect(parseFastMossVideoRow({
      sourceUrl: "video-inline",
      thumbnailUrl: "",
      text: "创作者 @seller-one · 时长 10s · 2026-06-13\n播放量： 1,234\n销量: 2K\n销售额：MX$1.5万",
    })).toMatchObject({
      author: "@seller-one",
      durationSeconds: 10,
      plays: 1234,
      sales: 2000,
      salesAmountMxn: 15000,
      publishedAt: "2026-06-13",
    });
  });

  it("supports 亿, 万, K, and M metric suffixes and defaults missing metrics to zero", () => {
    const parsed = parseFastMossVideoRow({
      sourceUrl: "video-2",
      thumbnailUrl: "",
      text: "@卖家_2\n销量 1.2K\n销售额 MX$2.5M\n播放量 1.1亿",
    });

    expect(parsed).toMatchObject({ sales: 1200, salesAmountMxn: 2500000, plays: 110000000 });
    expect(parseFastMossVideoRow({ sourceUrl: "video-3", thumbnailUrl: "", text: "无指标" }))
      .toMatchObject({ sales: 0, salesAmountMxn: 0, plays: 0 });
  });
});

describe("FastMoss video ranking", () => {
  const candidate = (overrides: Partial<FastMossVideoCandidate>): FastMossVideoCandidate => ({
    sourceUrl: "video",
    plays: 0,
    sales: 0,
    salesAmountMxn: 0,
    ...overrides,
  });

  it("ranks by sales, then plays, then newest publication date without mutating input", () => {
    const lowSalesHighPlays = candidate({ sourceUrl: "low-sales", sales: 9, plays: 999999 });
    const older = candidate({ sourceUrl: "older", sales: 10, plays: 100, publishedAt: "2026-06-12" });
    const newer = candidate({ sourceUrl: "newer", sales: 10, plays: 100, publishedAt: "2026-06-13" });
    const videos = [lowSalesHighPlays, older, newer];

    expect(selectBestFastMossVideo(videos)).toBe(newer);
    expect(videos).toEqual([lowSalesHighPlays, older, newer]);
    expect(selectBestFastMossVideo([])).toBeNull();
  });

  it("uses plays to break equal-sales ties", () => {
    const lowPlays = candidate({ sourceUrl: "low-plays", sales: 10, plays: 99 });
    const highPlays = candidate({ sourceUrl: "high-plays", sales: 10, plays: 100 });
    expect(selectBestFastMossVideo([lowPlays, highPlays])).toBe(highPlays);
  });
});

describe("FastMoss video paths", () => {
  it("builds deterministic local and public paths", () => {
    expect(buildFastMossVideoPaths(process.cwd(), "2026-07-17", "rechargeable-pir-light")).toEqual({
      filePath: resolve(process.cwd(), "public/media/fastmoss-videos", "2026-07-17", "rechargeable-pir-light.mp4"),
      publicUrl: "/media/fastmoss-videos/2026-07-17/rechargeable-pir-light.mp4",
    });
  });

  it.each([
    ["17-07-2026", "rechargeable-pir-light"],
    ["2026-07-17", "Rechargeable Light"],
  ])("rejects invalid date or slug", (date, slug) => {
    expect(() => buildFastMossVideoPaths(process.cwd(), date, slug))
      .toThrow("FastMoss视频路径参数无效");
  });
});

describe("FastMoss media merging", () => {
  it("replaces only existing FastMoss videos and is idempotent", () => {
    const image: MediaLink = { type: "image", title: "普通图片", url: "/image.jpg", sourceTitle: "FastMoss" };
    const oldFastMoss: MediaLink = {
      type: "video",
      title: "旧视频",
      url: "https://cdn.example.com/old.mp4",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/old",
      sourceTitle: "FastMoss",
    };
    const otherVideo: MediaLink = { type: "video", title: "其他视频", url: "/other.mp4", sourceTitle: "Other" };
    const nextFastMoss: MediaLink = {
      type: "video",
      title: "FastMoss",
      url: "https://cdn.example.com/new.mp4",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/new",
      sourceTitle: "FastMoss",
    };

    const merged = mergeFastMossVideo([image, oldFastMoss, otherVideo], nextFastMoss);
    expect(merged).toEqual([image, otherVideo, nextFastMoss]);
    expect(mergeFastMossVideo(merged, nextFastMoss)).toEqual(merged);
  });

  it("replaces FastMoss videos identified by controlled paths or source URLs regardless of display title", () => {
    const localVideo: MediaLink = {
      type: "video",
      title: "旧本地视频",
      url: "/media/fastmoss-videos/2026-07-17/rechargeable-pir-light.mp4",
      sourceTitle: "FastMoss 视频详情",
    };
    const sourceVideo: MediaLink = {
      type: "video",
      title: "旧来源视频",
      url: "https://cdn.example.com/reference.mp4",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/old",
      sourceTitle: "第三方展示标题",
    };
    const nextVideo: MediaLink = {
      type: "video",
      title: "新视频",
      url: "/media/fastmoss-videos/2026-07-17/rechargeable-pir-light.mp4",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/new",
      sourceTitle: "FastMoss",
    };

    expect(mergeFastMossVideo([localVideo, sourceVideo], nextVideo)).toEqual([nextVideo]);
  });
});
