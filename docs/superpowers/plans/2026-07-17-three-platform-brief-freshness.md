# Three-Platform Brief Freshness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent the latest saved three-platform brief from being presented as today’s ranking when its date is older than the current FastMoss batch.

**Architecture:** Keep the existing `DailyPlatformBrief` data model and use its `date` field at both rendering boundaries. Update the React `DailyRanking` component and the static HTML `dailyBriefSection` in parallel so local, server-rendered, and GitHub Pages output stay consistent.

**Tech Stack:** React 19, TypeScript, Vinext/Vite, Vitest, Node static renderer, agent-browser.

---

### Task 1: Dynamic ranking date label

**Files:**
- Modify: `tests/three-platform-ui.test.ts`
- Modify: `app/components/daily-ranking.tsx:3-5`

- [ ] **Step 1: Write the failing dynamic component test**

Add these imports and test to `tests/three-platform-ui.test.ts`:

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { DailyRanking } from "../app/components/daily-ranking";
import { makeDailyBrief } from "./fixtures/daily-brief";

it("labels the ranking as the latest saved brief with its actual date", () => {
  const html = renderToStaticMarkup(<DailyRanking brief={makeDailyBrief()} />);
  expect(html).toContain("LATEST THREE-CHANNEL RANKING");
  expect(html).toContain("最近一期三平台排名 · 2026-07-14");
  expect(html).not.toContain("TODAY&#x27;S RANKING");
  expect(html).not.toContain("今日三个产品排名");
});
```

- [ ] **Step 2: Run the dynamic test and verify RED**

Run:

```powershell
npm.cmd run test:unit -- tests/three-platform-ui.test.ts
```

Expected: FAIL because `DailyRanking` still renders `TODAY'S RANKING` and `今日三个产品排名`.

- [ ] **Step 3: Implement the minimal dynamic label**

Change the heading portion of `DailyRanking` to:

```tsx
<span className="eyebrow">LATEST THREE-CHANNEL RANKING</span>
<h2>最近一期三平台排名 · {brief.date}</h2>
```

Do not change ranking order, scores, product names, or priority-pick logic.

- [ ] **Step 4: Run the dynamic test and verify GREEN**

Run:

```powershell
npm.cmd run test:unit -- tests/three-platform-ui.test.ts
```

Expected: all tests in the file PASS.

### Task 2: Static export date label

**Files:**
- Modify: `tests/static-daily-brief-render.test.ts:33-44`
- Modify: `app/lib/static-site/render.ts:135-141`

- [ ] **Step 1: Write the failing static-render test**

Add these assertions to `renders the latest FastMoss decision before ranking and collapsed platform analysis`:

```ts
expect(html).toContain("LATEST THREE-CHANNEL RANKING");
expect(html).toContain("最近一期三平台排名 · 2026-07-14");
expect(html).not.toContain("TODAY'S RANKING");
expect(html).not.toContain("今日三个产品排名");
```

- [ ] **Step 2: Run the static test and verify RED**

Run:

```powershell
npm.cmd run test:unit -- tests/static-daily-brief-render.test.ts
```

Expected: FAIL because `dailyBriefSection` still emits the old label.

- [ ] **Step 3: Implement the minimal static label**

Replace only the heading fragment in `rankingPanel`:

```ts
<span class="eyebrow">LATEST THREE-CHANNEL RANKING</span><h2>最近一期三平台排名 · ${escapeHtml(brief.date)}</h2>
```

Keep escaping through `escapeHtml`, and do not alter static links, ranking order, cards, or FastMoss markup.

- [ ] **Step 4: Run the static test and verify GREEN**

Run:

```powershell
npm.cmd run test:unit -- tests/static-daily-brief-render.test.ts
```

Expected: all tests in the file PASS.

### Task 3: Full verification and browser QA

**Files:**
- Verify only: no additional production files

- [ ] **Step 1: Run full automated verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint
```

Expected: all tests and production build PASS; lint reports no errors. The pre-existing `media-list.tsx` `<img>` performance warning may remain.

- [ ] **Step 2: Start the local app on a fixed port**

Run:

```powershell
npm.cmd run dev -- --port 3100
```

Expected: `http://localhost:3100` responds with HTTP 200.

- [ ] **Step 3: Verify desktop behavior**

Use agent-browser to confirm:

```text
FastMoss heading: 今天优先测试：USB-C 充电 PIR 感应灯
Three-platform heading: 最近一期三平台排名 · 2026-07-14
Old labels absent: TODAY'S RANKING / 今日三个产品排名
```

- [ ] **Step 4: Verify mobile behavior**

Set viewport to `390 × 844` and confirm the new heading wraps naturally with no horizontal overflow.

- [ ] **Step 5: Preserve Git state**

Do not commit, push, deploy, or create a pull request. The user has not authorized version-control publication.
