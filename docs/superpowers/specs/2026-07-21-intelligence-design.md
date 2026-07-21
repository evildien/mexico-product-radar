# 大模型平台专项建议设计

## 目标

为每个推荐产品附加一段大模型生成的平台专项建议文本，存入 `RecommendationReport.intelligence` 字段。三个平台（TikTok Shop Mexico、Mercado Libre Mexico、Temu Mexico）各自使用独立的 prompt，每次生成一条 150–250 字的中文专业建议。

## 数据流

```
推荐产品数据（已有）
  ├── TikTok prompt  →  apibest.ai  →  TikTok 专项建议
  ├── ML prompt      →  apibest.ai  →  ML 专项建议
  └── Temu prompt    →  apibest.ai  →  Temu 专项建议
                                          ↓
                              report.intelligence（新字段）
```

三条请求并发执行。任何一条失败不影响其他两条。

## API 参数

- 端点：`POST https://apibest.ai/v1/chat/completions`
- 模型：`gpt-5.6-sol`
- 认证：`Authorization: Bearer ${APIBEST_API_KEY}`
- 超时：30 秒/请求
- 重试：每条请求最多 1 次（首次失败后立即重试）
- 预算：每条 < 1 元，合计 < 2 元/天

## 数据类型

```typescript
// 新增字段到 RecommendationReport
export interface RecommendationReport {
  // ... 现有字段 ...
  intelligence?: string;  // 大模型平台专项建议文本
}

// 调用结果
export interface IntelligenceResult {
  platform: "tiktok-mx" | "mercado-libre-mx" | "temu-mx";
  text: string;
  tokensUsed: number;
}
```

## Prompt 模板

### TikTok Shop Mexico

```
你是 TikTok Shop 墨西哥市场的商品选品专家。根据以下产品信息，给出 150–250 字的平台专项分析建议：

- 产品名称：{product.zh}
- 售价：{product.priceMxn} MXN
- 品类：{product.categories}
- 评分：{rating}/5
- 近7天销量：{sales7d}，GMV：{gmv7dMxn} MXN
- 达人带货率：{creatorOrderRate}%
- 关联达人：{relatedCreators}

请围绕以下方面分析：
1. 该产品在 TikTok 上的短视频传播潜力
2. 目标用户画像和痛点匹配度
3. 采购成本与定价建议
4. 达人合作与投流策略
5. 近期的市场信号和增长机会

要求：
- 纯中文，不加 markdown 和编号
- 数据不足时必须写"该项数据暂未公开"
- 基于数据推断，不虚构
```

### Mercado Libre Mexico

```
你是 Mercado Libre 墨西哥市场的商品选品专家。根据以下产品信息，给出 150–250 字的平台专项分析建议：

- 产品名称：{product.zh}
- 售价：{product.priceMxn} MXN
- 品类：{product.categories}
- 评分：{rating}/5
- 近7天销量：{sales7d}，GMV：{gmv7dMxn} MXN
- 总销量：{totalSales}，总 GMV：{totalGmvMxn} MXN

请围绕以下方面分析：
1. 墨西哥本地消费者的实际需求与购买场景
2. 价格敏感度和价格带竞争力
3. 平台搜索热度和竞争格局
4. 物流适配与售后风险
5. 站内推广机会（优惠券、套装、本地化标题）

要求：
- 纯中文，不加 markdown 和编号
- 数据不足时必须写"该项数据暂未公开"
- 基于数据推断，不虚构
```

### Temu Mexico

```
你是 Temu 墨西哥市场的商品选品专家。根据以下产品信息，给出 150–250 字的平台专项分析建议：

- 产品名称：{product.zh}
- 售价：{product.priceMxn} MXN
- 品类：{product.categories}
- 评分：{rating}/5
- 近7天销量：{sales7d}，GMV：{gmv7dMxn} MXN
- 总销量：{totalSales}，总 GMV：{totalGmvMxn} MXN

请围绕以下方面分析：
1. 低价定位与 Temu 用户匹配度
2. 供应链优势与出厂价评估
3. 同类竞品在 Temu 上的价格和销量表现
4. 包邮策略下的利润空间
5. 标题优化和主图吸引力的提升方向

要求：
- 纯中文，不加 markdown 和编号
- 数据不足时必须写"该项数据暂未公开"
- 基于数据推断，不虚构
```

## 错误与边界

- 网络错误/超时：`intelligence` 字段留空，不阻断整体流程
- HTTP 4xx：不重试，记录日志
- HTTP 5xx / 超时：重试 1 次后仍失败则留空
- 返回内容为空或完全无关：视为失败，不留字段
- API 密钥未配置：跳过整个建议生成，日志记录
- 单条调用超过预算阈值（1 元）：记录告警，不停机

## 文件规划

- `app/lib/intelligence/prompts.ts` — 三条 prompt 模板函数
- `app/lib/intelligence/generate.ts` — `generateIntelligence(report): Promise<string | null>`
- `app/lib/intelligence/types.ts` — `IntelligenceResult` 类型
- `scripts/generate-intelligence.ts` — CLI：批量为已验证报告生成建议
- `tests/intelligence-generation.test.ts` — 测试（mock API）

## 验收标准

- 三条 prompt 各自针对平台特性输出中文分析建议
- 每条 150–250 字符，内容不空洞
- API 不可用时 `intelligence` 字段留空，不阻塞其他流程
- 类型检查通过，220 项现有测试不回归
- mock 测试覆盖成功/超时/4xx/5xx/空响应五种场景
