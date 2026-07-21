import Link from "next/link";
import type { FastMossHomepageBatch } from "../lib/fastmoss/static-data";
import type { RecommendationReport } from "../lib/recommendations/types";
import { buildTrendSummary } from "../lib/trends/summary";
import { MetricCard } from "./metric-card";

const verdictLabels = { recommend: "推荐测试", watch: "继续观察", reject: "暂不建议" } as const;
const platformLabels = { TK: "TikTok Shop", ML: "Mercado Libre", TM: "Temu", AMZ: "Amazon" } as const;

export function TrendDashboard({ reports, fastMossBatch }: { reports: RecommendationReport[]; fastMossBatch: FastMossHomepageBatch }) {
  const summary = buildTrendSummary(reports);
  const maxPlatformCount = Math.max(1, ...summary.platforms.map((item) => item.count));
  const maxSales = Math.max(1, ...fastMossBatch.candidates.map((candidate) => candidate.sales7dTotal));
  const dateRange = summary.earliestDate && summary.latestDate ? `${summary.earliestDate} 至 ${summary.latestDate}` : "暂无记录";

  return <main className="shell trend-dashboard">
    <div className="page-heading"><span className="eyebrow">仅汇总已验证信号</span><h1>趋势看板</h1><p>只汇总已保存的推荐记录和 FastMoss 真实验证，不估算未公开销量或 GMV。</p></div>
    <div className="metrics trend-metrics"><MetricCard label="已收录产品" value={String(summary.reportCount)} accent/><MetricCard label="推荐测试" value={String(summary.recommendCount)}/><MetricCard label="上涨信号" value={String(summary.risingCount)}/><MetricCard label="覆盖日期" value={`${summary.dateCount}天`}/></div>
    <section className={`trend-coverage ${summary.hasEnoughHistory ? "trend-coverage--ready" : "trend-coverage--limited"}`} role="status"><strong>{summary.hasEnoughHistory ? "已具备基础历史观察条件" : "当前历史数据仍不足"}</strong><p>{summary.hasEnoughHistory ? `目前覆盖 ${dateRange}，可以开始观察重复出现的品类和平台信号。` : `目前仅覆盖 ${summary.dateCount} 个记录日期（${dateRange}），暂不生成长期趋势曲线，避免制造虚假趋势。`}</p></section>

    <div className="trend-dashboard-grid">
      <section className="panel trend-sales-panel"><div className="trend-panel-heading"><div><span className="eyebrow">FastMoss 销量快照 · {fastMossBatch.date}</span><h2>近7日真实销量快照</h2></div><time dateTime={fastMossBatch.checkedAt}>验证日期 {fastMossBatch.date}</time></div><div className="trend-sales-list">{fastMossBatch.candidates.map((candidate) => <article key={candidate.slug} className="trend-sales-row"><div className="trend-sales-title"><span>TOP {candidate.rank}</span><strong>{candidate.productZh}</strong><b className={`status status--${candidate.verdict}`}>{verdictLabels[candidate.verdict]}</b></div><div className="trend-sales-bar" aria-label={`${candidate.productZh}近7日销量${candidate.sales7dTotal}`}><i style={{ width: `${Math.max(4, candidate.sales7dTotal / maxSales * 100)}%` }}/></div><div className="trend-sales-values"><span>近7日 <strong>{candidate.sales7dTotal}</strong></span><span>头部商品 <strong>{candidate.topSales7d}</strong></span><span>匹配 <strong>{candidate.matchedCount}条</strong></span></div><p>{candidate.reason}</p></article>)}</div></section>

      <section className="panel"><div className="trend-panel-heading"><div><span className="eyebrow">平台覆盖</span><h2>平台证据覆盖</h2></div></div><div className="platform-bars">{summary.platforms.map(({ platform, count }) => <div key={platform}><span>{platformLabels[platform as keyof typeof platformLabels] ?? platform}</span><div><i style={{ width: `${count ? Math.max(8, count / maxPlatformCount * 100) : 0}%` }}/></div><strong>{count}</strong></div>)}</div><p className="trend-helper">这里统计产品记录在哪些平台出现，不代表平台成交量。</p></section>
    </div>

    <div className="trend-dashboard-grid trend-dashboard-grid--lower">
      <section className="panel"><div className="trend-panel-heading"><div><span className="eyebrow">品类频次</span><h2>品类出现频次</h2></div></div><div className="category-frequency">{summary.categories.map(({ category, count }) => <div key={category}><span>{category}</span><strong>{count}次</strong></div>)}</div></section>
      <section className="panel"><div className="trend-panel-heading"><div><span className="eyebrow">近期推荐</span><h2>近期推荐记录</h2></div><Link href="/archive">查看全部 →</Link></div><div className="trend-timeline">{summary.recentReports.map((report) => <Link href={`/recommendations/${report.slug}`} key={report.slug}><time dateTime={report.date}>{report.date}</time><span><strong>{report.product.zh}</strong><small>{report.platforms.map((p) => platformLabels[p as keyof typeof platformLabels] ?? p).join(" / ")} · {report.trend.status === "rising" ? "上涨信号" : report.trend.status === "hot" ? "热度信号" : "稳定信号"}</small></span><b className={`status status--${report.verdict}`}>{verdictLabels[report.verdict]}</b></Link>)}</div></section>
    </div>
  </main>;
}
