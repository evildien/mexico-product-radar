# Codex 公网研究包

把 Codex 从公开网页整理出的 JSON 放到此目录，例如 `data/inbox/2026-07-16.json`，然后执行：

先让 FastMoss 自动核验每个候选，再导入核验后的研究包：

```bash
npm run data:validate-fastmoss -- data/inbox/2026-07-16.json
npm run data:import-web -- data/inbox/fastmoss-validated/2026-07-16.json
```

FastMoss 登录状态保存在用户目录的 `.agent-browser/fastmoss-validation-state.json`，不会写入项目或 Git。登录失效或出现真实验证码时，脚本会停止，需人工重新登录；不得绕过验证码。

校验通过后，脚本会把结果写入 `data/inbox/validated/YYYY-MM-DD.json`，供人工审核；默认不会覆盖已有同日期文件，确认后可加 `--replace`。

输入必须包含 `candidates` 数组。每个候选需要 `slug`、`report` 和 `collectedBy: "codex-web"`。报告中的每条来源和趋势证据都必须保留 `url`、`capturedAt`、`accessState`、`isEstimated`。

公网采集结果只代表公开网页证据，不等于平台销量事实；不能绕过登录、验证码、付费墙或访问限制。合格文件仍需人工审核后，才进入正式推荐数据。
