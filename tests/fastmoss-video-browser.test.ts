import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  collectFastMossReferenceVideo,
  type FastMossBrowserRunner,
} from "../scripts/fastmoss-video-browser";

const MP4 = Buffer.from([0, 0, 0, 16, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0]);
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
      ["download", "[data-codex-fastmoss-download='true']", join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4")],
    ]);
  });

  it("reuses an existing valid MP4 without downloading again", async () => {
    const root = await tempRoot();
    const filePath = join(root, "public/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4");
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, MP4);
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
