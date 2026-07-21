import Link from "next/link";
import { HistoryCard } from "./components/history-card";
import { HeroSection } from "./components/hero-section";
import { PlatformDecisionDashboard } from "./components/platform-decision-dashboard";
import { SiteHeader } from "./components/site-header";
import { STATIC_PLATFORM_DECISION_BATCH } from "./lib/platform-decisions/static-data";
import { getAllReports } from "./lib/recommendations/server";

export default async function Home() {
  const reports = await getAllReports(); const [, ...history] = reports;
  return <><SiteHeader /><main className="shell"><HeroSection /><PlatformDecisionDashboard batch={STATIC_PLATFORM_DECISION_BATCH} /><section className="section-heading"><div><span className="eyebrow">ARCHIVE</span><h2>历史推荐</h2></div><Link href="/archive">查看全部记录 →</Link></section><div className="history-grid">{(history.length ? history : reports).slice(0, 3).map((report) => <HistoryCard key={report.slug} report={report} />)}</div></main><footer>每日公开资讯 · 数据不可核验时明确标注 · 不构成投资或采购承诺</footer></>;
}
