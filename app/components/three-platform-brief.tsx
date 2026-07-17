import Link from "next/link";
import type { DailyPlatformBrief } from "../lib/daily-briefs/types";
import { DailyRanking } from "./daily-ranking";
import { PlatformRecommendationCard } from "./platform-recommendation-card";

export function ThreePlatformBrief({ brief, compact = false }: { brief: DailyPlatformBrief; compact?: boolean }) {
  const cards = <div className="platform-brief-grid">{brief.recommendations.map((recommendation) => <PlatformRecommendationCard key={recommendation.channel} recommendation={recommendation} />)}</div>;
  return <section className="three-platform-brief"><div className="section-heading"><div><span className="eyebrow">THREE-CHANNEL BRIEF</span><h2>三平台机会对比</h2></div>{compact && <Link href={`/briefs/${brief.slug}`}>查看完整三平台日报 →</Link>}</div>{compact ? <><DailyRanking brief={brief} /><details className="platform-analysis-details"><summary>展开三平台详细打法</summary>{cards}</details></> : <>{cards}<DailyRanking brief={brief} /></>}</section>;
}
