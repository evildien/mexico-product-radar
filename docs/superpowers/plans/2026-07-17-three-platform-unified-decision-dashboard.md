# Three-Platform Unified Decision Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the homepage's unrelated FastMoss shortlist and old three-platform ranking with one equal-weight TikTok, Temu, and Mercado Libre decision card set whose products are explicitly bound to their FastMoss validation results.

**Architecture:** Keep the existing FastMoss collection and validation files unchanged, and add one small platform-assignment document that binds each validated candidate slug to a target channel and Chinese business copy. A pure builder joins that assignment to `STATIC_FASTMOSS_BATCH`; both React and GitHub Pages consume the resulting `PlatformDecisionBatch`. The old three-platform brief remains available on its detail route, but it is removed from the homepage.

**Tech Stack:** TypeScript, React 19, vinext, Vitest, existing JSON data pipeline, native `<details>`, existing CSS tokens and GitHub Pages renderer.

**Git constraint:** The workspace is already dirty and belongs to the user. Do not create commits, branches, worktrees, resets, checkouts, or pushes. Each task ends with `git diff --check` and a scoped diff review instead of a commit.

---

## File Structure

### Create

- `data/platform-decisions/latest.json` — current explicit platform-to-product assignment and Chinese decision copy.
- `app/lib/platform-decisions/types.ts` — unified homepage data contract and channel labels.
- `app/lib/platform-decisions/static-data.ts` — pure join/validation function and current static export.
- `app/components/platform-decision-dashboard.tsx` — React three-card homepage decision surface.
- `tests/platform-decision-data.test.ts` — data binding, ordering, missing-validation and duplicate-channel tests.

### Modify

- `app/page.tsx` — render only the unified decision dashboard before history.
- `app/globals.css` — minimal responsive styles for the new equal-weight cards and details.
- `app/lib/static-site/render.ts` — static equivalent and new homepage composition.
- `scripts/build-github-pages.ts` — use the unified batch for `index.html`.
- `tests/decision-dashboard.test.tsx` — replace winner/ranking expectations with three equal platform decisions.
- `tests/three-platform-ui.test.ts` — assert the dynamic homepage no longer composes two product systems.
- `tests/static-daily-brief-render.test.ts` — test the static unified decision section and stale-date wording.
- `tests/build-github-pages.test.ts` — assert the generated homepage has exactly one platform decision set.
- `C:/Users/Administrator/.codex/skills/mexico-product-radar-daily-collection/SKILL.md` — require one explicit channel assignment per candidate.
- `codex-portable/mexico-product-radar-daily-collection/SKILL.md` — portable copy of the same rule.
- `codex-portable/mexico-product-radar-daily-collection/references/automation-prompt.md` — daily task writes the platform assignment before publishing.

### Preserve

- `app/lib/fastmoss/static-data.ts` and `app/components/trend-dashboard.tsx` — the trend page may continue to sort the FastMoss snapshot by sales; the no-ranking rule applies to the homepage.
- `app/components/three-platform-brief.tsx`, `app/components/daily-ranking.tsx`, and `/briefs/:slug` — historical brief detail remains accessible.
- All APIs, scoring logic, Feishu code and existing historical JSON.

---

### Task 1: Build the explicit platform-to-FastMoss data boundary

**Files:**
- Create: `data/platform-decisions/latest.json`
- Create: `app/lib/platform-decisions/types.ts`
- Create: `app/lib/platform-decisions/static-data.ts`
- Create: `tests/platform-decision-data.test.ts`

- [ ] **Step 1: Write the failing platform binding tests**

Create `tests/platform-decision-data.test.ts` with fixtures that use the existing `FastMossHomepageBatch` shape:

```ts
import { describe, expect, it } from "vitest";
import type { FastMossHomepageBatch } from "../app/lib/fastmoss/static-data";
import { buildPlatformDecisionBatch } from "../app/lib/platform-decisions/static-data";

const fastMossBatch: FastMossHomepageBatch = {
  date: "2026-07-17",
  checkedAt: "2026-07-17T08:00:00.000Z",
  candidates: [
    { rank: 1, slug: "light", productZh: "感应灯", productEs: "Lámpara", verdict: "recommend", sales7dTotal: 350, topSales7d: 292, matchedCount: 2, reason: "达到测试门槛", risk: "English source risk", requiredTitleGroups: [["lampara"]], excludedTitleTerms: [], topProductUrl: "https://www.fastmoss.com/zh/e-commerce/detail/1" },
    { rank: 2, slug: "plug", productZh: "智能插座", productEs: "Enchufe", verdict: "watch", sales7dTotal: 101, topSales7d: 50, matchedCount: 8, reason: "有成交但未达门槛", risk: "English source risk", requiredTitleGroups: [["enchufe"]], excludedTitleTerms: [], topProductUrl: "https://www.fastmoss.com/zh/e-commerce/detail/2" },
    { rank: 3, slug: "soap", productZh: "感应洗手机", productEs: "Dispensador", verdict: "watch", sales7dTotal: 1, topSales7d: 1, matchedCount: 4, reason: "证据偏弱", risk: "English source risk", requiredTitleGroups: [["dispensador"]], excludedTitleTerms: [], topProductUrl: "https://www.fastmoss.com/zh/e-commerce/detail/3" },
  ],
};

const config = {
  date: "2026-07-17",
  decisions: [
    { channel: "tiktok-mx", slug: "light", productZh: "感应灯", productEs: "Lámpara", whyRecommended: "适合短视频演示", riskZh: "先验证误触发", nextAction: "安排感应距离测试", validationSource: "fastmoss" },
    { channel: "temu-mx", slug: "plug", productZh: "智能插座", productEs: "Enchufe", whyRecommended: "标准化套装方便比价", riskZh: "先确认市电安全", nextAction: "核对插头和负载", validationSource: "fastmoss" },
    { channel: "mercado-libre-mx", slug: "soap", productZh: "感应洗手机", productEs: "Dispensador", whyRecommended: "本地家居场景明确", riskZh: "先验证堵泵", nextAction: "做不同液体测试", validationSource: "fastmoss" },
  ],
};

describe("platform decision data", () => {
  it("binds one validated product to each platform without a cross-platform rank", () => {
    const result = buildPlatformDecisionBatch(config, fastMossBatch);
    expect(result.decisions.map((item) => item.channel)).toEqual(["tiktok-mx", "temu-mx", "mercado-libre-mx"]);
    expect(result.decisions.map((item) => item.validation?.slug)).toEqual(["light", "plug", "soap"]);
    expect(result.decisions.map((item) => item.status)).toEqual(["recommend", "watch", "watch"]);
    expect(result.decisions.every((item) => !("rank" in item))).toBe(true);
  });

  it("keeps the platform product and marks it pending when validation is absent", () => {
    const result = buildPlatformDecisionBatch(config, { ...fastMossBatch, candidates: fastMossBatch.candidates.slice(0, 2) });
    expect(result.decisions[2].productZh).toBe("感应洗手机");
    expect(result.decisions[2].status).toBe("pending");
    expect(result.decisions[2].validation).toBeNull();
  });

  it("rejects duplicate or missing platform assignments", () => {
    const duplicate = { ...config, decisions: config.decisions.map((item, index) => index === 2 ? { ...item, channel: "temu-mx" } : item) };
    expect(() => buildPlatformDecisionBatch(duplicate, fastMossBatch)).toThrow(/TikTok、Temu、Mercado Libre/);
  });
});
```

- [ ] **Step 2: Run the test to verify RED**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/platform-decision-data.test.ts --config vitest.config.ts
```

Expected: FAIL because `app/lib/platform-decisions/static-data.ts` does not exist.

- [ ] **Step 3: Add the minimal shared contract**

Create `app/lib/platform-decisions/types.ts`:

```ts
import type { FastMossHomepageCandidate } from "../fastmoss/static-data";
import type { DailyChannel } from "../daily-briefs/types";
import type { Verdict } from "../recommendations/types";

export const PLATFORM_DECISION_CHANNELS: DailyChannel[] = ["tiktok-mx", "temu-mx", "mercado-libre-mx"];
export const PLATFORM_DECISION_LABELS: Record<DailyChannel, string> = {
  "tiktok-mx": "TikTok Mexico",
  "temu-mx": "Temu Mexico",
  "mercado-libre-mx": "Mercado Libre Mexico",
};

export interface PlatformDecisionConfigItem {
  channel: DailyChannel;
  slug: string;
  productZh: string;
  productEs: string;
  whyRecommended: string;
  riskZh: string;
  nextAction: string;
  validationSource: "fastmoss";
}

export interface PlatformDecisionConfig {
  date: string;
  decisions: PlatformDecisionConfigItem[];
}

export interface PlatformDecision extends PlatformDecisionConfigItem {
  status: Verdict | "pending";
  validation: FastMossHomepageCandidate | null;
}

export interface PlatformDecisionBatch {
  date: string;
  checkedAt: string | null;
  decisions: PlatformDecision[];
}
```

- [ ] **Step 4: Implement the pure join and static export**

Create `app/lib/platform-decisions/static-data.ts`:

```ts
import configValue from "../../../data/platform-decisions/latest.json";
import { STATIC_FASTMOSS_BATCH, type FastMossHomepageBatch } from "../fastmoss/static-data";
import {
  PLATFORM_DECISION_CHANNELS,
  type PlatformDecisionBatch,
  type PlatformDecisionConfig,
  type PlatformDecisionConfigItem,
} from "./types";

function requireText(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${label}不能为空`);
}

function validateConfig(value: unknown): PlatformDecisionConfig {
  if (!value || typeof value !== "object") throw new Error("三平台决策配置无效");
  const config = value as PlatformDecisionConfig;
  requireText(config.date, "三平台决策日期");
  if (!Array.isArray(config.decisions) || config.decisions.length !== 3) throw new Error("三平台决策必须包含 TikTok、Temu、Mercado Libre");
  const channels = config.decisions.map((item) => item.channel);
  if (!PLATFORM_DECISION_CHANNELS.every((channel, index) => channels[index] === channel)) throw new Error("三平台决策顺序必须是 TikTok、Temu、Mercado Libre");
  const slugs = new Set<string>();
  config.decisions.forEach((item: PlatformDecisionConfigItem, index) => {
    for (const [key, label] of [["slug", "slug"], ["productZh", "中文产品名"], ["productEs", "西语产品名"], ["whyRecommended", "推荐理由"], ["riskZh", "中文风险"], ["nextAction", "下一步"]] as const) requireText(item[key], `平台决策${index + 1}${label}`);
    if (item.validationSource !== "fastmoss") throw new Error(`平台决策${index + 1}当前验证来源必须是 fastmoss`);
    if (slugs.has(item.slug)) throw new Error("三个平台必须使用三个不同产品");
    slugs.add(item.slug);
  });
  return config;
}

export function buildPlatformDecisionBatch(configValue: unknown, fastMossBatch: FastMossHomepageBatch): PlatformDecisionBatch {
  const config = validateConfig(configValue);
  const sameDate = config.date === fastMossBatch.date;
  const candidates = new Map(fastMossBatch.candidates.map((candidate) => [candidate.slug, candidate]));
  return {
    date: config.date,
    checkedAt: sameDate ? fastMossBatch.checkedAt : null,
    decisions: config.decisions.map((item) => {
      const validation = sameDate ? candidates.get(item.slug) ?? null : null;
      return { ...item, status: validation?.verdict ?? "pending", validation };
    }),
  };
}

export const STATIC_PLATFORM_DECISION_BATCH = buildPlatformDecisionBatch(configValue, STATIC_FASTMOSS_BATCH);
```

- [ ] **Step 5: Add the current explicit assignment**

Create `data/platform-decisions/latest.json` with the three existing 2026-07-17 validated slugs. Use these assignments and Chinese summaries:

```json
{
  "date": "2026-07-17",
  "decisions": [
    {
      "channel": "tiktok-mx",
      "slug": "rechargeable-pir-motion-light-mx-2026-07-17",
      "productZh": "USB-C 充电 PIR 感应灯",
      "productEs": "Lámpara LED recargable USB con sensor de movimiento PIR",
      "whyRecommended": "感应亮灯效果容易用短视频演示，FastMoss 近 7 日同类销量已经达到测试门槛。",
      "riskZh": "误触发或漏触发会快速影响评价，打样前必须测试不同距离、角度和环境光。",
      "nextAction": "先复核头部商品价格和评论，再安排感应距离、续航和充电安全测试。",
      "validationSource": "fastmoss"
    },
    {
      "channel": "temu-mx",
      "slug": "wifi-smart-plug-pack-mx-2026-07-17",
      "productZh": "Alexa/Google Home 兼容 Wi-Fi 智能插座套装",
      "productEs": "Paquete de enchufes inteligentes Wi-Fi compatibles con Alexa y Google Home",
      "whyRecommended": "标准化套装方便比较价格和功能，已有真实成交，但当前销量还不足以直接放大测试。",
      "riskZh": "涉及市电安全和合规，风险明显高于低压小电器，必须先确认插头、负载和认证要求。",
      "nextAction": "核对墨西哥插头规格、额定负载和认证资料，再决定是否安排样品。",
      "validationSource": "fastmoss"
    },
    {
      "channel": "mercado-libre-mx",
      "slug": "automatic-infrared-soap-dispenser-mx-2026-07-17",
      "productZh": "USB-C 红外感应自动洗手机",
      "productEs": "Dispensador automático de jabón con sensor infrarrojo y USB-C",
      "whyRecommended": "墨西哥本地平台已有同类商品和使用场景，但 FastMoss 近期成交仍弱，适合继续观察。",
      "riskZh": "泵体堵塞和泡沫液兼容性可能导致退货，需要先做不同液体和连续出液测试。",
      "nextAction": "先验证泵体、感应距离和液体兼容性，再评估是否进入 Mercado Libre 样品测试。",
      "validationSource": "fastmoss"
    }
  ]
}
```

- [ ] **Step 6: Run GREEN and inspect scope**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/platform-decision-data.test.ts --config vitest.config.ts
node .\node_modules\typescript\bin\tsc --noEmit
git diff --check -- data/platform-decisions app/lib/platform-decisions tests/platform-decision-data.test.ts
```

Expected: 3 tests pass, typecheck exits 0, no whitespace errors. Do not commit.

---

### Task 2: Render the equal-weight React decision dashboard

**Files:**
- Create: `app/components/platform-decision-dashboard.tsx`
- Modify: `tests/decision-dashboard.test.tsx`

- [ ] **Step 1: Replace the winner/ranking test with user-facing behavior tests**

Update `tests/decision-dashboard.test.tsx` to render `PlatformDecisionDashboard` with a three-decision batch. Assert:

```tsx
expect(html).toContain("今日三平台新品建议");
expect(html).toContain("TikTok Mexico");
expect(html).toContain("Temu Mexico");
expect(html).toContain("Mercado Libre Mexico");
expect(html).toContain("建议打样");
expect(html).toContain("继续观察");
expect(html).toContain("查看详细依据");
expect(html).toContain("外部市场验证信号，不是该平台官方销量");
expect(html).not.toContain("TOP 1");
expect(html).not.toContain("SHORTLIST");
expect(html).not.toContain("LATEST VERIFIED DECISION");
```

Add a stale-data case with `today="2026-07-18"` and assert `最近一期三平台新品建议` plus `最近一次有效数据：2026-07-17`. Add a pending case and assert `等待数据验证` and `数据不足`, with no `建议打样` on that card.

- [ ] **Step 2: Run the test to verify RED**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/decision-dashboard.test.tsx --config vitest.config.ts
```

Expected: FAIL because the new component does not exist.

- [ ] **Step 3: Implement the React component with native details**

Create `app/components/platform-decision-dashboard.tsx`. Use the shared channel labels and these exact mappings:

```tsx
const statusLabels = {
  recommend: "建议打样",
  watch: "继续观察",
  reject: "暂不推进",
  pending: "等待数据验证",
} as const;
```

The component signature is:

```tsx
export function PlatformDecisionDashboard({ batch, today = new Date().toISOString().slice(0, 10) }: { batch: PlatformDecisionBatch; today?: string })
```

Render one page heading, then `batch.decisions.map` into three `<article className="platform-decision-card">` elements. Each card must show platform label, Chinese product name, status, `whyRecommended`, `riskZh`, and `nextAction` before its `<details>`. Inside details:

- show the Spanish product name;
- when `validation === null`, show `FastMoss 尚未完成验证，不能据此判断市场销量。`;
- when `matchedCount === 0`, show `近 7 日相关销量：数据不足` instead of `0`;
- otherwise show sales, top sales and accurate match count;
- show `FastMoss 当前提供的是外部市场验证信号，不是该平台官方销量。` on Temu and Mercado Libre;
- show the FastMoss product link only when `topProductUrl` exists.
- when validation exists, show `查看完整产品分析` linking to `/recommendations/${decision.slug}` so the existing report sources, evidence and product details remain reachable; omit this link for pending products that have not entered published history.

Do not render any `rank`, `TOP`, winner, shortlist or global priority language.

- [ ] **Step 4: Run GREEN**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/decision-dashboard.test.tsx --config vitest.config.ts
git diff --check -- app/components/platform-decision-dashboard.tsx tests/decision-dashboard.test.tsx
```

Expected: all dashboard tests pass. Do not commit.

---

### Task 3: Replace the dynamic homepage composition and add minimal responsive styles

**Files:**
- Modify: `app/page.tsx`
- Modify: `app/globals.css`
- Modify: `tests/three-platform-ui.test.ts`

- [ ] **Step 1: Write the failing homepage composition assertions**

Update the source-composition test to require:

```ts
expect(home).toContain("<PlatformDecisionDashboard");
expect(home).toContain("STATIC_PLATFORM_DECISION_BATCH");
expect(home).not.toContain("<FastMossValidationSection");
expect(home).not.toContain("<ThreePlatformBrief");
```

Keep the existing direct `DailyRanking` date behavior test because the historical brief route still uses it.

- [ ] **Step 2: Run RED**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/three-platform-ui.test.ts --config vitest.config.ts
```

Expected: FAIL because `app/page.tsx` still renders both old sections.

- [ ] **Step 3: Compose one homepage product system**

In `app/page.tsx`:

- remove imports for `ThreePlatformBrief`, `FastMossValidationSection`, `getLatestDailyBrief`, and `STATIC_FASTMOSS_BATCH`;
- import `PlatformDecisionDashboard` and `STATIC_PLATFORM_DECISION_BATCH`;
- fetch only `getAllReports()`;
- render `<PlatformDecisionDashboard batch={STATIC_PLATFORM_DECISION_BATCH} />` before the unchanged history section.

Do not delete the brief detail route or its components.

- [ ] **Step 4: Add only the CSS needed for hierarchy and reflow**

Append styles using existing variables:

```css
.platform-decision-dashboard>.section-heading{margin:0 0 16px}
.platform-decision-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.platform-decision-card{display:flex;flex-direction:column;gap:14px;padding:18px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}
.platform-decision-card__header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.platform-decision-card h2{margin:4px 0 0;font-size:20px;line-height:1.35}
.platform-decision-card__reason,.platform-decision-card__risk,.platform-decision-card__next{margin:0;font-size:14px;line-height:1.65}
.platform-decision-card__risk{padding:12px;border-radius:10px;background:#211622;color:#ffe4e6}
.platform-decision-card__next{padding:12px;border-radius:10px;background:#102a2b;color:#ccfbf1}
.platform-decision-card details{margin-top:auto;border-top:1px solid var(--line);padding-top:12px}
.platform-decision-card summary{cursor:pointer;color:var(--teal);font-weight:700}
.platform-decision-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}
.platform-decision-metrics span{padding:10px;border-radius:8px;background:var(--panel-2);font-size:12px}
@media(max-width:900px){.platform-decision-grid{grid-template-columns:1fr}}
```

Do not change global colors, typography, navigation or unrelated cards.

- [ ] **Step 5: Run GREEN and focused type/lint checks**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/decision-dashboard.test.tsx tests/three-platform-ui.test.ts --config vitest.config.ts
node .\node_modules\typescript\bin\tsc --noEmit
npm.cmd run lint
git diff --check -- app/page.tsx app/globals.css tests/three-platform-ui.test.ts
```

Expected: focused tests and typecheck pass; lint has no new errors or warnings. The existing `media-list.tsx` image warning may remain. Do not commit.

---

### Task 4: Make GitHub Pages render the same unified dashboard

**Files:**
- Modify: `app/lib/static-site/render.ts`
- Modify: `scripts/build-github-pages.ts`
- Modify: `tests/static-daily-brief-render.test.ts`
- Modify: `tests/build-github-pages.test.ts`

- [ ] **Step 1: Write failing static parity tests**

Replace the old static homepage test with a `renderPlatformDecisionHome` test using the same three-decision fixture as the React test. Assert all three platform labels, statuses, risks and actions. Assert the HTML does not contain:

```ts
expect(html).not.toContain("LATEST VERIFIED DECISION");
expect(html).not.toContain("SHORTLIST");
expect(html).not.toContain("LATEST THREE-CHANNEL RANKING");
expect(html).not.toContain("TOP 1");
expect(html).not.toContain("ranking-panel");
```

Keep `renderDailyBriefPage` tests unchanged because the historical brief detail page still shows its saved ranking.

Update `tests/build-github-pages.test.ts` so generated `index.html` contains TikTok, Temu and Mercado Libre exactly once as decision-card platform headings and contains no old homepage ranking classes.

- [ ] **Step 2: Run RED**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/static-daily-brief-render.test.ts tests/build-github-pages.test.ts --config vitest.config.ts
```

Expected: FAIL because the static homepage still composes FastMoss winner → old ranking → collapsed platform cards.

- [ ] **Step 3: Add the escaped static dashboard renderer**

In `app/lib/static-site/render.ts`:

- import `PlatformDecisionBatch` and `PLATFORM_DECISION_LABELS`;
- add `renderPlatformDecisionSection(batch, today)` that emits the same order and wording as the React component;
- pass every JSON-backed string through `escapeHtml`;
- emit `数据不足` for no validation or `matchedCount === 0`;
- omit the FastMoss link when absent;
- when validation exists, emit an escaped internal link to `/recommendations/${decision.slug}/` for the full report;
- add `renderPlatformDecisionHome(batch, reports, options, today)` that renders unified decision section → unchanged history.

Remove the old FastMoss-winner section from the homepage composition. Keep trend rendering and daily brief detail rendering unchanged.

- [ ] **Step 4: Switch the Pages builder**

In `scripts/build-github-pages.ts`, import `STATIC_PLATFORM_DECISION_BATCH` and call:

```ts
renderPlatformDecisionHome(STATIC_PLATFORM_DECISION_BATCH, reports, options)
```

for `index.html`. Continue building daily brief detail pages and recommendation pages exactly as before.

- [ ] **Step 5: Run GREEN and generate Pages output**

Run:

```powershell
node .\node_modules\vitest\vitest.mjs run tests/static-daily-brief-render.test.ts tests/build-github-pages.test.ts --config vitest.config.ts
npm.cmd run pages:test
npm.cmd run pages:build
git diff --check -- app/lib/static-site/render.ts scripts/build-github-pages.ts tests/static-daily-brief-render.test.ts tests/build-github-pages.test.ts
```

Expected: static tests pass and Pages build generates the existing route set with the new unified `index.html`. Do not commit.

---

### Task 5: Update the installed and portable daily collection instructions

**Files:**
- Modify: `C:/Users/Administrator/.codex/skills/mexico-product-radar-daily-collection/SKILL.md`
- Modify: `codex-portable/mexico-product-radar-daily-collection/SKILL.md`
- Modify: `codex-portable/mexico-product-radar-daily-collection/references/automation-prompt.md`

- [ ] **Step 1: Add the explicit three-platform selection rule**

In both `SKILL.md` copies, require each daily run to select exactly one unique product for each channel in this order:

```text
tiktok-mx → temu-mx → mercado-libre-mx
```

All three products still go through FastMoss. State explicitly that FastMoss is an external market validation signal for Temu and Mercado Libre, not their official platform sales.

- [ ] **Step 2: Require the daily platform decision file**

After successful FastMoss import, instruct the task to write `data/platform-decisions/latest.json` with the exact validated slugs and Chinese `whyRecommended`, `riskZh`, and `nextAction`. The task must refuse to publish when:

- channels are duplicated or missing;
- product slugs are duplicated;
- a product slug is absent from the same-date FastMoss batch;
- risk or next action is empty;
- a missing validation is labeled `建议打样`.

Do not add API, Feishu or Damai steps.

- [ ] **Step 3: Update the portable automation prompt and compare copies**

Add the same rules to `automation-prompt.md`, then run:

```powershell
Select-String -Path 'C:\Users\Administrator\.codex\skills\mexico-product-radar-daily-collection\SKILL.md','codex-portable\mexico-product-radar-daily-collection\SKILL.md','codex-portable\mexico-product-radar-daily-collection\references\automation-prompt.md' -Pattern 'tiktok-mx','temu-mx','mercado-libre-mx','data/platform-decisions/latest.json','不是该平台官方销量'
git diff --check -- codex-portable
```

Expected: every required phrase appears in all relevant instruction copies; no whitespace errors. Do not commit.

---

### Task 6: Full review and release-candidate verification

**Files:**
- Review all files listed above; do not add new scope.

- [ ] **Step 1: Run CodeGraph blast-radius review**

Run:

```powershell
codegraph.cmd explore "PlatformDecisionDashboard STATIC_PLATFORM_DECISION_BATCH renderPlatformDecisionHome callers and homepage blast radius"
```

Verify that the dynamic homepage and Pages builder use the unified batch, while trend and brief detail routes remain intact.

- [ ] **Step 2: Run the full automated gate**

Run:

```powershell
node .\node_modules\typescript\bin\tsc --noEmit
npm.cmd test
npm.cmd run lint
npm.cmd run pages:test
npm.cmd run pages:build
git diff --check
```

Expected:

- typecheck exits 0;
- all Vitest and rendered HTML tests pass;
- vinext build exits 0;
- lint has no new issue beyond the already-known `media-list.tsx` image warning;
- Pages tests and build pass.

- [ ] **Step 3: Run independent spec and quality reviews**

Dispatch a fresh spec reviewer, then a fresh code-quality reviewer. Both must inspect actual files and verify:

- exactly three equal platform decisions;
- no homepage cross-platform ranking;
- same slug binds platform copy and FastMoss validation;
- missing validation cannot become `建议打样`;
- zero matches display `数据不足`;
- Chinese summary/risk/action are visible before details;
- no API, Feishu, scoring or Damai changes.

Fix every Critical or Important finding and re-run the focused tests before continuing.

- [ ] **Step 4: Verify in a real browser**

Start the local site on port 3100 and inspect `/`, `/trends`, one `/briefs/:slug`, and one recommendation detail route.

At 1440×1000 and 390×844 verify:

- the homepage has three equal platform cards;
- all card summaries are understandable in Chinese without expanding;
- details expand and links remain usable;
- no old winner, shortlist or ranking appears on the homepage;
- no horizontal overflow;
- console has no new error or warning.

- [ ] **Step 5: Stop before GitHub publication**

Report the final diff, tests, browser results and known warnings to the user. Keep the local server open for user acceptance. Do not commit or push until the user explicitly says `可以上传` after testing this redesigned page.
