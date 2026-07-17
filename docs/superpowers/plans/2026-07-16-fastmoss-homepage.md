# FastMoss 真实验证首页接入实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在应用首页和 GitHub Pages 首页展示最新 FastMoss 精确匹配验证批次。

**Architecture:** 新建一个构建期静态摘要模块，把已验证 JSON 缩减为页面需要的字段。React 首页使用展示组件，静态站渲染器使用同一摘要类型和数据，避免在浏览器运行抓取或重复业务判断。

**Tech Stack:** TypeScript、React、Vitest、现有静态 HTML 渲染器和 CSS。

---

### Task 1: 用失败测试定义首页输出

**Files:**
- Modify: `tests/static-daily-brief-render.test.ts`
- Modify: `tests/build-github-pages.test.ts`

- [ ] 在静态首页渲染测试中传入 FastMoss 批次并断言区块标题、三款商品、328/106/1 销量、口径说明和排序。
- [ ] 在 GitHub Pages 构建测试中断言生成的 `index.html` 包含 FastMoss 区块和感应灯。
- [ ] 运行 `npm.cmd exec vitest run tests/static-daily-brief-render.test.ts tests/build-github-pages.test.ts`，确认因缺少接入而失败。

### Task 2: 建立共享展示摘要

**Files:**
- Create: `app/lib/fastmoss/static-data.ts`

- [ ] 导入 `data/inbox/validated/2026-07-16.json`。
- [ ] 提取日期、商品名称、销量、匹配数、原因、风险、标题规则和头部商品链接。
- [ ] 按结论优先级和近 7 日销量排序并生成 1–3 名。

### Task 3: 接入 React 与静态首页

**Files:**
- Create: `app/components/fastmoss-validation-section.tsx`
- Modify: `app/page.tsx`
- Modify: `app/lib/static-site/render.ts`
- Modify: `scripts/build-github-pages.ts`
- Modify: `app/globals.css`

- [ ] React 组件渲染批次说明、三个候选卡片、匹配规则、风险和外部链接。
- [ ] 在 `DailyBrief` 后插入 React 区块。
- [ ] 为静态渲染器增加等价区块，并由 GitHub Pages 构建传入同一批次。
- [ ] 添加现有设计系统风格的三列/单列响应式 CSS。
- [ ] 重跑聚焦测试并确认通过。

### Task 4: 浏览器和工程验证

**Files:**
- Review: all files above

- [ ] 运行完整测试、类型检查、lint、生产构建和 `npm.cmd run pages:build`。
- [ ] 本地运行项目，浏览器检查桌面端和 390px 手机端，确认无横向溢出、标题层级正确、链接可见且控制台无错误。
- [ ] 检查差异和敏感信息，不提交或改动用户的其他文件。
