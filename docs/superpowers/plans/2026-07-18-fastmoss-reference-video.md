# FastMoss Reference Video Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为每个完成 FastMoss 验证的推荐产品选择并下载一条最佳关联视频，保存到项目本地目录，并在产品详情页稳定播放。

**Architecture:** 继续使用现有 FastMoss 浏览器会话、研究包和 `RecommendationReport.media`。新增一个纯函数模块负责解析与排序，一个浏览器模块负责通过 FastMoss 官方下载控件保存 MP4；React 与静态渲染共同读取站内相对地址，不引入数据库、API、云存储或播放器依赖。

**Tech Stack:** TypeScript 5.9、Node.js 22、agent-browser、React 19、vinext、Vitest、原生 HTML5 `<video>`。

---

## 实施前约束

- 当前未提交的 `data/inbox/2026-07-18.json` 和 `data/inbox/fastmoss-validated/2026-07-18.json` 不得覆盖、修复、提交或删除。
- 后一个文件当前存在字符编码/JSON损坏；这是独立数据问题。本计划使用有效的 `2026-07-17` 数据做真实视频验证。
- 每次提交只包含当前任务列出的文件。生成的 JSON 和 MP4 不混入代码提交。
- FastMoss出现验证码、二次验证或权限提示时暂停，等待用户手动处理，不尝试绕过。

## 文件结构

### 新建

- `scripts/fastmoss-video.ts`：解析视频指标、排序、生成路径、合并媒体。
- `scripts/fastmoss-video-browser.ts`：读取关联视频、点击官方下载、校验MP4、失败降级。
- `tests/fastmoss-video.test.ts`：纯函数测试。
- `tests/fastmoss-video-browser.test.ts`：模拟浏览器下载测试。
- `tests/media-list.test.tsx`：React播放器测试。
- `public/media/fastmoss-videos/.gitkeep`：保留目录结构。

### 修改

- `app/lib/recommendations/types.ts`、`app/lib/recommendations/validate.ts`：媒体契约和安全路径。
- `scripts/validate-fastmoss.ts`、`scripts/import-web-research.ts`：FastMoss验证和导入链路。
- `app/components/media-list.tsx`、`app/lib/static-site/render.ts`、`app/globals.css`：播放器和响应式样式。
- `scripts/build-github-pages.ts`：通用静态构建复制本地视频目录；不增加GitHub托管。
- `.gitignore`：忽略实际MP4。
- 相关 Vitest 文件：补齐契约、采集、渲染和构建测试。

## Task 1: 扩展媒体契约并锁死本地视频路径

**Files:**
- Modify: `app/lib/recommendations/types.ts:55-65`
- Modify: `app/lib/recommendations/validate.ts:19-30,140-153`
- Modify: `tests/validate-report.test.ts:17-22`

- [ ] **Step 1: 写失败测试**

在 `tests/validate-report.test.ts` 增加：

```ts
it("accepts an audited local FastMoss video", () => {
  const report = makeReport({ media: [{
    type: "video",
    title: "FastMoss 参考视频",
    url: "/media/fastmoss-videos/2026-07-17/rechargeable-pir-light.mp4",
    thumbnailUrl: "https://s.500fd.com/cover.jpeg",
    sourceUrl: "https://www.fastmoss.com/zh/media-source/video/7650855220246842632",
    author: "@ka6lqb85",
    durationSeconds: 10,
    plays: 77900,
    sales: 212,
    salesAmountMxn: 13600,
    publishedAt: "2026-06-13",
    accessState: "available",
    direct: true,
    checkedAt: "2026-07-18T10:00:00+08:00",
    sourceTitle: "FastMoss",
  }] });
  expect(() => validateReport(report)).not.toThrow();
});

it.each([
  "/media/fastmoss-videos/../../secret.mp4",
  "/uploads/video.mp4",
  "/media/fastmoss-videos/2026-07-17/video.webm",
])("rejects unsafe local media: %s", (url) => {
  expect(() => validateReport(makeReport({ media: [{ type: "video", title: "非法视频", url }] }))).toThrow(/视频路径|HTTPS/);
});

it("rejects a FastMoss source on another host", () => {
  const report = makeReport({ media: [{
    type: "video",
    title: "非法来源",
    url: "/media/fastmoss-videos/2026-07-17/test-video.mp4",
    sourceUrl: "https://example.com/zh/media-source/video/1",
  }] });
  expect(() => validateReport(report)).toThrow(/FastMoss视频来源/);
});
```

- [ ] **Step 2: 运行测试确认失败**

```powershell
npm.cmd run test:unit -- tests/validate-report.test.ts
```

Expected: 本地地址测试 FAIL，当前校验只接受HTTPS。

- [ ] **Step 3: 增加可选字段**

把 `MediaLink` 扩展为：

```ts
export interface MediaLink {
  type: MediaType;
  title: string;
  url: string;
  thumbnailUrl?: string;
  note?: string;
  accessState?: SourceAccessState;
  direct?: boolean;
  checkedAt?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  author?: string;
  durationSeconds?: number;
  plays?: number;
  sales?: number;
  salesAmountMxn?: number;
  publishedAt?: string;
}
```

- [ ] **Step 4: 实现路径和字段校验**

在 `validate.ts` 增加：

```ts
function isLocalFastMossVideo(value: unknown): value is string {
  return typeof value === "string"
    && /^\/media\/fastmoss-videos\/\d{4}-\d{2}-\d{2}\/[a-z0-9]+(?:-[a-z0-9]+)*\.mp4$/.test(value);
}

function requireFastMossVideoSource(value: unknown, label: string): void {
  requireHttps(value, label);
  const url = new URL(value as string);
  if (url.hostname !== "www.fastmoss.com" || !url.pathname.startsWith("/zh/media-source/video/")) {
    throw new Error(`${label}必须是FastMoss视频详情页`);
  }
}
```

媒体循环使用：

```ts
const localVideo = item.type === "video" && isLocalFastMossVideo(item.url);
if (!localVideo) requireHttps(item.url, `素材${index + 1}链接`);
if (typeof item.url === "string" && item.url.startsWith("/") && !localVideo) throw new Error(`素材${index + 1}视频路径无效`);
if (item.sourceUrl !== undefined) requireFastMossVideoSource(item.sourceUrl, `素材${index + 1} FastMoss视频来源`);
if (item.author !== undefined) requireString(item.author, `素材${index + 1}作者`);
if (item.publishedAt !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(item.publishedAt as string)) throw new Error(`素材${index + 1}发布时间无效`);
for (const [field, label] of [["durationSeconds", "时长"], ["plays", "播放量"], ["sales", "带货销量"], ["salesAmountMxn", "带货销售额"]] as const) {
  if (item[field] !== undefined) requireFiniteNumber(item[field], `素材${index + 1}${label}`);
}
if (item.accessState === "available" && !localVideo && isGenericMediaPage(item.url as string)) throw new Error("搜索或标签页不能作为直接媒体");
```

- [ ] **Step 5: 运行测试并提交**

```powershell
npm.cmd run test:unit -- tests/validate-report.test.ts
git add app/lib/recommendations/types.ts app/lib/recommendations/validate.ts tests/validate-report.test.ts
git commit -m "feat: allow audited local FastMoss videos"
```

Expected: PASS；提交只包含3个文件。

## Task 2: 实现视频解析、排序和路径

**Files:**
- Create: `scripts/fastmoss-video.ts`
- Create: `tests/fastmoss-video.test.ts`

- [ ] **Step 1: 写纯函数测试**

创建 `tests/fastmoss-video.test.ts`：

```ts
import { describe, expect, it } from "vitest";
import { buildFastMossVideoPaths, mergeFastMossVideo, parseFastMossVideoRow, selectBestFastMossVideo } from "../scripts/fastmoss-video";

const first = parseFastMossVideoRow({
  sourceUrl: "https://www.fastmoss.com/zh/media-source/video/1",
  thumbnailUrl: "https://s.500fd.com/one.jpeg",
  text: "@seller-one\n10s\n销量 212\n销售额 MX$1.36万\n播放量 7.79万\n2026-06-13",
});

describe("FastMoss reference videos", () => {
  it("parses localized metrics", () => {
    expect(first).toMatchObject({ author: "@seller-one", durationSeconds: 10, sales: 212, salesAmountMxn: 13600, plays: 77900, publishedAt: "2026-06-13" });
  });

  it("sorts by sales, plays, then newest date", () => {
    const lowerSales = { ...first, sourceUrl: "https://www.fastmoss.com/zh/media-source/video/2", sales: 211, plays: 999999 };
    const sameSales = { ...first, sourceUrl: "https://www.fastmoss.com/zh/media-source/video/3", plays: 80000, publishedAt: "2026-06-12" };
    expect(selectBestFastMossVideo([lowerSales, first, sameSales])?.sourceUrl).toBe(sameSales.sourceUrl);
  });

  it("builds one deterministic path", () => {
    expect(buildFastMossVideoPaths("C:/project", "2026-07-17", "rechargeable-pir-light").publicUrl)
      .toBe("/media/fastmoss-videos/2026-07-17/rechargeable-pir-light.mp4");
  });

  it("replaces only the old FastMoss video", () => {
    const image = { type: "image" as const, title: "产品图", url: "https://example.com/image" };
    const oldVideo = { type: "video" as const, title: "旧视频", url: "https://example.com/old", sourceTitle: "FastMoss" };
    const nextVideo = { type: "video" as const, title: "新视频", url: "/media/fastmoss-videos/2026-07-17/test.mp4", sourceTitle: "FastMoss" };
    expect(mergeFastMossVideo([image, oldVideo], nextVideo)).toEqual([image, nextVideo]);
  });
});
```

- [ ] **Step 2: 运行测试确认模块不存在**

```powershell
npm.cmd run test:unit -- tests/fastmoss-video.test.ts
```

Expected: FAIL，无法找到 `scripts/fastmoss-video`。

- [ ] **Step 3: 创建纯函数模块**

创建 `scripts/fastmoss-video.ts`：

```ts
import { resolve } from "node:path";
import type { MediaLink } from "../app/lib/recommendations/types";

export interface RawFastMossVideoRow { sourceUrl: string; thumbnailUrl: string; text: string }
export interface FastMossVideoCandidate {
  sourceUrl: string;
  thumbnailUrl?: string;
  author?: string;
  durationSeconds?: number;
  plays: number;
  sales: number;
  salesAmountMxn: number;
  publishedAt?: string;
}

function compactMetric(value: string): number {
  const match = value.replaceAll(",", "").match(/[\d.]+/);
  if (!match) return 0;
  const upper = value.toUpperCase();
  const multiplier = value.includes("亿") ? 100_000_000 : value.includes("万") ? 10_000 : upper.includes("M") ? 1_000_000 : upper.includes("K") ? 1_000 : 1;
  return Number(match[0]) * multiplier;
}

function metric(text: string, pattern: RegExp): number {
  return compactMetric(text.match(pattern)?.[1] ?? "");
}

export function parseFastMossVideoRow(row: RawFastMossVideoRow): FastMossVideoCandidate {
  const author = row.text.match(/@[\p{L}\p{N}_.-]+/u)?.[0];
  const duration = row.text.match(/(?:^|\s)(\d{1,4})\s*s(?:\s|$)/i)?.[1];
  const publishedAt = row.text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  return {
    sourceUrl: row.sourceUrl,
    ...(row.thumbnailUrl.startsWith("https://") ? { thumbnailUrl: row.thumbnailUrl } : {}),
    ...(author ? { author } : {}),
    ...(duration ? { durationSeconds: Number(duration) } : {}),
    plays: metric(row.text, /播放量\s*[:：]?\s*([\d.,]+(?:万|亿|K|M)?)/i),
    sales: metric(row.text, /销量(?!额)\s*[:：]?\s*([\d.,]+(?:万|亿|K|M)?)/i),
    salesAmountMxn: metric(row.text, /销售额\s*[:：]?\s*(?:MX\$|\$)?\s*([\d.,]+(?:万|亿|K|M)?)/i),
    ...(publishedAt ? { publishedAt } : {}),
  };
}

export function selectBestFastMossVideo(videos: FastMossVideoCandidate[]): FastMossVideoCandidate | null {
  return [...videos].sort((a, b) => b.sales - a.sales || b.plays - a.plays || Date.parse(b.publishedAt ?? "1970-01-01") - Date.parse(a.publishedAt ?? "1970-01-01"))[0] ?? null;
}

export function buildFastMossVideoPaths(root: string, date: string, slug: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("FastMoss视频路径参数无效");
  const fileName = `${slug}.mp4`;
  return { filePath: resolve(root, "public/media/fastmoss-videos", date, fileName), publicUrl: `/media/fastmoss-videos/${date}/${fileName}` };
}

export function mergeFastMossVideo(media: MediaLink[], video: MediaLink): MediaLink[] {
  return [...media.filter((item) => !(item.type === "video" && item.sourceTitle === "FastMoss")), video];
}
```

- [ ] **Step 4: 运行测试并提交**

```powershell
npm.cmd run test:unit -- tests/fastmoss-video.test.ts
git add scripts/fastmoss-video.ts tests/fastmoss-video.test.ts
git commit -m "feat: rank FastMoss reference videos"
```

Expected: PASS。

## Task 3: 通过官方控件下载并安全降级

**Files:**
- Create: `scripts/fastmoss-video-browser.ts`
- Create: `tests/fastmoss-video-browser.test.ts`

- [ ] **Step 1: 写下载测试**

测试使用临时目录和模拟 `FastMossBrowserRunner`。第一次 `eval` 返回一条视频，第二次返回 `true`；`download` 把 `Buffer.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0])` 写到命令中的目标路径。断言：

```ts
expect(result).toMatchObject({
  type: "video",
  url: "/media/fastmoss-videos/2026-07-17/rechargeable-pir-light.mp4",
  sourceUrl: "https://www.fastmoss.com/zh/media-source/video/1",
  sales: 212,
  accessState: "available",
  direct: true,
});
```

第二次调用断言下载次数不增加。把按钮标记结果改为 `false` 时断言：

```ts
expect(result).toMatchObject({
  url: "https://www.fastmoss.com/zh/media-source/video/1",
  accessState: "unverified",
  direct: false,
});
expect(result?.note).toMatch(/暂未下载/);
```

- [ ] **Step 2: 运行测试确认模块不存在**

```powershell
npm.cmd run test:unit -- tests/fastmoss-video-browser.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 实现DOM脚本**

创建 `scripts/fastmoss-video-browser.ts`，定义：

```ts
export type FastMossBrowserRunner = (args: string[], input?: string) => string | Promise<string>;

const RELATED_VIDEO_SCRIPT = `Array.from(document.querySelectorAll("a[href*='/media-source/video/']"))
  .map(link => {
    const card = link.closest("tr, li, [class*='card'], [class*='item']") || link.parentElement;
    return { sourceUrl: link.href, thumbnailUrl: link.querySelector("img")?.src || card?.querySelector("img")?.src || "", text: card?.innerText || link.innerText || "" };
  })
  .filter((row, index, rows) => row.sourceUrl.startsWith("https://www.fastmoss.com/zh/media-source/video/") && rows.findIndex(candidate => candidate.sourceUrl === row.sourceUrl) === index)`;

const MARK_DOWNLOAD_SCRIPT = `(() => {
  const target = Array.from(document.querySelectorAll("button, a"))
    .find(element => /^(?:下载|下载视频|视频下载)$/.test(element.textContent?.trim() || ""));
  if (!target) return false;
  target.setAttribute("data-codex-fastmoss-download", "true");
  return true;
})()`;
```

该脚本只标记页面可见的官方下载控件，不读取隐藏媒体流地址。

- [ ] **Step 4: 实现下载函数**

导出：

```ts
export async function collectFastMossReferenceVideo(options: {
  root: string;
  date: string;
  slug: string;
  productMatches: Array<{ productUrl: string; sales7d: number }>;
  checkedAt: string;
  run: FastMossBrowserRunner;
}): Promise<MediaLink | null>
```

完整顺序：

1. `productMatches` 按 `sales7d` 降序选一个商品；没有匹配返回 `null`。
2. 打开 `${productUrl}#related_videos`，等待2500ms，执行 `RELATED_VIDEO_SCRIPT`。
3. 解析并按销量、播放量、发布时间选一条视频；没有视频返回 `null`。
4. 用 `buildFastMossVideoPaths` 生成路径并 `mkdir(dirname(filePath), { recursive: true })`。
5. 已有文件大小大于12且字节4到7为 `ftyp` 时直接复用。
6. 打开视频详情页，等待1500ms，执行 `MARK_DOWNLOAD_SCRIPT`。
7. 只有返回 `true` 才调用：

```ts
await run(["download", "[data-codex-fastmoss-download='true']", filePath]);
```

8. 下载后校验大小和 `ftyp`；失败文件用 `rm(filePath, { force: true })` 删除。
9. 捕获页面、登录、权限和下载错误，返回封面+来源页的降级媒体，不向外抛错。

成功媒体固定为：

```ts
{
  type: "video",
  title: "FastMoss 最佳参考视频",
  url: publicUrl,
  thumbnailUrl: video.thumbnailUrl,
  sourceUrl: video.sourceUrl,
  author: video.author,
  durationSeconds: video.durationSeconds,
  plays: video.plays,
  sales: video.sales,
  salesAmountMxn: video.salesAmountMxn,
  publishedAt: video.publishedAt,
  note: "按带货销量优先、播放量辅助自动选择",
  accessState: "available",
  direct: true,
  checkedAt,
  sourceTitle: "FastMoss",
}
```

失败媒体使用 `url: video.sourceUrl`、`accessState: "unverified"`、`direct: false` 和 `note: "已找到参考视频，但本次暂未下载；可打开FastMoss来源查看"`。

- [ ] **Step 5: 运行测试并提交**

```powershell
npm.cmd run test:unit -- tests/fastmoss-video-browser.test.ts
git add scripts/fastmoss-video-browser.ts tests/fastmoss-video-browser.test.ts
git commit -m "feat: download one FastMoss reference video"
```

Expected: PASS；测试不启动真实浏览器。

## Task 4: 接入现有FastMoss验证和导入

**Files:**
- Modify: `scripts/validate-fastmoss.ts:1-7,102-138,203-231`
- Modify: `scripts/import-web-research.ts:130-141`
- Modify: `tests/fastmoss-validation.test.ts`
- Modify: `tests/import-web-research.test.ts`

- [ ] **Step 1: 写验证包集成测试**

给 `validateFastMossPackage` 增加可选依赖参数。测试注入一个固定商品验证结果和以下视频收集结果：

```ts
{
  type: "video",
  title: "FastMoss 最佳参考视频",
  url: "/media/fastmoss-videos/2026-07-13/mini-thermal-printer.mp4",
  sourceUrl: "https://www.fastmoss.com/zh/media-source/video/1",
  accessState: "available",
  direct: true,
  checkedAt: "2026-07-18T10:00:00.000Z",
  sourceTitle: "FastMoss",
}
```

断言输出JSON保留原图片，并且只有一条 `sourceTitle: "FastMoss"` 视频。

- [ ] **Step 2: 运行测试确认失败**

```powershell
npm.cmd run test:unit -- tests/fastmoss-validation.test.ts tests/import-web-research.test.ts
```

Expected: 新增断言 FAIL。

- [ ] **Step 3: 接入下载依赖**

在 `validate-fastmoss.ts`：

- 导入 `mergeFastMossVideo`、`collectFastMossReferenceVideo` 和 `FastMossBrowserRunner`。
- 删除本文件重复的 runner类型。
- `download` 命令超时120秒，其他命令45秒。
- 增加兼容旧调用的依赖：

```ts
export interface FastMossPackageDependencies {
  validateCandidate: typeof validateFastMossCandidate;
  collectVideo: typeof collectFastMossReferenceVideo;
}

const defaultDependencies: FastMossPackageDependencies = {
  validateCandidate: validateFastMossCandidate,
  collectVideo: collectFastMossReferenceVideo,
};

export async function validateFastMossPackage(
  root: string,
  inputFile: string,
  replace = false,
  dependencies: FastMossPackageDependencies = defaultDependencies,
): Promise<string>
```

候选循环改为：

```ts
const validated = await dependencies.validateCandidate(candidate);
const video = await dependencies.collectVideo({
  root,
  date: candidate.report.date,
  slug: candidate.report.slug,
  productMatches: validated.fastMossValidation.matches,
  checkedAt: validated.fastMossValidation.checkedAt,
  run: runBrowser,
});
candidates.push({
  ...validated,
  report: video ? { ...validated.report, media: mergeFastMossVideo(validated.report.media, video) } : validated.report,
});
```

写文件前调用 `validateWebResearchPackage({ candidates })`，让新增媒体经过统一校验。

- [ ] **Step 4: 限制每个产品一条FastMoss视频**

在 `validateWebResearchPackage` 验证报告后增加：

```ts
const fastMossVideos = report.media.filter((item) => item.type === "video" && item.sourceTitle === "FastMoss");
if (fastMossVideos.length > 1) throw new Error(`候选${index + 1}每个产品最多只能有一条FastMoss参考视频`);
```

- [ ] **Step 5: 运行测试并提交**

```powershell
npm.cmd run test:unit -- tests/fastmoss-validation.test.ts tests/import-web-research.test.ts
git add scripts/validate-fastmoss.ts scripts/import-web-research.ts tests/fastmoss-validation.test.ts tests/import-web-research.test.ts
git commit -m "feat: attach FastMoss videos to recommendations"
```

Expected: PASS。

## Task 5: React和静态详情页播放器

**Files:**
- Modify: `app/components/media-list.tsx:1-13`
- Modify: `app/lib/static-site/render.ts:97-107`
- Modify: `app/globals.css:3-8`
- Create: `tests/media-list.test.tsx`
- Modify: `tests/static-site-render.test.ts:60-88`

- [ ] **Step 1: 写播放器测试**

`tests/media-list.test.tsx` 使用 `renderToStaticMarkup`，断言：

```ts
expect(html).toContain("<video");
expect(html).toContain('controls=""');
expect(html).toContain('preload="metadata"');
expect(html).toContain('src="/media/fastmoss-videos/2026-07-17/test.mp4"');
expect(html).toContain("带货销量 212");
expect(html).toContain("查看 FastMoss 来源");
expect(html).not.toContain("autoplay");
```

静态测试断言带站点前缀：

```ts
expect(html).toContain('src="/mexico-product-radar/media/fastmoss-videos/2026-07-17/test.mp4"');
expect(html).toContain('poster="https://s.500fd.com/cover.jpeg"');
```

- [ ] **Step 2: 运行测试确认当前仍是链接卡片**

```powershell
npm.cmd run test:unit -- tests/media-list.test.tsx tests/static-site-render.test.ts
```

Expected: 新播放器断言 FAIL。

- [ ] **Step 3: 修改React组件**

可用视频渲染：

```tsx
<article className="media-video" key={item.url}>
  <video controls preload="metadata" poster={item.thumbnailUrl} playsInline>
    <source src={item.url} type="video/mp4" />
    当前浏览器无法播放该视频。
  </video>
  <div className="media-video__body">
    <strong>{item.title}</strong>
    <small>{[item.author, item.durationSeconds === undefined ? undefined : `${item.durationSeconds}秒`, item.plays === undefined ? undefined : `播放量 ${item.plays.toLocaleString("zh-CN")}`, item.sales === undefined ? undefined : `带货销量 ${item.sales.toLocaleString("zh-CN")}`].filter(Boolean).join(" · ")}</small>
    <small>{item.note}</small>
    {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer">查看 FastMoss 来源 →</a>}
  </div>
</article>
```

不可用视频保留提示，并在 `sourceUrl ?? item.url` 为HTTPS时提供封面和来源链接，不渲染空播放器。

- [ ] **Step 4: 修改静态渲染和样式**

`mediaCard` 接收 `basePath`。站内地址使用：

```ts
const videoUrl = item.url.startsWith("/") ? siteHref(basePath, item.url) : item.url;
```

输出与React一致的 `<video controls preload="metadata" playsinline>`；所有URL和文字继续 `escapeHtml`。

在CSS增加：

```css
.media-video{grid-column:1/-1;overflow:hidden;border:1px solid var(--line);border-radius:14px;background:var(--panel)}
.media-video video{display:block;width:100%;max-height:680px;aspect-ratio:9/16;object-fit:contain;background:#050910}
.media-video__body{display:flex;flex-direction:column;gap:6px;padding:14px}
.media-video__body a{color:var(--teal);font-size:11px}
.media-video__body small{color:var(--muted);font-size:10px}
@media(max-width:600px){.media-video video{max-height:72vh}}
```

- [ ] **Step 5: 运行测试并提交**

```powershell
npm.cmd run test:unit -- tests/media-list.test.tsx tests/static-site-render.test.ts
git add app/components/media-list.tsx app/lib/static-site/render.ts app/globals.css tests/media-list.test.tsx tests/static-site-render.test.ts
git commit -m "feat: play FastMoss videos on product details"
```

Expected: PASS。

## Task 6: 本地目录和静态构建复制

**Files:**
- Modify: `.gitignore`
- Create: `public/media/fastmoss-videos/.gitkeep`
- Modify: `scripts/build-github-pages.ts:1-3,31-42`
- Modify: `tests/build-github-pages.test.ts:1-54`

- [ ] **Step 1: 写复制测试**

在临时根目录创建 `public/media/fastmoss-videos/2026-07-17/test-video.mp4`，调用新辅助函数后断言输出目录中存在同名文件且内容一致。

- [ ] **Step 2: 运行测试确认失败**

```powershell
npm.cmd run test:unit -- tests/build-github-pages.test.ts
```

Expected: 新复制测试 FAIL。

- [ ] **Step 3: 忽略实际视频并保留目录**

`.gitignore` 增加：

```gitignore
public/media/fastmoss-videos/*
!public/media/fastmoss-videos/.gitkeep
```

创建空文件 `public/media/fastmoss-videos/.gitkeep`。

- [ ] **Step 4: 复制视频目录**

在 `build-github-pages.ts` 导入 `existsSync` 和 `cp`，增加：

```ts
export async function copyFastMossVideos(root: string, outputDir: string): Promise<void> {
  const source = resolve(root, "public/media/fastmoss-videos");
  if (!existsSync(source)) return;
  await cp(source, resolve(outputDir, "media/fastmoss-videos"), { recursive: true });
}
```

写完CSS和站点JS后调用 `await copyFastMossVideos(root, outputDir)`。这只是本地静态资源复制，不包含上传逻辑。

- [ ] **Step 5: 运行测试并提交**

```powershell
npm.cmd run test:unit -- tests/build-github-pages.test.ts
git add .gitignore public/media/fastmoss-videos/.gitkeep scripts/build-github-pages.ts tests/build-github-pages.test.ts
git commit -m "feat: include local videos in static builds"
```

Expected: PASS。

## Task 7: 完整验证和真实FastMoss验收

**Files:**
- No code changes unless verification exposes a defect inside this plan's scope.
- Generated and ignored: `public/media/fastmoss-videos/2026-07-17/*.mp4`

- [ ] **Step 1: 运行全套自动验证**

```powershell
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run build
npm.cmd run pages:test
```

Expected: 四条命令全部退出码0；不跳过旧测试。

- [ ] **Step 2: 检查范围**

```powershell
git status --short
git diff --check
git diff --stat
```

Expected: 只包含计划内文件；两份 `2026-07-18` 文件仍保持未提交原状；MP4被忽略。

- [ ] **Step 3: 执行真实下载**

```powershell
npm.cmd run fastmoss:setup-auth
npm.cmd run data:validate-fastmoss -- data/inbox/2026-07-17.json --replace
```

Expected:

- 浏览器打开FastMoss；验证码由用户手动完成。
- 至少一个有真实匹配商品的候选在 `public/media/fastmoss-videos/2026-07-17/` 生成非空MP4。
- 每个候选最多一个视频；无下载权限的候选降级，不中断其他候选。

- [ ] **Step 4: 导入并启动本地网站**

```powershell
npm.cmd run data:import-web -- data/inbox/fastmoss-validated/2026-07-17.json --replace
npm.cmd run dev
```

Expected: 本地服务启动，详情页读取视频记录。

- [ ] **Step 5: 桌面端验收**

- 视频封面显示。
- 播放、暂停和拖动进度正常。
- 页面不自动播放。
- 可用的作者、播放量、带货销量和FastMoss来源正确。
- 控制台没有404、React错误或视频加载错误。

- [ ] **Step 6: 390×844移动端验收**

- 播放器不横向溢出，页面可滚动。
- 原生控件可操作，来源链接可点击。
- 首页不请求MP4，只有详情页加载视频。

- [ ] **Step 7: 失败降级验收**

临时改名已下载MP4，确认其他产品信息仍可读；恢复文件名后重新可播放。模拟无官方下载按钮时，页面显示封面、来源链接和“暂未下载”，不显示空播放器。

- [ ] **Step 8: 最终审查**

- Git中没有密码、Cookie、会话文件、MP4或绝对本机路径。
- 没有数据库、API、云存储、转码、批量视频或无关重构。
- 旧 `RecommendationReport` 仍兼容。
- 视频失败不改变商品验证结论。

如果验证暴露缺陷，停止Task 7，回到负责该文件的Task完成测试、实现和该Task已经列明的精确提交步骤，再从Task 7 Step 1重新验证。如果没有额外变更，不创建空提交。
