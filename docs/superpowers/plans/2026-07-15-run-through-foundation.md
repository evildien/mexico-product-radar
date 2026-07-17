# 跑通基础能力 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 补齐本地数据库初始化、API 降级、启动说明和质量门禁，让项目可以稳定跑通核心查看与数据接口流程。

**Architecture:** 复用现有 D1 migration、repository、静态数据 fallback 和页面路由。API 继续使用 D1 作为持久化来源，数据库不可用时读取现有静态数据；本阶段不改变推荐模型、数据库“一天一条”约束或飞书推送实现。

**Tech Stack:** vinext、React、TypeScript、Cloudflare D1/Miniflare、Drizzle migration、Vitest、ESLint。

---

### Task 1: 初始化本地 D1 数据库

**Files:**
- Use: `drizzle/0000_dazzling_lady_ursula.sql`
- Create: `wrangler.local.json`
- Modify: `package.json`
- Modify: `README.md`

- [ ] **Step 1: Add a repeatable local migration command**

Add `db:setup:local` to run the existing migration against the local D1 database named `site-creator-d1`, using the checked-in `wrangler.local.json` binding configuration.

- [ ] **Step 2: Run the migration locally**

Run `corepack pnpm run db:migrate:local` and verify the `recommendations` table exists.

- [ ] **Step 3: Document the correct startup and migration commands**

Update the quick-start section with the project port, the migration command, and the fact that port 5173 may belong to another project.

### Task 2: Make recommendation APIs usable with static fallback

**Files:**
- Modify: `app/api/recommendations/route.ts`
- Modify: `app/api/recommendations/[slug]/route.ts`
- Test: `tests/recommendation-api-fallback.test.ts`

- [ ] **Step 1: Write failing tests**

Cover list and detail behavior when the database query fails: the API must return the existing static recommendation data instead of a database error.

- [ ] **Step 2: Run the focused tests and verify they fail**

Run `corepack pnpm exec vitest run tests/recommendation-api-fallback.test.ts --config vitest.config.ts`.

- [ ] **Step 3: Reuse server fallback functions**

Route list requests through `getAllReports()` and detail requests through `getReport(slug)`, preserving existing query filters where the database is available.

- [ ] **Step 4: Run focused and full tests**

Run the focused test, then `corepack pnpm run test:unit`.

### Task 3: Fix lint scope

**Files:**
- Modify: `eslint.config.mjs`
- Test: existing lint command

- [ ] **Step 1: Exclude generated temporary output**

Add `work/**` to the existing global ignore list. Keep source directories included.

- [ ] **Step 2: Run lint**

Run `corepack pnpm run lint` and verify generated bundles no longer produce errors.

### Task 4: Verify the run-through path

**Files:**
- No production file changes expected.

- [ ] **Step 1: Run the full verification suite**

Run `corepack pnpm run test`, `corepack pnpm run lint`, and `corepack pnpm run pages:test`.

- [ ] **Step 2: Start the local app on the documented port**

Run `corepack pnpm dev --host localhost --port 3000` and verify homepage, archive, trends, daily brief, product detail, list API, and detail API.

- [ ] **Step 3: Record remaining limitations**

Do not change the database date uniqueness rule, automatic source collection, sales-result feedback, visual design, or Feishu push behavior in this phase; list them as later work.

---

# Phase 2: Source collection and real-data verification

**Goal:** Add the smallest auditable source-checking path before changing UI or performance.

**Confirmed scope:**

- Read the existing JSON reports and daily briefs.
- Validate report structure using the existing validators.
- Probe referenced HTTPS sources with the platform runtime's built-in `fetch`.
- Report reachability separately from evidence quality; a reachable page is not proof of sales, price, or demand.
- Do not scrape dynamic marketplaces, add credentials, add a crawler dependency, alter the schema, or send Feishu messages.

### Task 5: Add a source verification command

- [x] Collect unique source and media URLs from current report files.
- [x] Run bounded HTTP checks with timeout and clear status categories.
- [x] Fail only when a source marked `available` is unreachable; keep `blocked`, `invalid`, and `unverified` as explicit audit results.
- [x] Add unit tests with mocked `fetch` for reachable, failed, and intentionally blocked sources.
- [x] Detect HTTP 200 responses that finish on obvious login, captcha, or account-verification URLs.
- [x] Save a structured audit file with `--json --out <path>` without changing source data or the database.

### Task 6: Document the evidence boundary

- [x] Add the command and output meaning to the root README.
- [x] Make clear that HTTP reachability does not verify commercial metrics.

### Checkpoint: Phase 2

- [x] Source verification command runs against current data.
- [x] Existing unit tests, build, lint, and page tests pass.
- [x] No UI or performance files are changed.

**Known gate result:** the strict verification command currently reports intermittent external failures for some sources marked `available` (timeouts, network failures, and authentication redirects). The tool records these failures for review but does not rewrite source status automatically.
