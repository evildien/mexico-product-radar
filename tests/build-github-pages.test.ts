import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildGitHubPages, copyFastMossVideos } from "../scripts/build-github-pages";
import { STATIC_FASTMOSS_REPORTS } from "../app/lib/fastmoss/history-data";
import { STATIC_PLATFORM_DECISION_BATCH } from "../app/lib/platform-decisions/static-data";

describe("GitHub Pages build", () => {
  it("copies nested local FastMoss videos and sidecars", async () => {
    const root = await mkdtemp(join(tmpdir(), "mx-radar-root-"));
    const output = await mkdtemp(join(tmpdir(), "mx-radar-pages-"));
    const source = join(root, "public/media/fastmoss-videos/2026-07-18");
    await mkdir(source, { recursive: true });
    await writeFile(join(source, "test-video.mp4"), "video-content");
    await writeFile(join(source, "test-video.source.json"), '{"source":"FastMoss"}');

    await copyFastMossVideos(root, output);

    expect(await readFile(join(output, "media/fastmoss-videos/2026-07-18/test-video.mp4"), "utf8")).toBe("video-content");
    expect(await readFile(join(output, "media/fastmoss-videos/2026-07-18/test-video.source.json"), "utf8")).toBe('{"source":"FastMoss"}');
  });

  it("returns safely when the local FastMoss video directory does not exist", async () => {
    const root = await mkdtemp(join(tmpdir(), "mx-radar-root-"));
    const output = await mkdtemp(join(tmpdir(), "mx-radar-pages-"));

    await expect(copyFastMossVideos(root, output)).resolves.toBeUndefined();
  });

  it("rejects the FastMoss video source as the build output without deleting videos", async () => {
    const root = await mkdtemp(join(tmpdir(), "mx-radar-root-"));
    const source = join(root, "public/media/fastmoss-videos");
    const video = join(source, "2026-07-18/test-video.mp4");
    await mkdir(join(source, "2026-07-18"), { recursive: true });
    await writeFile(video, "video-content");

    await expect(buildGitHubPages(root, source, "/mexico-product-radar"))
      .rejects.toThrow("静态站输出目录不得与 FastMoss 视频源目录重叠");
    expect(await readFile(video, "utf8")).toBe("video-content");
  });

  it("rejects a build output inside the FastMoss video source without deleting videos", async () => {
    const root = await mkdtemp(join(tmpdir(), "mx-radar-root-"));
    const source = join(root, "public/media/fastmoss-videos");
    const video = join(source, "2026-07-18/test-video.mp4");
    await mkdir(join(source, "2026-07-18"), { recursive: true });
    await writeFile(video, "video-content");

    await expect(buildGitHubPages(root, join(source, "build"), "/mexico-product-radar"))
      .rejects.toThrow("静态站输出目录不得与 FastMoss 视频源目录重叠");
    expect(await readFile(video, "utf8")).toBe("video-content");
  });

  it("rejects a two-dot-prefixed build directory inside the FastMoss video source without deleting files", async () => {
    const root = await mkdtemp(join(tmpdir(), "mx-radar-root-"));
    const source = join(root, "public/media/fastmoss-videos");
    const output = resolve(source, "..build");
    const existing = join(output, "existing.txt");
    await mkdir(output, { recursive: true });
    await writeFile(existing, "keep-content");

    await expect(buildGitHubPages(root, output, "/mexico-product-radar"))
      .rejects.toThrow("静态站输出目录不得与 FastMoss 视频源目录重叠");
    expect(await readFile(existing, "utf8")).toBe("keep-content");
  });

  it("rejects a build output containing the FastMoss video source without deleting videos", async () => {
    const root = await mkdtemp(join(tmpdir(), "mx-radar-root-"));
    const source = join(root, "public/media/fastmoss-videos");
    const video = join(source, "2026-07-18/test-video.mp4");
    await mkdir(join(source, "2026-07-18"), { recursive: true });
    await writeFile(video, "video-content");

    await expect(buildGitHubPages(root, join(root, "public/media"), "/mexico-product-radar"))
      .rejects.toThrow("静态站输出目录不得与 FastMoss 视频源目录重叠");
    expect(await readFile(video, "utf8")).toBe("video-content");
  });

  it("includes local FastMoss videos in the static build output", async () => {
    const root = await mkdtemp(join(tmpdir(), "mx-radar-root-"));
    const output = await mkdtemp(join(tmpdir(), "mx-radar-pages-"));
    await mkdir(join(root, "app"), { recursive: true });
    await mkdir(join(root, "public/media/fastmoss-videos/2026-07-18"), { recursive: true });
    await writeFile(join(root, "app/globals.css"), "body {}", "utf8");
    await writeFile(join(root, "public/github-pages.js"), "", "utf8");
    await writeFile(join(root, "public/media/fastmoss-videos/2026-07-18/test-video.mp4"), "video-content");

    await buildGitHubPages(root, output, "/mexico-product-radar");

    expect(await readFile(join(output, "media/fastmoss-videos/2026-07-18/test-video.mp4"), "utf8")).toBe("video-content");
  });

  it("writes the home, archive, trends, detail, assets, and 404 pages", async () => {
    const output = await mkdtemp(join(tmpdir(), "mx-radar-pages-"));
    const files = await buildGitHubPages(process.cwd(), output, "/mexico-product-radar");
    expect(files).toContain("index.html");
    expect(files).toContain("archive/index.html");
    expect(files).toContain("trends/index.html");
    expect(files).toContain("recommendations/mini-thermal-printer-2026-07-13/index.html");
    expect(files).toContain(`recommendations/${STATIC_FASTMOSS_REPORTS[0].slug}/index.html`);
    expect(files).toContain("assets/styles.css");
    const home = await readFile(join(output, "index.html"), "utf8");
    expect(home.match(/class="platform-decision-card"/g)).toHaveLength(3);
    for (const decision of STATIC_PLATFORM_DECISION_BATCH.decisions) expect(home).toContain(decision.productZh);
    expect(home.match(/<span>TikTok Mexico<\/span>/g)).toHaveLength(1);
    expect(home.match(/<span>Temu Mexico<\/span>/g)).toHaveLength(1);
    expect(home.match(/<span>Mercado Libre Mexico<\/span>/g)).toHaveLength(1);
    expect(home).not.toContain("fastmoss-decision");
    expect(home).not.toContain("ranking-panel");
    expect(home).not.toContain("LATEST VERIFIED DECISION");
    expect(home).not.toContain("LATEST THREE-CHANNEL RANKING");
    expect(home).not.toContain('class="printer"');
    const trends = await readFile(join(output, "trends/index.html"), "utf8");
    expect(trends).toContain("趋势与信号");
    expect(trends).toContain("暂不生成长期趋势曲线");
    expect(trends).toContain("近7日真实销量快照");
    expect(trends).toContain("平台证据覆盖");
    expect(trends).toContain("/mexico-product-radar/recommendations/");
    expect(trends).not.toContain("<svg");
    expect(trends).toContain(STATIC_FASTMOSS_REPORTS[0].product.zh);
    const archive = await readFile(join(output, "archive/index.html"), "utf8");
    expect(archive).toContain(STATIC_FASTMOSS_REPORTS[0].product.zh);
    const fastMossDetail = await readFile(join(output, `recommendations/${STATIC_FASTMOSS_REPORTS[0].slug}/index.html`), "utf8");
    expect(fastMossDetail).toContain("FastMoss 最终验证");
    expect(fastMossDetail).toContain(String(STATIC_FASTMOSS_REPORTS[0].fastMossValidation?.sales7dTotal));
    const siteScript = await readFile(join(output, "assets/site.js"), "utf8");
    expect(siteScript).toContain('temu.value = "TM"');
    expect(siteScript).not.toContain('amazon.value = "AMZ"');
    expect(siteScript).toContain('"#archive-date"');
    expect(siteScript).toContain("card.dataset.date === date.value");
    const notFound = await readFile(join(output, "404.html"), "utf8");
    expect(notFound).toContain("墨西哥选品雷达");
    expect(notFound).not.toContain("墨西哥新品雷达");
    expect(await readFile(join(output, ".nojekyll"), "utf8")).toBe("");
  });
});
