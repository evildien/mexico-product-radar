# 带电带芯片候选门禁实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 阻止不带电或没有明确芯片依据的公网候选进入 FastMoss，并重新生成三款合格候选。

**Architecture:** 只在 `validateWebResearchPackage` 公网候选入口增加范围校验，复用现有 `report.electronics` 字段。FastMoss 和待审核导入都经过该入口，因此一处校验覆盖两条路径；核心 `validateReport` 与历史日报保持不变。

**Tech Stack:** TypeScript、Vitest、现有 FastMoss 浏览器自动化、JSON 研究包。

---

### Task 1: 为选品范围写回归测试

**Files:**
- Modify: `tests/import-web-research.test.ts`

- [ ] 增加测试：手动宠物除毛滚筒的 `battery: "无电池"`、`charging: "无需充电"`、`chip: "无芯片或电子控制"` 必须被拒绝。
- [ ] 增加测试：只有“可能需要 E-Marker”的普通 USB-C 线必须因芯片依据不明确被拒绝。
- [ ] 运行 `npm.cmd exec vitest run tests/import-web-research.test.ts`，确认新增测试因缺少门禁而失败。

### Task 2: 加入最小范围门禁

**Files:**
- Modify: `scripts/import-web-research.ts`
- Test: `tests/import-web-research.test.ts`

- [ ] 在公网研究包校验器中确认供电说明包含明确的电池、USB 供电或市电依据。
- [ ] 确认芯片说明不是“无芯片”，且包含芯片、MCU、控制器、模组或传感器等明确电子控制依据。
- [ ] 拒绝“可能、如果、若有”等仅假设芯片存在的描述，但允许“芯片型号待确认”。
- [ ] 运行聚焦测试，确认全部通过。

### Task 3: 替换不合格候选并运行 FastMoss

**Files:**
- Modify: `data/inbox/2026-07-16.json`
- Generate: `data/inbox/fastmoss-validated/2026-07-16.json`
- Generate: `data/inbox/validated/2026-07-16.json`

- [ ] 保留 Wi-Fi 智能插座。
- [ ] 用有明确供电和控制芯片依据的两款器具替换手动滚筒和普通线材。
- [ ] 为每个候选声明 FastMoss 查询词、标题必含词组和排除词；只统计规则匹配的商品行。
- [ ] 用回归测试复现“自动皂液器混入手动洗锅刷”和“USB感应灯混入太阳能户外灯”，先确认测试失败，再实现最小标题过滤。
- [ ] 运行 `npm.cmd run data:validate-fastmoss -- data/inbox/2026-07-16.json`。
- [ ] 运行 `npm.cmd run data:import-web -- data/inbox/fastmoss-validated/2026-07-16.json --replace`。

### Task 4: 完成质量验证

**Files:**
- Review only: all changed files

- [ ] 运行 `npm.cmd test -- --run`。
- [ ] 运行 `npx.cmd tsc --noEmit`。
- [ ] 运行 `npm.cmd run lint`。
- [ ] 运行 `npm.cmd run build`。
- [ ] 检查 Git 差异和敏感信息，保留用户已有未提交修改，不创建提交。
