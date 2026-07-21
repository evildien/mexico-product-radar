# 墨西哥渠道新品推荐项目交接

更新日期：2026-07-21

## 1. 项目是什么

这是一个面向墨西哥电商运营团队的新品选品辅助系统。系统每天为三个独立平台各提供一个“带电或带芯片”的候选产品，并保存公开证据、FastMoss 验证结果、参考视频、风险和测试建议，帮助运营人员决定是否小批量测试。

三个平台是：

- TikTok Shop Mexico
- Temu Mexico
- Mercado Libre Mexico

三个平台相互独立，不做跨平台产品排名。目前三个平台都暂时使用 FastMoss 数据验证；后续 Mercado Libre 的数据源计划替换为“大麦”。

系统是决策辅助工具，不是自动采购系统。FastMoss 提供硬数据，大模型只提供运营建议，最终决定由用户完成。

## 2. 当前已经完成

- 首页：按平台展示当天三个独立产品及验证状态。
- 产品详情：展示产品信息、证据来源、风险、下一步和 FastMoss 验证结果。
- 历史记录：可查看以前保存的推荐。
- 趋势页面：汇总已有记录和 FastMoss 的真实销量快照。
- 数据导入：可把 Codex 公网研究整理成 JSON，并经过格式和证据校验。
- FastMoss 商品验证：优先调用 OpenAPI 商品搜索接口，必要时保留浏览器降级路径。
- FastMoss 参考视频：调用商品关联视频接口，按带货销量优先、播放量辅助选择一条视频并显示。
- FastMoss 登录与密钥：浏览器登录凭据和 API 密钥保存在当前 Windows 用户环境，不写入仓库。
- 静态站构建、GitHub Pages 工作流和本地动态站均有现成代码。
- 自动化测试：当前 35 个测试文件、220 个测试全部通过。

当前最新正式页面数据为 `2026-07-20`，三个产品分别是：

- TikTok Shop Mexico：USB-C 充电 PIR 感应灯，FastMoss 结论为推荐测试。
- Temu Mexico：Alexa/Google Home 兼容 Wi-Fi 智能插座套装，FastMoss 结论为继续观察。
- Mercado Libre Mexico：Wi-Fi 云台安防摄像头，FastMoss 结论为推荐测试。

三条记录目前均有一条参考视频，但没有产品主图。

## 3. 已确认但尚未完成

### 3.1 FastMoss 产品主图

需求与实施计划已经确认并提交，但代码尚未实施。计划复用 FastMoss 商品搜索接口已经返回的 `coverUrl`，每个详情页增加一张匹配商品主图，同时保留现有视频。

设计：`docs/superpowers/specs/2026-07-21-fastmoss-product-image-design.md`

计划：`docs/superpowers/plans/2026-07-21-fastmoss-product-image.md`

### 3.2 大模型专业运营建议

需求已经确认，但尚无设计文档和代码。

已确认规则：

- OpenAI 兼容地址：`https://apibest.ai/v1/chat/completions`
- 模型：`gpt-5.6-sol`
- 三个平台分别分析，不能互相排名。
- 每个平台分别输出推荐结论、数据依据、平台适配、主要风险、运营建议和首轮测试方案。
- 每天数据和 FastMoss 验证完成后调用一次并保存；打开或刷新页面不能重复调用。
- 数据不足时必须明确写“数据不足”，禁止模型编造数字或事实。
- 模型建议不能覆盖 FastMoss 原始数据，也不能自动决定采购。
- API 密钥只能保存在服务器环境变量，不得进入浏览器代码、JSON、日志或 Git。

第三方 API 尚未完成真实连通性测试，也没有拿到可核对的正式接口文档。实施时应先做最小请求验证，再锁定请求和响应契约。

### 3.3 每日无人值守运行

当前已有采集、FastMoss 验证和导入脚本，但整个流程还没有形成经过服务器验证的单一每日任务。验证码、账号二次验证、第三方接口故障和数据不足仍需要明确的停止与告警策略。

### 3.4 发布

项目仍处于本地测试阶段。GitHub Pages 工作流只监听 `master`，当前工作分支是 `agent/three-platform-decision-dashboard`，尚未确认合并和服务器生产配置。

## 4. 核心数据流与代码位置

```text
Codex/公开网页研究
  -> data/inbox/YYYY-MM-DD.json
  -> scripts/validate-fastmoss.ts
  -> FastMoss /product/v1/search
  -> FastMoss /product/v1/videoList
  -> data/inbox/fastmoss-validated/YYYY-MM-DD.json
  -> scripts/import-web-research.ts
  -> data/inbox/validated/YYYY-MM-DD.json + latest.json
  -> app/lib/fastmoss/* 与 app/lib/recommendations/*
  -> 首页 / 详情 / 历史 / 趋势
```

关键文件：

- `scripts/fastmoss-api.ts`：FastMoss OpenAPI 客户端、字段校验和安全 URL 边界。
- `scripts/validate-fastmoss.ts`：候选匹配、销量门槛、视频合并和验证包生成。
- `scripts/fastmoss-video-browser.ts`：关联视频获取及浏览器降级处理。
- `app/lib/recommendations/types.ts`：推荐报告和媒体的数据契约。
- `app/lib/platform-decisions/types.ts`：三个独立平台的决策数据契约。
- `app/components/platform-decision-dashboard.tsx`：首页三平台决策界面。
- `app/components/media-list.tsx`：详情页图片和视频展示。
- `app/recommendations/[slug]/page.tsx`：产品详情页。
- `data/inbox/validated/latest.json`：当前页面使用的最新验证数据之一。

CodeGraph 当前索引正常：106 个文件、776 个节点、2163 条边，索引为最新状态。产品主图改动的主要影响范围是 `FastMossApiProduct -> FastMossProductMatch -> report.media -> MediaList/静态页面渲染`；大模型建议的合理边界应是新建服务端分析脚本和数据结构，再由页面只读展示，不能从浏览器直接调用第三方 API。

## 5. 本地启动和常用命令

Windows PowerShell 禁止执行 `npm.ps1`，因此统一使用 `npm.cmd` 和 `npx.cmd`：

```powershell
cd E:\AI项目\墨西哥渠道新品推荐\墨西哥渠道新品推荐
npm.cmd install
npm.cmd run dev
```

默认文档写的是 `http://localhost:3000/`；本次调试实际使用过 `http://127.0.0.1:3100/`，以启动日志显示的端口为准。

验证：

```powershell
npm.cmd test
npx.cmd tsc --noEmit
npm.cmd run lint
```

处理每日数据：

```powershell
npm.cmd run data:validate-fastmoss -- data/inbox/YYYY-MM-DD.json --replace
npm.cmd run data:import-web -- data/inbox/fastmoss-validated/YYYY-MM-DD.json --replace
```

FastMoss 密钥需要重新配置时：

```powershell
npm.cmd run fastmoss:setup-api
```

运行后重启终端。不要把密钥发到聊天或写入项目文件。

## 6. Git 和未提交数据

- 当前分支：`agent/three-platform-decision-dashboard`
- 当前 HEAD：`ef22db1 docs: plan FastMoss product image implementation`
- 目标 GitHub 远程：`github -> https://github.com/evildien/mexico-product-radar.git`
- 旧远程 `grappen` 仍保留，操作时不要推错。

当前存在以下未跟踪数据，属于用户工作成果，禁止擅自删除、覆盖或整体提交：

- `data/inbox/2026-07-18.json`
- `data/inbox/2026-07-19.json`
- `data/inbox/2026-07-20.json`
- `data/inbox/2026-07-21.json`
- `data/inbox/fastmoss-validated/2026-07-18.json`
- `data/inbox/fastmoss-validated/2026-07-19.json`
- `data/inbox/fastmoss-validated/2026-07-20.json`

提交前必须逐个核对数据来源、日期和是否允许发布。

## 7. 配置与安全

- `FASTMOSS_API_KEY`：当前 Windows 用户环境变量，仓库中没有明文。
- FastMoss 浏览器会话：保存在用户目录 `.agent-browser`，不在项目中。
- 飞书推送：用户已决定暂缓，不属于当前开发范围。相关旧脚本仍存在，但不要配置或启用。
- 大模型 API：尚未配置密钥。新增时必须使用服务端环境变量和交互式安全配置脚本。
- 过去曾在聊天中出现过飞书 webhook 和签名密钥；如果仍有效，应视为已暴露并在飞书后台撤销或轮换，不能继续用于生产。

## 8. 当前验证结果

2026-07-21 本机验证：

- `npm.cmd test`：通过，35 个测试文件、220 个测试通过，生产构建成功。
- `npx.cmd tsc --noEmit`：通过。
- `npm.cmd run lint`：0 个错误、2 个现有 `<img>` 性能警告。
- 最新验证数据：三个产品均有 1 个视频、0 张 FastMoss 产品主图。

本次交接未重新调用 FastMoss 真实接口，未消耗 API 额度，也未验证服务器定时任务。

## 9. 建议接手顺序

1. 先按已批准计划补 FastMoss 产品主图，重新生成 2026-07-20 三条数据，并检查桌面端和 390px 手机端。
2. 再为大模型专业建议补正式设计和接口契约，安全配置 API 密钥，先做一次最小连通测试。
3. 实现“三个平台分别分析、每天一次、结果落盘、页面只读展示”，补模型输出校验、失败降级和测试。
4. 把采集、FastMoss 验证、AI 分析、导入和构建串成服务器每日任务，并验证失败告警。
5. 完成服务器部署、权限、日志、备份和回滚演练后，才可判断达到生产可用。

## 10. 完成标准

项目达到可上线标准至少需要：

- 每天稳定产生三个独立平台产品，数据日期、来源和验证状态清楚。
- 每个产品详情有主图、参考视频、FastMoss 真实验证和对应平台的专业 AI 建议。
- AI 建议基于输入证据，结构固定；数据不足不编造，失败不阻断原始报告展示。
- 每日任务在服务器连续运行并留有日志，第三方失败能告警且不会写入半成品。
- 桌面端和手机端可正常使用，无严重可读性、性能或横向溢出问题。
- 测试、类型检查、lint 和生产构建通过；密钥不进入代码、数据、日志和 Git。
- 用户完成最终运营验收，并确认三个平台的建议确实独立、直白、可执行。

