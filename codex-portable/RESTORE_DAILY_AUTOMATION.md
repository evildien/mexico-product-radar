# 每日自动任务便携备份

这个目录可以随项目一起复制或压缩。它不包含 FastMoss 账号、密码、Cookie、验证码、飞书密钥或其他凭据。

## 当前任务

- 名称：墨西哥新品雷达每日采集
- 时间：每天北京时间 09:00
- 环境：Codex 本地项目任务
- 任务提示词：`mexico-product-radar-daily-collection/references/automation-prompt.md`
- 执行规范：`mexico-product-radar-daily-collection/SKILL.md`

## 换电脑或重新安装后的恢复方法

1. 把整个项目复制到新电脑并在 Codex 中添加为本地项目。
2. 安装项目依赖，并在 FastMoss 中人工登录一次；登录状态和凭据不会随备份迁移。
3. 在 Codex 中发送：

   > 请读取项目内 `codex-portable/mexico-product-radar-daily-collection/references/automation-prompt.md`，为当前项目创建每天北京时间 09:00 运行的本地自动任务，名称为“墨西哥新品雷达每日采集”。

4. 如需让这个 Skill 在其他项目中也能被 `$mexico-product-radar-daily-collection` 直接调用，把 `mexico-product-radar-daily-collection` 整个文件夹复制到新电脑的 Codex Skills 目录。
5. 创建后先手动运行一次，确认 FastMoss 登录、浏览器和项目依赖可用。

自动任务只负责采集、验证、更新本地首页数据和构建静态站。提交、推送和正式发布仍需要单独授权。

## FastMoss 自动登录恢复

换电脑或重新安装后，在实际代码仓库中运行一次：

```powershell
npm.cmd run fastmoss:setup-auth
```

在弹出的本机提示中输入账号和密码。密码输入不会显示，凭据保存在 agent-browser 的本机安全凭据库，不会写进项目、Git 或便携备份。以后登录状态过期时每日任务会自动填写；验证码和二次验证仍需人工完成。
