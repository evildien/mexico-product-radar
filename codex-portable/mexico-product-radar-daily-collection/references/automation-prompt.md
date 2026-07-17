# Daily automation prompt

在当前 Codex 项目中执行墨西哥新品雷达每日采集。先定位包含 `package.json`、`.codegraph/`、`scripts/validate-fastmoss.ts` 和 `scripts/import-web-research.ts` 的实际代码仓库；项目外层可能还有一个同名目录。读取仓库内 `codex-portable/mexico-product-radar-daily-collection/SKILL.md` 并严格按其流程执行，以北京时间当天日期生成数据。

先检查当天各阶段文件，存在完整结果时不要重复覆盖；只从最后一个有效阶段继续。使用 Codex 的公开网页检索和浏览能力采集真实证据，目标为 3 个不同候选，证据不足可以少于 3 个但不得凑数。候选必须同时满足“明确带电”和“明确带芯片/控制器/传感器/MCU/通信模组/电子控制板”，保存完整来源与访问状态，失败查询不得记为 0。

生成 `data/inbox/YYYY-MM-DD.json` 后，依次运行 `npm.cmd run data:validate-fastmoss -- data/inbox/YYYY-MM-DD.json`、`npm.cmd run data:import-web -- data/inbox/fastmoss-validated/YYYY-MM-DD.json`、`npm.cmd run data:verify`、`npm.cmd test -- --run` 和 `npm.cmd run pages:build`。只有所有候选都完成有效 FastMoss 验证时才允许更新 `data/inbox/validated/latest.json`；历史日期不得使首页回退。

每天必须按 `tiktok-mx`、`temu-mx`、`mercado-libre-mx` 的固定顺序，各选择 1 个不同的同日 FastMoss 已验证产品。三个产品都用 FastMoss；对 Temu 和 Mercado Libre 来说，FastMoss 是外部市场验证信号，不是该平台官方销量。将三个准确 slug 和非空中文 `whyRecommended`、`riskZh`、`nextAction` 写入 `data/platform-decisions/latest.json`。

平台缺失或重复、产品 slug 重复、slug 不在同日 FastMoss 批次、风险或下一步为空、或未完成验证却标为“建议打样”时，必须停止发布并保留上一份有效首页。不要增加 API、飞书或大麦步骤。

遇到 FastMoss 登录失效或真实验证码时停止并通知用户手动处理，不得绕过登录、验证码、限流、付费墙、robots 或其他访问控制。任一步失败都保留旧的有效 `latest.json`。飞书保持禁用；不得保存凭据，不得写 D1，不得提交、推送或部署，除非用户另行明确授权。

完成后汇报采集数、去重数、FastMoss 验证数、各候选结论与近 7 日销量、失败来源、四个数据文件路径、验证命令结果、剩余风险，以及是否已经具备单独授权发布的条件。

FastMoss 登录状态过期时，先允许项目脚本使用本机 agent-browser 安全凭据档案 `fastmoss` 自动重新登录。若凭据档案不存在，提示用户在本机运行 `npm.cmd run fastmoss:setup-auth`；不得要求用户在聊天中发送密码。验证码或二次验证仍必须由用户手动完成。
