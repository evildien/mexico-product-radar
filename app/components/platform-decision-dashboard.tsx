import {
  PLATFORM_DECISION_LABELS,
  type PlatformDecisionBatch,
} from "../lib/platform-decisions/types";

const STATUS_LABELS = {
  recommend: "建议打样",
  watch: "继续观察",
  reject: "暂不推进",
  pending: "等待数据验证",
} as const;

export function PlatformDecisionDashboard({
  batch,
  today = new Date().toISOString().slice(0, 10),
}: {
  batch: PlatformDecisionBatch;
  today?: string;
}) {
  const isCurrent = batch.date === today;
  const isFullyValidated = batch.decisions.length === 3 && batch.decisions.every((decision) => decision.validation !== null && decision.status !== "pending");

  return <section aria-labelledby="platform-decision-title">
    <header>
      <h1 id="platform-decision-title">
        {isCurrent ? "今日三平台新品建议" : "最近一期三平台新品建议"}
      </h1>
      {!isCurrent && <p>最近一次有效数据：{batch.date}</p>}
      <p>{isFullyValidated
        ? "三个产品均已由 FastMoss 完成外部市场验证。"
        : "本期候选正在按 FastMoss 外部市场信号逐一验证，缺失数据的产品不会给出打样结论。"}</p>
      <p>对 Temu 和 Mercado Libre 来说，FastMoss 提供的是外部市场验证信号，不是该平台官方销量。</p>
    </header>

    <div className="platform-brief-grid">
      {batch.decisions.map((decision) => {
        const validation = decision.validation;
        const isExternalSignal = decision.channel === "temu-mx" || decision.channel === "mercado-libre-mx";

        return <article className="platform-decision-card" key={decision.channel}>
          <header className="platform-decision-card__heading">
            <span>{PLATFORM_DECISION_LABELS[decision.channel]}</span>
            <b className={`status status--${decision.status}`}>{STATUS_LABELS[decision.status]}</b>
          </header>
          <h3>{decision.productZh}</h3>
          <section>
            <h4>为什么建议</h4>
            <p>{decision.whyRecommended}</p>
          </section>
          <section>
            <h4>主要风险</h4>
            <p>{decision.riskZh}</p>
          </section>
          <section className="next-action">
            <h4>下一步</h4>
            <p>{decision.nextAction}</p>
          </section>

          <details>
            <summary>查看详细依据</summary>
            <p><strong>西语产品名：</strong>{decision.productEs}</p>
            {!validation ? (
              <p>FastMoss 尚未完成验证，不能据此判断市场销量。</p>
            ) : validation.matchedCount === 0 ? (
              <p>近 7 日相关销量：数据不足</p>
            ) : (
              <dl>
                <div><dt>近 7 日相关销量</dt><dd>{validation.sales7dTotal}</dd></div>
                <div><dt>头部商品销量</dt><dd>{validation.topSales7d}</dd></div>
                <div><dt>准确匹配商品数</dt><dd>{validation.matchedCount}</dd></div>
              </dl>
            )}
            {isExternalSignal && <p>FastMoss 当前提供的是外部市场验证信号，不是该平台官方销量。</p>}
            {validation?.topProductUrl && <p><a href={validation.topProductUrl} target="_blank" rel="noreferrer">打开 FastMoss 头部商品</a></p>}
            {validation && decision.status !== "pending" && <p><a href={`/recommendations/${decision.slug}`}>查看完整产品分析</a></p>}
          </details>
        </article>;
      })}
    </div>
  </section>;
}
