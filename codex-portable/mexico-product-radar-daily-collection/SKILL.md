---
name: mexico-product-radar-daily-collection
description: "Use when Codex must run or restore this project's daily Mexico product candidate collection: collect public evidence, enforce the powered-and-chipped gate, validate every candidate with FastMoss, import the validated package so latest.json updates, verify both builds, and report failures without using Feishu."
---

# Mexico Product Radar Daily Collection

Run the repository's existing collection and validation pipeline. Do not invent a parallel data format, API, database, or notification path.

## Locate the repository

1. Start from the Codex project directory.
2. Find the nearest repository containing `package.json`, `.codegraph/`, `scripts/validate-fastmoss.ts`, and `scripts/import-web-research.ts`. The portable package may live one directory above the actual repository.
3. If `.codegraph/` exists, use CodeGraph before reading or changing code.
4. Use the date in `Asia/Shanghai` as `YYYY-MM-DD`.

## Daily workflow

Before the first automated run on a computer, the user runs `npm.cmd run fastmoss:setup-auth` once and enters the FastMoss username and password in the local hidden-input prompt. Credentials stay in the agent-browser auth vault and are never written into this repository or portable backup.

1. Check whether today's dated input, FastMoss-enriched output, validated output, or `data/inbox/validated/latest.json` already exists. Resume from the last valid stage; never overwrite a same-date artifact unless the task explicitly authorizes replacement.
2. Collect public evidence with Codex web research and browser capabilities. Prioritize Mercado Libre México, Google Trends, TikTok Shop/FastMoss signals where authorized, YouTube search results, official brand pages, and supplier/manufacturer specifications.
3. Target three distinct candidates. Fewer are acceptable during research when evidence is insufficient, but an incomplete set must stop before homepage publication; never pad the list with weak or invented products.
4. Enforce the hard product gate: every candidate must clearly use electricity and clearly contain a chip, controller, sensor, MCU, communication module, or electronic control board. Reject hypothetical chip claims.
5. Preserve source URL, publisher, locale, capture time, access state, covered metric, and estimation status. A failed lookup is unknown, never zero.
6. Normalize and deduplicate into `data/inbox/YYYY-MM-DD.json` using the repository's existing `WebResearchPackage` structure and FastMoss title matching profile.
7. Run:

   ```powershell
   npm.cmd run data:validate-fastmoss -- data/inbox/YYYY-MM-DD.json
   ```

8. If every candidate receives valid FastMoss evidence, run:

   ```powershell
   npm.cmd run data:import-web -- data/inbox/fastmoss-validated/YYYY-MM-DD.json
   npm.cmd run data:verify
   npm.cmd test -- --run
   npm.cmd run pages:build
   ```

   The importer updates `data/inbox/validated/latest.json` only for fully FastMoss-validated data and never rolls the homepage back to an older date.

9. Select exactly one unique FastMoss-validated product for each homepage channel, in this order: `tiktok-mx`, `temu-mx`, `mercado-libre-mx`. FastMoss remains the validation source for all three. For Temu and Mercado Libre, it is an external market validation signal, not official platform sales.
10. Write `data/platform-decisions/latest.json` using the exact same-date validated slugs. Every decision must include non-empty Chinese `whyRecommended`, `riskZh`, and `nextAction`.
11. Refuse to publish when a channel is duplicated or missing, product slugs are duplicated, a slug is absent from the same-date FastMoss batch, risk or next action is empty, or a product without validation is labeled `建议打样`.
12. Confirm the generated GitHub Pages homepage contains the new date and all three platform decisions. Do not commit, push, deploy, write D1, or alter production data unless the user separately authorizes it. Do not add API, Feishu, or Damai steps.

## Access and failure rules

- Use only the user's authorized FastMoss session. Never store credentials, cookies, tokens, or passwords in the repository.
- If FastMoss login expires, let `data:validate-fastmoss` use the local `fastmoss` auth-vault profile automatically. If the profile is missing, ask the user to run `npm.cmd run fastmoss:setup-auth` locally. If a real CAPTCHA or second-factor prompt appears, stop and ask the user to complete it manually. Never bypass login, CAPTCHA, rate limits, paywalls, robots restrictions, or access controls.
- Preserve the previous good `latest.json` when collection, validation, import, tests, or builds fail.
- Classify failures as `auth`, `captcha`, `rate_limit`, `http`, `redirect`, `timeout`, `network`, `schema`, `stale`, or `ui_changed`.
- Feishu remains disabled. Do not send messages or restore Feishu credentials.

## Completion report

Report:

- collected, deduplicated, FastMoss-validated, accepted, and rejected counts;
- candidate verdicts and 7-day FastMoss sales;
- dated input, enriched output, validated output, and `latest.json` paths;
- failed or stale sources and unresolved risks;
- exact verification commands and results;
- whether the homepage is ready for a separate authorized publish step.

For the exact portable automation prompt, read [references/automation-prompt.md](references/automation-prompt.md).
