# 墨西哥选品雷达（Mexico Product Radar）

每天为墨西哥三大电商平台（TikTok Shop / Mercado Libre / Temu）各推荐一款「带电或带芯片」的潜力新品，并给出「打样 / 观察 / 跳过」的决策建议。

---

## 核心价值

- **自动化采集**：每日抓取三平台公开 listing、价格、说明书、视频
- **市场验证**：通过 FastMoss 真实销量与 GMV 数据交叉验证需求
- **AI 决策支持**：自动生成推荐理由、风险清单、下一步行动
- **决策看板**：一屏看清今日三平台结论与完整证据链
- **历史归档**：可检索往期推荐与趋势变化

> 目标用户：面向墨西哥市场的电商运营、采购与决策团队。

---

## 数据源

| 平台 | 数据来源 | 说明 |
|---|---|---|
| TikTok Shop México | FastMoss API | 真实 7 日销量、GMV、头部商品 |
| Mercado Libre México | 公开搜索页 + 说明书 | 本地定价、评论、电压/认证信息 |
| Temu México | 公开搜索页 + 说明书 | 低价策略、规格、供应链线索 |
| 交叉验证 | FastMoss 外部市场信号 | 对 ML / Temu 提供外部需求验证信号 |

---

## 核心流程

```
每日公开采集
    ↓
候选产品筛选（带电 / 带芯片 / 墨西哥本地适配）
    ↓
FastMoss 市场验证（销量、GMV、相关性）
    ↓
AI 运营分析（推荐理由 / 风险 / 下一步）
    ↓
三平台决策看板 + 单品详情页
    ↓
静态站点导出（GitHub Pages / Cloudflare Pages）
```

---

## 页面说明

| 路由 | 用途 |
|---|---|
| `/` | 今日三平台新品决策看板 |
| `/recommendations/:slug` | 单个产品完整分析（市场验证、AI 建议、供应链、风险） |
| `/archive` | 历史推荐检索与筛选 |
| `/trends` | 品类与平台趋势看板 |

---

## 本地开发

```bash
# 安装依赖
pnpm install

# 启动开发服务器
pnpm dev

# 运行测试
pnpm test

# 类型检查
pnpm typecheck

# 构建静态站点
pnpm pages:build
```

---

## 常用脚本

| 脚本 | 说明 |
|---|---|
| `pnpm data:validate-fastmoss` | 用 FastMoss API 验证候选产品 |
| `pnpm data:import-web` | 导入验证后的数据到站点 |
| `pnpm data:verify-sources` | 校验产品来源与证据链 |
| `pnpm sync:fastmoss` | 同步 FastMoss 历史数据 |
| `pnpm pages:deploy` | 部署到静态托管 |

---

## 环境变量

复制 `.env.example` 为 `.env`，并填写：

```bash
# FastMoss API
FASTMOSS_API_KEY=your_fastmoss_api_key

# 可选：Cloudflare D1 / Workers
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_DATABASE_ID=
```

---

## 项目结构

```
app/                  # Next.js 应用与页面
  components/         # 可复用组件
  lib/                # 业务逻辑、类型、AI 生成
  recommendations/    # 单品详情页
data/                 # 每日采集与验证数据
scripts/              # 数据采集与同步脚本
tests/                # 测试套件
docs/                 # 设计文档与规划
```

---

## 许可证

内部项目，暂不开放外部使用。
