import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  collectFastMossReferenceVideo,
  type FastMossBrowserRunner,
} from "../scripts/fastmoss-video-browser";

function box(type: string, payload = Buffer.alloc(0)): Buffer {
  const result = Buffer.alloc(8 + payload.length);
  result.writeUInt32BE(result.length);
  result.write(type, 4, 4, "ascii");
  payload.copy(result, 8);
  return result;
}

const MP4 = Buffer.concat([
  box("ftyp", Buffer.from("isom0000")),
  box("moov"),
  box("mdat", Buffer.from([1, 2, 3, 4])),
]);
const OLD_MP4 = Buffer.concat([
  box("ftyp", Buffer.from("isom0000")),
  box("moov"),
  box("mdat", Buffer.from([9, 8, 7, 6])),
]);
const roots: string[] = [];
const checkedAt = "2026-07-18T08:00:00.000Z";

async function tempRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "fastmoss-video-"));
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function rows() {
  return [
    {
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/low",
      thumbnailUrl: "https://cdn.example.com/low.jpg",
      text: "@low 10s 销量 5 播放量 9999 2026-07-17",
    },
    {
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/best",
      thumbnailUrl: "https://cdn.example.com/best.jpg",
      text: "@best 12s 销量 20 播放量 100 2026-07-16",
    },
  ];
}

function options(root: string, run: FastMossBrowserRunner) {
  return {
    root,
    date: "2026-07-18",
    slug: "rechargeable-pir-light",
    checkedAt,
    productMatches: [
      { productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/low", sales7d: 3 },
      { productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/top", sales7d: 30 },
    ],
    run,
  };
}

describe("collectFastMossReferenceVideo", () => {
  it("uses the FastMoss API video metadata as an embeddable TikTok video", async () => {
    const root = await tempRoot();
    const result = await collectFastMossReferenceVideo({
      ...options(root, async () => { throw new Error("browser should not run"); }),
      productMatches: [{ productId: "123", productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/123", sales7d: 30 }],
      apiKey: "test-key",
      listVideos: async () => [{
        productId: "123",
        videoId: "7523456789012345678",
        creatorId: "creator",
        sellerId: "seller",
        isAd: false,
        commentCount: 10,
        diggCount: 100,
        playCount: 5000,
        shareCount: 5,
        createdAt: "2026-07-19",
        sales: 50,
        gmvMxn: 14950,
        region: "MX",
        description: "Sensor light demo",
        coverUrl: "https://s.500fd.com/video/cover.webp",
        durationSeconds: 15,
        fastMossUrl: "https://www.fastmoss.com/zh/media-source/video/7523456789012345678",
        tikTokUrl: "https://www.tiktok.com/@creator/video/7523456789012345678",
      }],
    });

    expect(result).toMatchObject({
      url: "https://www.tiktok.com/@creator/video/7523456789012345678",
      tiktokUrl: "https://www.tiktok.com/@creator/video/7523456789012345678",
      accessState: "available",
      direct: true,
      sales: 50,
      plays: 5000,
    });
  });

  it("keeps millisecond API timestamps and stops on a valid empty video list", async () => {
    const root = await tempRoot();
    const browser = async () => { throw new Error("browser should not run"); };
    const base = {
      ...options(root, browser),
      productMatches: [{ productId: "123", productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/123", sales7d: 30 }],
      apiKey: "test-key",
    };

    await expect(collectFastMossReferenceVideo({ ...base, listVideos: async () => [] })).resolves.toBeNull();

    const result = await collectFastMossReferenceVideo({
      ...base,
      listVideos: async () => [{
        productId: "123", videoId: "99", creatorId: "creator", sellerId: "seller", isAd: false,
        commentCount: 0, diggCount: 0, playCount: 100, shareCount: 0,
        createdAt: 1765024218000, sales: 1, gmvMxn: 299, region: "MX",
        description: "demo", coverUrl: "https://s.500fd.com/video/cover.webp", durationSeconds: 10,
        fastMossUrl: "https://www.fastmoss.com/zh/media-source/video/99",
        tikTokUrl: "https://www.tiktok.com/@creator/video/99",
      }],
    });
    expect(result?.publishedAt).toBe("2025-12-06");
  });

  it("downloads one best video through the visible official control", async () => {
    const root = await tempRoot();
    const calls: Array<{ args: string[]; input?: string }> = [];
    const run: FastMossBrowserRunner = async (args, input) => {
      calls.push({ args, input });
      if (args[0] === "eval" && input?.includes("/media-source/video/")) {
        expect(input).toContain("closest(\"tr, li, [class*='card'], [class*='item']\")");
        expect(input).toContain("findIndex");
        return JSON.stringify(rows());
      }
      if (args[0] === "eval") {
        expect(input).toContain('querySelectorAll("button, a")');
        expect(input).toContain("getBoundingClientRect");
        expect(input).toContain("data-codex-fastmoss-download");
        return "true";
      }
      if (args[0] === "download") await writeFile(args[2], MP4);
      return "";
    };

    await expect(collectFastMossReferenceVideo(options(root, run))).resolves.toEqual({
      type: "video",
      title: "FastMoss 最佳参考视频",
      url: "/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4",
      thumbnailUrl: "https://cdn.example.com/best.jpg",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/best",
      author: "@best",
      durationSeconds: 12,
      plays: 100,
      sales: 20,
      salesAmountMxn: 0,
      publishedAt: "2026-07-16",
      note: "按带货销量优先、播放量辅助自动选择",
      accessState: "available",
      direct: true,
      checkedAt,
      sourceTitle: "FastMoss",
    });

    expect(calls.map(({ args }) => args)).toEqual([
      ["open", "https://www.fastmoss.com/zh/e-commerce/detail/top#related_videos"],
      ["wait", "500"],
      ["eval", "--stdin"],
      ["open", "https://www.fastmoss.com/zh/media-source/video/best"],
      ["wait", "1500"],
      ["eval", "--stdin"],
      ["download", "[data-codex-fastmoss-download='true']", join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4.part")],
    ]);
    const filePath = join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4");
    expect(await readFile(filePath)).toEqual(MP4);
    await expect(readFile(`${filePath}.part`)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(readFile(`${filePath}.source.json`, "utf8")).resolves.toBe(`${JSON.stringify({ sourceUrl: rows()[1].sourceUrl })}\n`);
  });

  it("reuses an existing valid MP4 without downloading again", async () => {
    const root = await tempRoot();
    const filePath = join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4");
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, MP4);
    await writeFile(`${filePath}.source.json`, `${JSON.stringify({ sourceUrl: rows()[1].sourceUrl })}\n`);
    const calls: string[][] = [];
    const run: FastMossBrowserRunner = async (args, input) => {
      calls.push(args);
      return args[0] === "eval" && input?.includes("/media-source/video/") ? JSON.stringify(rows()) : "";
    };

    const result = await collectFastMossReferenceVideo(options(root, run));

    expect(result).toMatchObject({ accessState: "available", direct: true });
    expect(calls.some(([command]) => command === "download")).toBe(false);
    expect(calls.some(([command, url]) => command === "open" && url.includes("/media-source/video/"))).toBe(false);
    expect(await readFile(filePath)).toEqual(MP4);
  });

  it("returns source metadata when no visible download control is found", async () => {
    const root = await tempRoot();
    const calls: string[][] = [];
    const run: FastMossBrowserRunner = (args, input) => {
      calls.push(args);
      if (args[0] === "eval" && input?.includes("/media-source/video/")) return JSON.stringify(rows());
      if (args[0] === "eval") return "false";
      return "";
    };

    await expect(collectFastMossReferenceVideo(options(root, run))).resolves.toMatchObject({
      url: "https://www.fastmoss.com/zh/media-source/video/best",
      thumbnailUrl: "https://cdn.example.com/best.jpg",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/best",
      author: "@best",
      sales: 20,
      note: "已找到参考视频，但本次暂未下载；可打开 FastMoss 来源查看",
      accessState: "unverified",
      direct: false,
    });
    expect(calls.some(([command]) => command === "download")).toBe(false);
  });

  it.each(["invalid file", "runner error"])("removes incomplete downloads after %s", async (failure) => {
    const root = await tempRoot();
    const filePath = join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4");
    const run: FastMossBrowserRunner = async (args, input) => {
      if (args[0] === "eval" && input?.includes("/media-source/video/")) return JSON.stringify(rows());
      if (args[0] === "eval") return "true";
      if (args[0] === "download") {
        await writeFile(args[2], Buffer.from("not an mp4"));
        if (failure === "runner error") throw new Error("download failed");
      }
      return "";
    };

    const result = await collectFastMossReferenceVideo(options(root, run));

    expect(result).toMatchObject({ accessState: "unverified", direct: false });
    await expect(readFile(filePath)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(readFile(`${filePath}.part`)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("does not reuse a truncated file that only contains ftyp", async () => {
    const root = await tempRoot();
    const filePath = join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4");
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, box("ftyp", Buffer.from("isom0000")));
    await writeFile(`${filePath}.source.json`, `${JSON.stringify({ sourceUrl: rows()[1].sourceUrl })}\n`);
    let downloads = 0;
    const run: FastMossBrowserRunner = async (args, input) => {
      if (args[0] === "eval" && input?.includes("/media-source/video/")) return JSON.stringify(rows());
      if (args[0] === "eval") return "true";
      if (args[0] === "download") {
        downloads += 1;
        await writeFile(args[2], MP4);
      }
      return "";
    };

    const result = await collectFastMossReferenceVideo(options(root, run));

    expect(downloads).toBe(1);
    expect(result).toMatchObject({ accessState: "available", direct: true });
    expect(await readFile(filePath)).toEqual(MP4);
  });

  it("downloads again and updates the sidecar when the selected source changes", async () => {
    const root = await tempRoot();
    const filePath = join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4");
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, OLD_MP4);
    await writeFile(`${filePath}.source.json`, `${JSON.stringify({ sourceUrl: "https://www.fastmoss.com/zh/media-source/video/old" })}\n`);
    let downloads = 0;
    const run: FastMossBrowserRunner = async (args, input) => {
      if (args[0] === "eval" && input?.includes("/media-source/video/")) return JSON.stringify(rows());
      if (args[0] === "eval") return "true";
      if (args[0] === "download") {
        downloads += 1;
        await writeFile(args[2], MP4);
      }
      return "";
    };

    await collectFastMossReferenceVideo(options(root, run));

    expect(downloads).toBe(1);
    expect(await readFile(filePath)).toEqual(MP4);
    await expect(readFile(`${filePath}.source.json`, "utf8")).resolves.toBe(`${JSON.stringify({ sourceUrl: rows()[1].sourceUrl })}\n`);
  });

  it("keeps the old final file and sidecar when a replacement download fails", async () => {
    const root = await tempRoot();
    const filePath = join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4");
    const oldSource = "https://www.fastmoss.com/zh/media-source/video/old";
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, OLD_MP4);
    await writeFile(`${filePath}.source.json`, `${JSON.stringify({ sourceUrl: oldSource })}\n`);
    const run: FastMossBrowserRunner = async (args, input) => {
      if (args[0] === "eval" && input?.includes("/media-source/video/")) return JSON.stringify(rows());
      if (args[0] === "eval") return "true";
      if (args[0] === "download") {
        await writeFile(args[2], box("ftyp", Buffer.from("isom0000")));
        throw new Error("download failed");
      }
      return "";
    };

    const result = await collectFastMossReferenceVideo(options(root, run));

    expect(result).toMatchObject({ sourceUrl: rows()[1].sourceUrl, accessState: "unverified", direct: false });
    expect(await readFile(filePath)).toEqual(OLD_MP4);
    await expect(readFile(`${filePath}.source.json`, "utf8")).resolves.toBe(`${JSON.stringify({ sourceUrl: oldSource })}\n`);
    await expect(readFile(`${filePath}.part`)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("returns null without candidates or discovered videos", async () => {
    const root = await tempRoot();
    const unused: FastMossBrowserRunner = () => { throw new Error("must not run"); };
    await expect(collectFastMossReferenceVideo({ ...options(root, unused), productMatches: [] })).resolves.toBeNull();

    const run: FastMossBrowserRunner = (args, input) =>
      args[0] === "eval" && input?.includes("/media-source/video/") ? "[]" : "";
    await expect(collectFastMossReferenceVideo(options(root, run))).resolves.toBeNull();
  });
});
