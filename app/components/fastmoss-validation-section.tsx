import type { FastMossHomepageBatch } from "../lib/fastmoss/static-data";

const verdictLabels = { recommend: "推荐测试", watch: "继续观察", reject: "暂不建议" } as const;

export function FastMossValidationSection({ batch }: { batch: FastMossHomepageBatch }) {
  const [top, ...alternatives] = batch.candidates;
  if (!top) return <section className="fastmoss-validation fastmoss-decision"><h1>今天暂无通过验证的候选</h1><p>等待下一轮 FastMoss 数据验证。</p></section>;

  return <section className="fastmoss-validation fastmoss-decision" aria-labelledby="fastmoss-validation-title">
    <header className="fastmoss-decision__header">
      <div><span className="eyebrow">LATEST VERIFIED DECISION</span><p className="decision-freshness">数据日期 <time dateTime={batch.checkedAt}>{batch.date}</time> · 已完成 FastMoss 验证</p><h1 id="fastmoss-validation-title">今天优先测试：{top.productZh}</h1><p className="decision-subtitle">{top.productEs}</p></div>
      <b className={`verdict verdict--${top.verdict}`}>{verdictLabels[top.verdict]}</b>
    </header>
    <div className="decision-hero-grid">
      <article className="decision-primary">
        <div className="decision-metrics"><div><span>近7日销量</span><strong>{top.sales7dTotal}</strong></div><div><span>头部商品销量</span><strong>{top.topSales7d}</strong></div><div><span>准确匹配</span><strong>{top.matchedCount}条</strong></div></div>
        <div className="decision-proof"><span>为什么排第一</span><p>{top.reason}</p></div>
        <div className="decision-next"><strong>下一步</strong><p>先复核头部商品的价格、评论和产品形态，再安排样品测试。</p></div>
        {top.topProductUrl && <a className="decision-link" href={top.topProductUrl} target="_blank" rel="noreferrer">打开 FastMoss 头部商品 →</a>}
      </article>
      <aside className="decision-risk"><span>测试前先看风险</span><strong>{top.risk}</strong><p>这个风险未验证前，不建议直接放大采购。</p></aside>
    </div>
    <p className="fastmoss-note">仅统计FastMoss搜索前10条中符合标题规则的商品；相似但不同的商品已排除。</p>
    {alternatives.length > 0 && <section className="candidate-comparison" aria-labelledby="candidate-comparison-title"><div className="section-heading"><div><span className="eyebrow">SHORTLIST</span><h2 id="candidate-comparison-title">候选对比</h2></div></div><div className="candidate-comparison__grid">{alternatives.map((candidate) => <article className="fastmoss-compare-card" key={candidate.slug}>
      <div className="fastmoss-card__heading"><span>TOP {candidate.rank}</span><b className={`fastmoss-verdict fastmoss-verdict--${candidate.verdict}`}>{verdictLabels[candidate.verdict]}</b></div>
      <h3>{candidate.productZh}</h3><p>{candidate.productEs}</p>
      <div className="compare-metrics"><span>近7日销量 <strong>{candidate.sales7dTotal}</strong></span><span>匹配 <strong>{candidate.matchedCount}条</strong></span></div>
      <p className="fastmoss-reason">{candidate.reason}</p><p className="fastmoss-risk"><strong>风险：</strong>{candidate.risk}</p>
      {candidate.topProductUrl && <a href={candidate.topProductUrl} target="_blank" rel="noreferrer">查看验证商品 →</a>}
    </article>)}</div></section>}
  </section>;
}
