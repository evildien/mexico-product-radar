# FastMoss Product Image Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve the top FastMoss product cover and show one product image beside the existing reference video on every validated product detail page.

**Architecture:** Carry the already-validated `FastMossApiProduct.coverUrl` into `FastMossProductMatch`, then convert the first accurate match into the existing `MediaLink` image shape while building the validated package. Reuse `MediaList`; do not add a component, dependency, database, or image download path.

**Tech Stack:** TypeScript, Vitest, vinext/React, existing FastMoss OpenAPI client, agent-browser.

---

### Task 1: Preserve the FastMoss product cover

**Files:**
- Modify: `scripts/validate-fastmoss.ts:18-32,249-264`
- Test: `tests/fastmoss-validation.test.ts:46-73`

- [ ] **Step 1: Write the failing API mapping assertion**

Add `coverUrl` to the stubbed API product and require it in the mapped result:

```ts
coverUrl: "https://s.500fd.com/product/light.webp",
```

```ts
expect(matches).toMatchObject([{
  productId: "123",
  coverUrl: "https://s.500fd.com/product/light.webp",
  productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/123",
  storeUrl: "https://www.fastmoss.com/zh/shop-marketing/detail/shop-1",
  sales7d: 350,
}]);
```

- [ ] **Step 2: Run the test and verify RED**

Run:

```powershell
npx.cmd vitest run --config vitest.config.ts tests/fastmoss-validation.test.ts
```

Expected: FAIL because `FastMossProductMatch` does not contain `coverUrl`.

- [ ] **Step 3: Add the minimal mapping**

Extend the existing match type and API mapper:

```ts
export interface FastMossProductMatch {
  productId?: string;
  coverUrl?: string;
  title: string;
  // existing fields stay unchanged
}
```

```ts
function apiProductMatch(product: FastMossApiProduct): FastMossProductMatch {
  return {
    productId: product.productId,
    coverUrl: product.coverUrl,
    // existing mapping stays unchanged
  };
}
```

- [ ] **Step 4: Run the test and verify GREEN**

Run the same Vitest command. Expected: `tests/fastmoss-validation.test.ts` passes.

### Task 2: Add exactly one FastMoss product image to report media

**Files:**
- Modify: `scripts/validate-fastmoss.ts:292-323`
- Test: `tests/fastmoss-validation.test.ts:94-175`

- [ ] **Step 1: Extend the package test to require image plus video**

Add `coverUrl` to the test match:

```ts
coverUrl: "https://s.500fd.com/product/printer.webp",
```

Require one FastMoss image before the existing video:

```ts
expect(saved.candidates[0].report.media).toEqual([
  candidate.report.media[0],
  {
    type: "image",
    title: "FastMoss 头部商品主图",
    url: match.productUrl,
    thumbnailUrl: match.coverUrl,
    note: match.title,
    accessState: "available",
    direct: true,
    checkedAt,
    sourceTitle: "FastMoss 商品",
  },
  video,
]);
expect(saved.candidates[0].report.media.filter(
  (item: { type: string; sourceTitle?: string }) => item.type === "image" && item.sourceTitle === "FastMoss 商品",
)).toHaveLength(1);
```

Add a second test where `coverUrl` is absent and assert that no FastMoss image is emitted while the video remains.

- [ ] **Step 2: Run the test and verify RED**

Run:

```powershell
npx.cmd vitest run --config vitest.config.ts tests/fastmoss-validation.test.ts
```

Expected: FAIL because the package currently merges only the FastMoss video.

- [ ] **Step 3: Add one local media merge helper**

In `scripts/validate-fastmoss.ts`, import `MediaLink` and add:

```ts
function mergeFastMossProductImage(
  media: MediaLink[],
  match: FastMossProductMatch | undefined,
  checkedAt: string,
): MediaLink[] {
  const retained = media.filter((item) => !(item.type === "image" && item.sourceTitle === "FastMoss 商品"));
  if (!match?.coverUrl) return retained;
  return [...retained, {
    type: "image",
    title: "FastMoss 头部商品主图",
    url: match.productUrl,
    thumbnailUrl: match.coverUrl,
    note: match.title,
    accessState: "available",
    direct: true,
    checkedAt,
    sourceTitle: "FastMoss 商品",
  }];
}
```

Use it before the existing video merge:

```ts
const mediaWithProductImage = mergeFastMossProductImage(
  validated.report.media,
  validated.fastMossValidation.matches[0],
  validated.fastMossValidation.checkedAt,
);
const media = video === null ? mediaWithProductImage : mergeFastMossVideo(mediaWithProductImage, video);
candidates.push({ ...validated, report: { ...validated.report, media } });
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run:

```powershell
npx.cmd vitest run --config vitest.config.ts tests/fastmoss-validation.test.ts tests/validate-report.test.ts tests/fastmoss-video.test.ts
```

Expected: all focused tests pass.

- [ ] **Step 5: Commit the code slice**

```powershell
git add -- scripts/validate-fastmoss.ts tests/fastmoss-validation.test.ts
git commit -m "feat: preserve FastMoss product images"
```

### Task 3: Refresh the three current validated products

**Files:**
- Update: `data/inbox/fastmoss-validated/2026-07-20.json`
- Update: `data/inbox/validated/2026-07-20.json`
- Update: `data/inbox/validated/latest.json`
- Update: `app/lib/fastmoss/history-data.ts` only if the existing sync command changes it

- [ ] **Step 1: Run the real FastMoss validation with the saved Windows API key**

Open a fresh terminal environment, then run:

```powershell
npm.cmd run data:validate-fastmoss -- data/inbox/2026-07-20.json --replace
```

Expected: three candidates validate successfully; each API-backed top match contains `coverUrl`; video collection remains successful.

- [ ] **Step 2: Import the refreshed package**

```powershell
npm.cmd run data:import-web -- data/inbox/fastmoss-validated/2026-07-20.json --replace
```

Expected: `data/inbox/validated/2026-07-20.json` and `latest.json` are refreshed without validation errors.

- [ ] **Step 3: Verify media counts from generated data**

Run:

```powershell
$batch = Get-Content -Raw -Encoding utf8 data/inbox/validated/latest.json | ConvertFrom-Json
$batch.candidates | ForEach-Object {
  [pscustomobject]@{
    slug = $_.slug
    images = @($_.report.media | Where-Object type -eq 'image').Count
    videos = @($_.report.media | Where-Object type -eq 'video').Count
  }
}
```

Expected: each of the three rows reports `images = 1` and `videos = 1`.

- [ ] **Step 4: Commit only the current publishable data**

```powershell
git add -- data/inbox/validated/2026-07-20.json data/inbox/validated/latest.json app/lib/fastmoss/history-data.ts
git commit -m "data: add FastMoss product covers"
```

Do not stage unrelated untracked 2026-07-18, 2026-07-19, or 2026-07-21 inbox files.

### Task 4: Full verification and browser acceptance

**Files:**
- Verify: `app/components/media-list.tsx`
- Verify: `app/recommendations/[slug]/page.tsx`

- [ ] **Step 1: Run all automated gates**

```powershell
npm.cmd test
npx.cmd tsc --noEmit
npm.cmd run lint
```

Expected: all tests and production build pass, typecheck exits 0, lint has 0 errors; the two existing `<img>` performance warnings may remain.

- [ ] **Step 2: Verify desktop detail pages in a real browser**

Open all three 2026-07-20 recommendation URLs at a 1440px viewport. For each page assert:

```js
document.querySelectorAll('.media-card img').length === 1
document.querySelectorAll('iframe.media-video__player, .media-video video').length === 1
```

Expected: one visible product image and one video player, with no console errors caused by the new image item.

- [ ] **Step 3: Verify mobile layout**

Set viewport to `390 × 844`, capture a full-page screenshot, and verify:

```js
document.documentElement.scrollWidth <= document.documentElement.clientWidth
```

Expected: image card and video stack vertically with no horizontal overflow.

- [ ] **Step 4: Review scope and secrets**

```powershell
git diff --check
git status --short
git diff HEAD~2..HEAD --stat
```

Search the changed files for the real FastMoss key prefix and previous Feishu secret; expected result is no matches.

- [ ] **Step 5: Final code review**

Review correctness, boundary validation, URL safety, duplicate replacement, responsive rendering, and test evidence. Required result: no Critical or Important findings before handoff.
