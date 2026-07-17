# FastMoss 首页自动更新设计

## 目标

每日候选数据完成 FastMoss 验证并通过 `data:import-web` 校验后，自动成为 React 首页和 GitHub Pages 首页展示的数据，不再手工修改日期导入路径。

## 方案

复用现有导入流程作为唯一发布闸门：

1. `importWebResearch` 先完成现有结构、来源、带电带芯片和 FastMoss 商品校验。
2. 基础校验通过且日期文件允许写入后，写入：
   - `data/inbox/validated/YYYY-MM-DD.json`：保留按日审核记录。
   - 只有每个候选都已完成 FastMoss 验证，且导入日期不早于当前最新日期时，才更新 `data/inbox/validated/latest.json`；未验证包和历史记录都不会影响首页。
3. `app/lib/fastmoss/static-data.ts` 固定导入 `latest.json`，继续生成现有 `STATIC_FASTMOSS_BATCH`。
4. React 首页和 GitHub Pages 渲染层不变。

## 失败策略

- 无效数据在任何文件更新前被拒绝。
- 尚未完成 FastMoss 验证的数据只进入按日审核区，不发布为首页数据。
- 同日文件已存在且未指定 `--replace` 时，导入失败，`latest.json` 保持原值。
- 导入较早日期时只增加按日记录，不覆盖较新的 `latest.json`。
- 日期文件写入成功但 `latest.json` 写入失败时，命令返回失败；不会把失败伪装成成功。
- FastMoss 登录、验证码和采集失败仍遵循每日采集技能的停止与保留旧数据策略。

## 未采用的方案

- 运行时扫描目录：Cloudflare Worker 没有可靠本地文件系统，且 GitHub Pages 构建与应用运行时不同。
- `import.meta.glob`：Vite 构建可用，但直接由 `tsx` 执行的 GitHub Pages 脚本不兼容。
- 新建 API、数据库或定时服务：当前只需要可靠选择最新的已验证数据，属于过度实现。

## 验收标准

- 成功导入后，日期文件与 `latest.json` 内容一致。
- 未完成 FastMoss 验证的导入不会创建或覆盖 `latest.json`。
- 被拒绝的重复导入不改变 `latest.json`。
- 首页构建显示 `latest.json` 中的日期和候选数据。
- 全量测试、类型检查、lint、应用构建和 GitHub Pages 构建通过。
- 飞书功能保持禁用且不新增凭据。
