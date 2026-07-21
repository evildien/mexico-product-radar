# Intelligence Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add platform-specific LLM-written advice to each recommendation report via `report.intelligence`.

**Tech Stack:** TypeScript, Vitest, `fetch()`, existing `RecommendationReport` type.

## Global Constraints

- Three parallel requests per product (TK, ML, Temu).
- Each prompt produces 150–250 characters of plain Chinese text.
- Network/timeout/4xx/5xx never block the main validation pipeline.
- Data-insufficient clauses must be stated literally, not fabricated.
- Do not touch Feishu, GitHub Actions, or existing automation schedules.
- All 220 tests must pass after implementation.

---

### Task 1: Type and prompt definitions

**Files:**
- Create: `app/lib/intelligence/types.ts`
- Create: `app/lib/intelligence/prompts.ts`

**Interfaces:**
- Produces: `IntelligenceResult`, `PlatformIntelligenceMap`.
- Consumes: `FastMossProductMatch` or partial report fields.

- [x] **Step 1: Define types**

```typescript
// app/lib/intelligence/types.ts
export type PlatformKey = "tiktok-mx" | "mercado-libre-mx" | "temu-mx";

export interface IntelligenceResult {
  platform: PlatformKey;
  text: string;
  tokensUsed: number;
}
```

- [x] **Step 2: Define three prompt templates**

```typescript
// app/lib/intelligence/prompts.ts
// buildTikTokPrompt(match: FastMossProductMatch): string
// buildMLPrompt(match: FastMossProductMatch): string
// buildTemuPrompt(match: FastMossProductMatch): string
```

Each function reads product fields from the match and returns a string ready for the `messages` array.

- [x] **Step 3: Commit**

```powershell
git add app/lib/intelligence/types.ts app/lib/intelligence/prompts.ts
git commit -m "feat: define intelligence types and prompts"
```

### Task 2: Generate function with error handling

**Files:**
- Create: `app/lib/intelligence/generate.ts`
- Test: `tests/intelligence-generation.test.ts`

**Interfaces:**
- Produces: `generateIntelligence(match, platform): Promise<IntelligenceResult | null>`.
- Consumes: `APIBEST_API_KEY` env var.

- [x] **Step 1: Write the failing tests**

```typescript
describe("intelligence generation", () => {
  it("returns null when API key is missing", async () => { /* red */ });
  it("returns text for a valid API response", async () => { /* green */ });
  it("returns null on 4xx without retry", async () => { /* green */ });
  it("retries once on 5xx then returns null", async () => { /* green */ });
  it("returns null on timeout after single retry", async () => { /* green */ });
});
```

All tests use a mock `fetch` — never a real API call.

- [x] **Step 2: Run the targeted test and verify RED**

Run: `pnpm exec vitest run tests/intelligence-generation.test.ts`

Expected: FAIL (no implementation yet).

- [x] **Step 3: Implement `generateIntelligence`**

```typescript
export async function generateIntelligence(
  match: FastMossProductMatch,
  platform: PlatformKey,
): Promise<IntelligenceResult | null> {
  const apiKey = process.env.APIBEST_API_KEY;
  if (!apiKey) return null;

  const prompt = selectPrompt(match, platform);
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(APIBEST_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: MODEL, messages: [{ role: "user", content: prompt }], max_tokens: 300, temperature: 0.3 }),
        signal: AbortSignal.timeout(30_000),
      });

      if (response.status === 401 || response.status === 403) return null;
      if (response.status === 429) return null;

      if (!response.ok) {
        if (response.status >= 500) { lastError = new Error(`HTTP ${response.status}`); continue; }
        return null;
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text || text.length < 20) return null;

      return { platform, text, tokensUsed: data.usage?.total_tokens ?? 0 };
    } catch (err) {
      lastError = err as Error;
      if (err instanceof DOMException && err.name === "TimeoutError") continue;
    }
  }

  return null;
}
```

- [x] **Step 4: Run full tests**

Run: `pnpm exec vitest run tests/intelligence-generation.test.ts`

Expected: 5 tests pass.

Run: `pnpm test:unit`

Expected: 220+ tests pass.

- [x] **Step 5: Commit**

```powershell
git add app/lib/intelligence/generate.ts tests/intelligence-generation.test.ts
git commit -m "feat: implement intelligence generation"
```

### Task 3: Integration into validation pipeline

**Files:**
- Modify: `scripts/validate-fastmoss.ts`

**Interfaces:**
- Consumes: `generateIntelligence` and `FastMossProductMatch`.

- [x] **Step 1: Add intelligence field to validated output**

In `validateFastMossPackage`, after media merge and before push to candidates, call `generateIntelligence` for the matched product and attach to `report.intelligence`.

```typescript
const intelligence = await generateIntelligence(match, platform);
validated.report.intelligence = intelligence?.text;
```

Placement: after media merge, before `candidates.push()`.

- [x] **Step 2: Run the validation tests**

Run: `pnpm exec vitest run tests/fastmoss-validation.test.ts`

Mock `generateIntelligence` to return a fixed result so tests pass without live API.

- [x] **Step 3: Commit**

```powershell
git add scripts/validate-fastmoss.ts tests/fastmoss-validation.test.ts
git commit -m "feat: integrate intelligence into validation"
```

### Task 4: (Manual) Connectivity test

Run: `$env:APIBEST_API_KEY="<key>"; npx tsx scripts/test-apibest-connectivity.ts`

If it passes, generate real intelligence for existing validated data.

- [x] Run connectivity script with real API key
- [x] Verify three-platform prompt results are relevant and under budget

