# FastMoss 首页自动更新实施计划

## 任务 1：用测试锁定最新数据发布行为

**范围：** `tests/import-web-research.test.ts`

**验收：**
- 成功导入同时生成日期文件和 `latest.json`。
- 未完成 FastMoss 验证的包只归档，不发布到首页。
- 重复导入失败后，`latest.json` 内容不变。
- 较早日期可以归档，但不能让首页从较新日期回退。

**验证：** `npm test -- --run tests/import-web-research.test.ts`

## 任务 2：最小实现固定最新数据入口

**范围：** `scripts/import-web-research.ts`、`app/lib/fastmoss/static-data.ts`、`data/inbox/validated/latest.json`

**验收：**
- 复用导入脚本已生成的同一份序列化数据。
- 首页静态数据不再写死日期。
- 不新增依赖、API、数据库或页面逻辑。

**验证：** 任务 1 测试由红转绿，现有首页静态测试通过。

## 任务 3：完整验收

**验证：**
- `npm test -- --run`
- `npx tsc --noEmit`
- `npm run lint`
- `npm run pages:build`
- `npm run build`
- 浏览器桌面端与 390px 手机端确认 FastMoss 区块仍显示最新日期且无错误。

## 风险控制

- 工作区已有大量未提交改动，只编辑本任务文件，不提交、不推送。
- `latest.json` 是构建期快照；每日采集仍需执行到 `data:import-web` 才会更新首页。
