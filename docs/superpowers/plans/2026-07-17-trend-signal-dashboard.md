# Trend Signal Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the count-only trends page with an evidence-aware signal dashboard based exclusively on saved recommendation records and the latest FastMoss batch.

**Architecture:** Add one shared pure summary function so the React page and GitHub Pages renderer use identical date, platform, category, and recent-record calculations. Render the latest FastMoss snapshot separately from historical recommendations and explicitly warn when the number of recorded dates is insufficient for a long-term trend curve.

**Tech Stack:** TypeScript, React 19, vinext, Vitest, existing CSS and static HTML renderer.

---

### Task 1: Define and test the trend summary

**Files:**
- Create: `app/lib/trends/summary.ts`
- Create: `tests/trend-summary.test.ts`

- [x] **Step 1: Write failing summary tests**

Assert unique date coverage and range, verdict and rising counts, platform counts, category frequency ordering, and newest-first recent records.

- [x] **Step 2: Run the focused test and verify RED**

Run: `npm run test:unit -- tests/trend-summary.test.ts`

Expected: failure because `buildTrendSummary` does not exist.

- [x] **Step 3: Implement the smallest pure summary function**

Use arrays, `Set`, `Map`, and sorting only. Return `hasEnoughHistory` when there are at least seven distinct report dates; do not extrapolate missing dates or sales.

- [x] **Step 4: Run the focused test and verify GREEN**

Run the same command and expect all summary assertions to pass.

### Task 2: Build the React signal dashboard

**Files:**
- Create: `app/components/trend-dashboard.tsx`
- Modify: `app/trends/page.tsx`
- Create: `tests/trend-dashboard.test.tsx`

- [x] **Step 1: Write the failing component test**

Require the data-coverage warning, latest FastMoss snapshot, platform distribution, category frequency, and recent evidence timeline.

- [x] **Step 2: Implement the dashboard**

Render four summary metrics, an honest coverage banner, FastMoss 7-day sales rows, platform bars, category counts, and up to nine recent recommendation links. Reuse existing status labels and routes.

- [x] **Step 3: Verify component tests**

Run: `npm run test:unit -- tests/trend-dashboard.test.tsx tests/trend-summary.test.ts`

Expected: pass.

### Task 3: Mirror GitHub Pages and add responsive styles

**Files:**
- Modify: `app/lib/static-site/render.ts`
- Modify: `scripts/build-github-pages.ts`
- Modify: `app/globals.css`
- Modify: `tests/build-github-pages.test.ts`

- [x] **Step 1: Pass the latest FastMoss batch to `renderTrends`**

Render the same sections and labels with escaped external data and base-path-aware links.

- [x] **Step 2: Add scoped responsive CSS**

Use existing tokens, native bars, and two-column desktop/one-column mobile layout. Keep all body copy at 13px or larger on small screens.

- [x] **Step 3: Verify static output**

Assert generated `trends/index.html` contains the FastMoss snapshot, coverage warning, timeline links, and no invented line chart.

### Task 4: Verification and review

**Files:**
- Review only: all files above

- [x] **Step 1: Run `npm test`, `npm run lint`, and `npm run pages:build`**
- [x] **Step 2: Check 1440, 1024, 768, 390, and 320 widths in a real browser**
- [x] **Step 3: Verify homepage, archive, trends, details, and static output remain consistent**
- [x] **Step 4: Review correctness, readability, architecture, security, and performance**
