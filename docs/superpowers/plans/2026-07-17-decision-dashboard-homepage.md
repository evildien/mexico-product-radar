# Decision Dashboard Homepage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the homepage into a decision dashboard that leads with the latest FastMoss-validated candidate and keeps the older three-platform analysis available without dominating the page.

**Architecture:** Reuse the existing FastMoss batch, ranking, platform cards, routes, and CSS tokens. The React homepage and the GitHub Pages static renderer must produce the same information order: latest FastMoss decision, three-platform ranking, collapsed platform details, and history. No data model, API, dependency, database, or collection-rule changes are included.

**Tech Stack:** React 19, TypeScript, vinext, Vitest, server-rendered static HTML, existing CSS.

---

### Task 1: Lock the new decision order with failing tests

**Files:**
- Modify: `tests/fastmoss-validation.test.ts`
- Modify: `tests/static-daily-brief-render.test.ts`

- [x] **Step 1: Write the failing component assertions**

Assert that the FastMoss section renders one page-level heading beginning with `今天优先测试`, exposes the batch date, renders the top candidate as the primary decision, and labels the remaining products as comparison candidates.

- [x] **Step 2: Write the failing static-home assertions**

Replace the old `daily-brief`-first expectation with assertions that `fastmoss-decision` appears before `ranking-panel`, `ranking-panel` appears before `platform-analysis-details`, and the homepage no longer renders the generic `printer` illustration.

- [x] **Step 3: Run the focused tests and verify RED**

Run: `npm run test:unit -- tests/fastmoss-validation.test.ts tests/static-daily-brief-render.test.ts`

Expected: failures for the new heading, new ordering classes, and removed legacy hero.

### Task 2: Implement the React decision dashboard

**Files:**
- Modify: `app/components/fastmoss-validation-section.tsx`
- Modify: `app/components/three-platform-brief.tsx`
- Modify: `app/page.tsx`

- [x] **Step 1: Promote the top FastMoss candidate**

Render `batch.candidates[0]` as the page-level decision hero with verdict, 7-day sales, top-product sales, exact-match count, reason, risk, source link, and a concrete verification next step. Render the remaining candidates as compact comparison cards using the same batch fields.

- [x] **Step 2: Put ranking before analysis**

On the compact homepage variant, render `DailyRanking` first and place the existing three platform cards inside native `<details className="platform-analysis-details">`. Keep the full daily brief page expanded.

- [x] **Step 3: Remove the stale legacy hero from the homepage composition**

Compose the homepage as FastMoss decision → three-platform section → history. Preserve `DailyBrief` and all recommendation detail routes for existing callers and future fallback use.

- [x] **Step 4: Run focused tests and verify GREEN**

Run: `npm run test:unit -- tests/fastmoss-validation.test.ts tests/static-daily-brief-render.test.ts`

Expected: all focused tests pass.

### Task 3: Mirror the layout in GitHub Pages and style responsive states

**Files:**
- Modify: `app/lib/static-site/render.ts`
- Modify: `app/globals.css`
- Test: `tests/build-github-pages.test.ts`

- [x] **Step 1: Mirror semantic markup in the static renderer**

Make `renderFastMossValidationSection` use the same decision hierarchy and make compact `dailyBriefSection` render ranking before a native collapsed details block. Build `renderDailyBriefHome` directly from those sections instead of injecting them into the legacy hero HTML.

- [x] **Step 2: Add scoped dashboard styles**

Use the existing color variables and 12/14/16px spacing rhythm. Add desktop and mobile rules for the decision hero, comparison cards, collapsed platform details, visible three-item mobile navigation, 13–14px body copy, and keyboard focus states. Do not add a component or icon library.

- [x] **Step 3: Verify static output**

Run: `npm run test:unit -- tests/static-daily-brief-render.test.ts tests/build-github-pages.test.ts`

Expected: static homepage contains the new order and no generic printer illustration.

### Task 4: Quality gate and browser verification

**Files:**
- Review only: all files changed above

- [x] **Step 1: Run automated verification**

Run: `npm run lint`

Run: `npm run test:unit`

Run: `npm run build`

Run: `npm run pages:build`

Expected: every command exits 0.

- [x] **Step 2: Verify real browser states**

Check the homepage at 1440×1000, 1024×768, 768×1024, 390×844, and 320×800. Confirm no horizontal overflow, all three navigation items remain reachable, the first viewport identifies the latest candidate, the details disclosure works with keyboard input, and archive/trends/detail routes still load.

- [x] **Step 3: Review the diff**

Check correctness, readability, architecture, security, and performance. Confirm no data rules, APIs, Feishu settings, dependencies, or unrelated files changed.
