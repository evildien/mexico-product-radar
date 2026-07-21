import type { MediaLink, RecommendationReport, SourceLink, Verdict } from "../recommendations/types";
import { tiktokEmbedUrl } from "../recommendations/tiktok";
import { assessEvidenceQuality } from "../recommendations/evidence-quality";
import type { DailyPlatformBrief, PlatformRecommendation } from "../daily-briefs/types";
import { calculateMonthlyRevenueUsd, formatUsdRange } from "../recommendations/monthly-revenue";
import type { FastMossHomepageBatch } from "../fastmoss/static-data";
import { buildTrendSummary } from "../trends/summary";
import { PLATFORM_DECISION_LABELS, type PlatformDecisionBatch } from "../platform-decisions/types";

export interface StaticRenderOptions { basePath: string }

const verdictLabels: Record<Verdict, string> = {
  recommend: "推荐测试",
  watch: "继续观察",
  reject: "暂不建议",
};

export function normalizeBasePath(value: string): string {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "";
}

export function siteHref(basePath: string, path: string): string {
  const base = normalizeBasePath(basePath);
  return `${base}/${path.replace(/^\/+/, "")}`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function price(report: RecommendationReport): string {
  return report.metrics.price === null ? "价格未公开" : `${escapeHtml(report.metrics.currency)} ${report.metrics.price}`;
}

function range(prefix: string, min: number | null, max: number | null): string {
  return min === null || max === null ? "未公开" : `${prefix} ${min}–${max}`;
}

function header(basePath: string): string {
  return `<header class="site-header"><a class="brand" href="${siteHref(basePath, "/")}"><span class="brand-mark">MX</span><span><strong>墨西哥选品雷达</strong><small>PRODUCT INTELLIGENCE</small></span></a><nav><a href="${siteHref(basePath, "/")}">今日推荐</a><a href="${siteHref(basePath, "/archive/")}">历史记录</a><a href="${siteHref(basePath, "/trends/")}">趋势看板</a></nav></header>`;
}

function shell(title: string, body: string, options: StaticRenderOptions, script = false): string {
  const scriptTag = script ? `<script src="${siteHref(options.basePath, "/assets/site.js")}" defer></script>` : "";
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="每日一款面向墨西哥渠道的带电带芯片产品情报"><title>${escapeHtml(title)}｜墨西哥选品雷达</title><link rel="stylesheet" href="${siteHref(options.basePath, "/assets/styles.css")}">${scriptTag}</head><body>${header(options.basePath)}${body}<footer>每日公开资讯 · 数据不可核验时明确标注 · 不构成投资或采购承诺</footer></body></html>`;
}

function historyCard(report: RecommendationReport, basePath: string): string {
  const search = [report.product.zh, report.product.es, ...report.product.keywords, report.category].join(" ").toLowerCase();
  return `<a href="${siteHref(basePath, `/recommendations/${report.slug}/`)}" class="history-card" data-report-card data-search="${escapeHtml(search)}" data-platforms="${escapeHtml(report.platforms.join(" "))}" data-verdict="${report.verdict}" data-date="${escapeHtml(report.date)}"><span class="history-meta">${escapeHtml(report.date)} · ${escapeHtml(report.platforms.join(" / "))}</span><strong>${escapeHtml(report.product.zh)}</strong><span>${escapeHtml(report.product.es)}</span><div><b class="status status--${report.verdict}">${verdictLabels[report.verdict]}</b><span>${price(report)}</span></div></a>`;
}

function metric(label: string, value: string, accent = false): string {
  return `<div class="metric-card${accent ? " metric-card--accent" : ""}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

const confidenceLabels = { high: "高", medium: "中", low: "低" } as const;
const accessLabels = {
  available: "可访问",
  "login-restricted": "登录受限",
  blocked: "验证码/地区受限",
  invalid: "已失效",
  replaced: "已替代",
  unverified: "未验证",
} as const;

function evidenceSummary(report: RecommendationReport): string {
  const quality = assessEvidenceQuality(report);
  return `<div class="evidence-summary evidence-summary--${quality.confidence}"><div><span>数据可信度</span><strong>${confidenceLabels[quality.confidence]}</strong></div><div><span>证据覆盖</span><strong>${quality.coveragePercent}%</strong></div><div><span>有效来源</span><strong>${quality.usableSourceCount}</strong></div><div><span>墨西哥证据</span><strong>${quality.localEvidenceCount}</strong></div><small>最后核查：${escapeHtml(quality.lastCheckedAt ?? "暂无可核查时间")}</small></div>`;
}

function monthlyRevenueCard(report: RecommendationReport): string {
  const fastMoss = report.fastMossValidation ? `<section class="panel fastmoss-report-detail"><span class="eyebrow">FASTMOSS VERIFIED</span><h2>FastMoss 最终验证</h2><div class="decision-metrics"><div><span>近7日销量</span><strong>${report.fastMossValidation.sales7dTotal}</strong></div><div><span>头部商品销量</span><strong>${report.fastMossValidation.topSales7d}</strong></div><div><span>累计销量</span><strong>${report.metrics.sold ?? "未公开"}</strong></div><div><span>准确匹配</span><strong>${report.fastMossValidation.matchedCount}条</strong></div></div><p>${escapeHtml(report.fastMossValidation.reason)}</p>${report.fastMossValidation.topProductUrl ? `<a class="decision-link" href="${escapeHtml(report.fastMossValidation.topProductUrl)}" target="_blank" rel="noreferrer">打开 FastMoss 头部商品 →</a>` : ""}</section>` : "";
  const estimate = report.monthlyRevenueEstimate;
  const result = calculateMonthlyRevenueUsd(estimate);
  if (result.status === "unavailable" || !estimate || estimate.status !== "available") {
    const reason = result.status === "unavailable" ? result.reason : "暂无可靠估算";
    return `${fastMoss}<section class="monthly-revenue-card monthly-revenue-card--unavailable"><span>单链接月销售额预估</span><strong>暂无可靠估算</strong><p>${escapeHtml(reason)}</p></section>`;
  }
  const fx = estimate.unitPriceCurrency === "USD" ? "原价为美元" : `1 USD = ${estimate.mxnPerUsd} MXN`;
  const fxLink = estimate.fxSourceUrl ? `<a href="${escapeHtml(estimate.fxSourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(estimate.fxPublisher)} · ${escapeHtml(estimate.fxCapturedAt)} ↗</a>` : "";
  return `${fastMoss}<section class="monthly-revenue-card"><span>单链接月销售额预估</span><strong>${escapeHtml(formatUsdRange(result.revenueUsdMin, result.revenueUsdMax))}</strong><div class="monthly-revenue-grid"><small>周期：${escapeHtml(estimate.period)}</small><small>月销量：${escapeHtml(estimate.estimatedMonthlyUnitsMin)}–${escapeHtml(estimate.estimatedMonthlyUnitsMax)}</small><small>可信度：${confidenceLabels[estimate.confidence!]}</small><small>汇率：${escapeHtml(fx)}</small></div><p>${escapeHtml(estimate.method)}</p><div class="monthly-revenue-links"><a href="${escapeHtml(estimate.sourceProductUrl)}" target="_blank" rel="noreferrer">查看商品单链接 ↗</a>${fxLink}</div></section>`;
}

function sourceCard(source: SourceLink): string {
  const grade = source.grade ? `${source.grade}级` : "历史来源";
  const status = source.accessState ? accessLabels[source.accessState] : "状态未记录";
  const supports = source.supports?.length ? source.supports.join(" / ") : "不计入当前结论";
  return `<a class="source-card source-card--${source.accessState ?? "legacy"}" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer"><div><span class="source-badges"><b>${grade}</b><b>${status}</b><b>${escapeHtml(source.isEstimated ? "第三方估算" : source.grade === "A" ? "官方" : "参考/推断")}</b></span><strong>${escapeHtml(source.title)}</strong><span>${escapeHtml(source.note ?? "查看原始来源")}</span><small>${escapeHtml(source.publisher ?? "发布方未记录")} · 覆盖：${escapeHtml(supports)} · ${escapeHtml(source.geo ?? "地区未记录")}</small><small>最后核查：${escapeHtml(source.checkedAt ?? source.capturedAt)} ↗</small></div></a>`;
}

const LOCAL_FASTMOSS_VIDEO = /^\/media\/fastmoss-videos\/\d{4}-\d{2}-\d{2}\/[a-z0-9]+(?:-[a-z0-9]+)*\.mp4$/;

function isHttpsUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function mediaCard(item: MediaLink, basePath: string): string {
  const usable = item.accessState === "available" && item.direct === true;
  if (item.type === "video" && usable && LOCAL_FASTMOSS_VIDEO.test(item.url)) {
    const poster = item.thumbnailUrl ? ` poster="${escapeHtml(item.thumbnailUrl)}"` : "";
    const author = item.author ? `<small>作者：${escapeHtml(item.author)}</small>` : "";
    const duration = item.durationSeconds !== undefined ? `<small>时长：${escapeHtml(item.durationSeconds)} 秒</small>` : "";
    const publishedAt = item.publishedAt ? `<small>发布 ${escapeHtml(item.publishedAt)}</small>` : "";
    const plays = item.plays !== undefined ? `<small>播放量 ${escapeHtml(item.plays.toLocaleString("zh-CN"))}</small>` : "";
    const sales = item.sales !== undefined ? `<small>带货销量 ${escapeHtml(item.sales.toLocaleString("zh-CN"))}</small>` : "";
    const note = item.note ? `<small>${escapeHtml(item.note)}</small>` : "";
    const source = item.sourceUrl ? `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">查看 FastMoss 来源</a>` : "";
    const download = `<a href="${escapeHtml(siteHref(basePath, item.url))}" download="${escapeHtml(videoFilename(item))}">下载视频</a>`;
    return `<article class="media-video"><video controls preload="metadata" playsinline${poster}><source src="${escapeHtml(siteHref(basePath, item.url))}" type="video/mp4">当前浏览器无法播放该视频。</video><div class="media-video__body"><strong>${escapeHtml(item.title)}</strong>${author}${duration}${publishedAt}${plays}${sales}${note}<div class="media-actions">${download}${source}</div></div></article>`;
  }
  const embedUrl = usable ? tiktokEmbedUrl(item.tiktokUrl) : null;
  if (item.type === "video" && embedUrl) {
    const note = item.note ? `<small>${escapeHtml(item.note)}</small>` : "";
    const source = item.sourceUrl ? `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">查看 FastMoss 来源</a>` : "";
    return `<article class="media-video"><iframe class="media-video__player" src="${escapeHtml(embedUrl)}" title="${escapeHtml(item.title)}" loading="lazy" allow="fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><div class="media-video__body"><strong>${escapeHtml(item.title)}</strong>${note}${source}</div></article>`;
  }
  if (!usable || item.type === "video") {
    const label = item.type === "video" ? "当前暂无可验证视频" : "当前暂无可验证图片";
    const sourceUrl = item.sourceUrl ?? item.url;
    const showSource = item.type === "video" && isHttpsUrl(sourceUrl);
    const thumbnail = showSource && item.thumbnailUrl ? `<img class="media-icon" src="${escapeHtml(item.thumbnailUrl)}" alt="${escapeHtml(item.title)}" loading="lazy">` : `<span class="media-icon">!</span>`;
    const source = showSource ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noreferrer">${item.sourceUrl ? "查看 FastMoss 来源" : "查看视频来源"}</a>` : "";
    return `<div class="media-unavailable">${thumbnail}<div class="media-video__body"><strong>${label}</strong><small>${escapeHtml(item.note ?? item.title)}</small>${source}</div></div>`;
  }
  const id = `img-${Math.random().toString(36).slice(2, 9)}`;
  const fullUrl = escapeHtml(item.url);
  const thumbnail = item.thumbnailUrl
    ? `<img src="${escapeHtml(item.thumbnailUrl)}" alt="${escapeHtml(item.title)}" loading="lazy">`
    : `<span class="media-icon">▧</span>`;
  return `<button class="media-card media-card--clickable" type="button" onclick="document.getElementById('${id}').showModal();">${thumbnail}<div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.note ?? "点击查看大图")}</small><small>${escapeHtml(item.sourceTitle ?? "来源未记录")} · 最后核查：${escapeHtml(item.checkedAt ?? "未记录")}</small></div><b>↗</b></button><dialog id="${id}" class="media-lightbox" onclick="if(event.target===this){this.close();}"><img src="${fullUrl}" alt="${escapeHtml(item.title)}"></dialog>`;
}

function videoFilename(item: MediaLink): string {
  const name = item.title.replace(/[^\w\u4e00-\u9fa5\-]/g, "_").slice(0, 60) || "video";
  const ext = item.url.split("?")[0]?.split(".").pop() || "mp4";
  return `${name}.${ext}`;
}

export function renderHome(reports: RecommendationReport[], options: StaticRenderOptions): string {
  const [report, ...history] = reports;
  if (!report) return shell("今日推荐", `<main class="shell"><div class="empty-state"><h1>暂无推荐</h1></div></main>`, options);
  const mainImage = report.media.find((item) => item.type === "image");
  const visual = mainImage
    ? `<div class="product-visual"><img src="${escapeHtml(mainImage.url)}" alt="${escapeHtml(report.product.zh)}" class="product-visual__image"></div>`
    : `<div class="product-visual"><div class="printer"><div class="printer-paper">TODAY<br><span>● ● ●</span></div><div class="printer-face">• ᴗ •</div><div class="printer-slot"></div></div><span class="visual-label">暂无产品主图</span></div>`;
  const body = `<main class="shell"><article class="daily-brief"><div class="brief-heading"><div><span class="eyebrow">${escapeHtml(report.date)} · 今日推荐</span><h1>${escapeHtml(report.product.zh)}</h1><p>${escapeHtml(report.product.es)} · ${escapeHtml(report.product.keywords[0])}</p></div><span class="verdict verdict--${report.verdict}">${verdictLabels[report.verdict]}</span></div><div class="brief-grid">${visual}<div class="brief-data"><div class="metrics">${metric("墨西哥售价", price(report))}${metric("公开销量", report.metrics.sold === null ? "未公开" : `${report.metrics.sold}+`, true)}${metric("评分 / 评价", `${report.metrics.rating ?? "未公开"} / ${report.metrics.reviews ?? "未公开"}`)}</div><div class="decision-grid"><section><h2>为什么推荐</h2><ul>${report.reasons.slice(0, 3).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section><section><h2>主要风险</h2><ul>${report.risks.slice(0, 3).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section></div><div class="next-action"><strong>下一步</strong><span>${escapeHtml(report.nextAction)}</span></div></div></div><div class="signal-row">${report.platforms.map((item) => `<span>${item} 信号</span>`).join("")}<span class="trend-chip">${escapeHtml(report.trend.label)}</span><a href="${siteHref(options.basePath, `/recommendations/${report.slug}/`)}">查看完整数据与来源 →</a></div></article><section class="section-heading"><div><span class="eyebrow">ARCHIVE</span><h2>历史推荐</h2></div><a href="${siteHref(options.basePath, "/archive/")}">查看全部记录 →</a></section><div class="history-grid">${(history.length ? history : reports).slice(0, 3).map((item) => historyCard(item, options.basePath)).join("")}</div></main>`;
  return shell("今日推荐", body, options);
}

const channelLabels = {
  "tiktok-mx": "TikTok Shop Mexico",
  "temu-mx": "Temu Mexico",
  "mercado-libre-mx": "Mercado Libre Mexico",
} as const;

function stars(value: number): string { return `<span class="star-score">${"★".repeat(value)}${"☆".repeat(5 - value)}</span>`; }

function platformCard(item: PlatformRecommendation, options: StaticRenderOptions): string {
  const rows = [
    ["市场需求", item.scores.demand],
    ["竞争机会", item.scores.competitionOpportunity],
    ["利润空间", item.scores.profit],
    ["平台适配", item.scores.platformFit],
    [item.channel === "tiktok-mx" ? "视频传播" : item.channel === "temu-mx" ? "点击转化" : "销售潜力", item.scores.contentOrSalesPotential],
  ] as const;
  const playbookLabel = item.channel === "tiktok-mx" ? "短视频切入点" : item.channel === "temu-mx" ? "Temu商品打法" : "平台销售打法";
  return `<article class="platform-card"><div class="platform-card__heading"><span>${channelLabels[item.channel]}</span><b>${escapeHtml(item.report.trend.label)}</b></div><h3>${escapeHtml(item.report.product.zh)}</h3><p class="platform-card__subtitle">${escapeHtml(item.report.product.es)}</p><p>${escapeHtml(item.whyRecommended)}</p>${evidenceSummary(item.report)}<div class="score-list">${rows.map(([label, value]) => `<div><span>${label}</span>${stars(value)}</div>`).join("")}</div><div class="platform-playbook"><strong>${playbookLabel}</strong><ol>${item.platformPlaybook.slice(0, 3).map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ol></div><div class="commercial-grid"><div><span>采购成本</span><strong>${escapeHtml(item.commercialModel.purchaseCost)}</strong></div><div><span>建议售价</span><strong>${escapeHtml(item.commercialModel.suggestedPrice)}</strong></div><div><span>预估利润</span><strong>${escapeHtml(item.commercialModel.estimatedProfit)}</strong></div></div>${monthlyRevenueCard(item.report)}<p class="test-advice"><strong>测试建议：</strong>${escapeHtml(item.testAdvice)}</p><a href="${siteHref(options.basePath, `/recommendations/${item.report.slug}/`)}">查看产品完整数据与来源 →</a></article>`;
}

function dailyBriefSection(brief: DailyPlatformBrief, options: StaticRenderOptions, compact: boolean): string {
  const names = new Map(brief.recommendations.map((item) => [item.report.slug, item.report.product.zh]));
  const ranking = [...brief.ranking].sort((left, right) => left.rank - right.rank).map((item) => `<li><b>TOP ${item.rank}</b><span><strong>${escapeHtml(names.get(item.productSlug))}</strong>${escapeHtml(item.reason)}</span><em>${item.score}</em></li>`).join("");
  const cards = `<div class="platform-brief-grid">${brief.recommendations.map((item) => platformCard(item, options)).join("")}</div>`;
  const rankingPanel = `<section class="ranking-panel"><div><span class="eyebrow">LATEST THREE-CHANNEL RANKING</span><h2>最近一期三平台排名 · ${escapeHtml(brief.date)}</h2><ol>${ranking}</ol></div><aside><span>如果只能测试一个产品</span><h3>${escapeHtml(names.get(brief.priorityPick.productSlug))}</h3><p>${escapeHtml(brief.priorityPick.reason)}</p></aside></section>`;
  const content = compact ? `${rankingPanel}<details class="platform-analysis-details"><summary>展开三平台详细打法</summary>${cards}</details>` : `${cards}${rankingPanel}`;
  return `<section class="three-platform-brief"><div class="section-heading"><div><span class="eyebrow">THREE-CHANNEL BRIEF</span><h2>三平台机会对比</h2></div>${compact ? `<a href="${siteHref(options.basePath, `/briefs/${brief.slug}/`)}">查看完整三平台日报 →</a>` : ""}</div>${content}</section>`;
}

const fastMossVerdictLabels: Record<Verdict, string> = { recommend: "推荐测试", watch: "继续观察", reject: "暂不建议" };

export function renderFastMossValidationSection(batch: FastMossHomepageBatch): string {
  const [top, ...alternatives] = batch.candidates;
  if (!top) return `<section class="fastmoss-validation fastmoss-decision"><h1>今天暂无通过验证的候选</h1><p>等待下一轮 FastMoss 数据验证。</p></section>`;
  const comparison = alternatives.map((candidate) => `<article class="fastmoss-compare-card"><div class="fastmoss-card__heading"><span>TOP ${candidate.rank}</span><b class="fastmoss-verdict fastmoss-verdict--${candidate.verdict}">${fastMossVerdictLabels[candidate.verdict]}</b></div><h3>${escapeHtml(candidate.productZh)}</h3><p>${escapeHtml(candidate.productEs)}</p><div class="compare-metrics"><span>近7日销量 <strong>${candidate.sales7dTotal}</strong></span><span>匹配 <strong>${candidate.matchedCount}条</strong></span></div><p class="fastmoss-reason">${escapeHtml(candidate.reason)}</p><p class="fastmoss-risk"><strong>风险：</strong>${escapeHtml(candidate.risk)}</p>${candidate.topProductUrl ? `<a href="${escapeHtml(candidate.topProductUrl)}" target="_blank" rel="noreferrer">查看验证商品 →</a>` : ""}</article>`).join("");
  return `<section class="fastmoss-validation fastmoss-decision" aria-labelledby="fastmoss-validation-title"><header class="fastmoss-decision__header"><div><span class="eyebrow">LATEST VERIFIED DECISION</span><p class="decision-freshness">数据日期 <time datetime="${escapeHtml(batch.checkedAt)}">${escapeHtml(batch.date)}</time> · 已完成 FastMoss 验证</p><h1 id="fastmoss-validation-title">今天优先测试：${escapeHtml(top.productZh)}</h1><p class="decision-subtitle">${escapeHtml(top.productEs)}</p></div><b class="verdict verdict--${top.verdict}">${fastMossVerdictLabels[top.verdict]}</b></header><div class="decision-hero-grid"><article class="decision-primary"><div class="decision-metrics"><div><span>近7日销量</span><strong>${top.sales7dTotal}</strong></div><div><span>头部商品销量</span><strong>${top.topSales7d}</strong></div><div><span>准确匹配</span><strong>${top.matchedCount}条</strong></div></div><div class="decision-proof"><span>为什么排第一</span><p>${escapeHtml(top.reason)}</p></div><div class="decision-next"><strong>下一步</strong><p>先复核头部商品的价格、评论和产品形态，再安排样品测试。</p></div>${top.topProductUrl ? `<a class="decision-link" href="${escapeHtml(top.topProductUrl)}" target="_blank" rel="noreferrer">打开 FastMoss 头部商品 →</a>` : ""}</article><aside class="decision-risk"><span>测试前先看风险</span><strong>${escapeHtml(top.risk)}</strong><p>这个风险未验证前，不建议直接放大采购。</p></aside></div><p class="fastmoss-note">仅统计FastMoss搜索前10条中符合标题规则的商品；相似但不同的商品已排除。</p>${comparison ? `<section class="candidate-comparison" aria-labelledby="candidate-comparison-title"><div class="section-heading"><div><span class="eyebrow">SHORTLIST</span><h2 id="candidate-comparison-title">候选对比</h2></div></div><div class="candidate-comparison__grid">${comparison}</div></section>` : ""}</section>`;
}

export function renderDailyBriefHome(brief: DailyPlatformBrief, legacyReports: RecommendationReport[], options: StaticRenderOptions, fastMossBatch?: FastMossHomepageBatch): string {
  if (!fastMossBatch) return renderHome([...brief.recommendations.map((item) => item.report), ...legacyReports], options);
  const reports = [...brief.recommendations.map((item) => item.report), ...legacyReports]
    .filter((report, index, items) => items.findIndex((item) => item.slug === report.slug) === index)
    .sort((left, right) => right.date.localeCompare(left.date));
  const historyReports = reports.length > 1 ? reports.slice(1, 4) : reports;
  const history = historyReports.map((item) => historyCard(item, options.basePath)).join("");
  const body = `<main class="shell">${renderFastMossValidationSection(fastMossBatch)}${dailyBriefSection(brief, options, true)}<section class="section-heading"><div><span class="eyebrow">ARCHIVE</span><h2>历史推荐</h2></div><a href="${siteHref(options.basePath, "/archive/")}">查看全部记录 →</a></section><div class="history-grid">${history}</div></main>`;
  return shell("今日推荐", body, options);
}

const platformDecisionStatusLabels = {
  recommend: "建议打样",
  watch: "继续观察",
  reject: "暂不推进",
  pending: "等待数据验证",
} as const;

function renderPlatformDecisionSection(batch: PlatformDecisionBatch, options: StaticRenderOptions, today: string): string {
  const isCurrent = batch.date === today;
  const isFullyValidated = batch.decisions.length === 3
    && batch.decisions.every((decision) => decision.validation !== null && decision.status !== "pending");
  const cards = batch.decisions.map((decision) => {
    const validation = decision.validation;
    const metrics = !validation
      ? `<p>FastMoss 尚未完成验证，不能据此判断市场销量。</p>`
      : validation.matchedCount === 0
        ? `<p>近 7 日相关销量：数据不足</p>`
        : `<dl><div><dt>近 7 日相关销量</dt><dd>${validation.sales7dTotal}</dd></div><div><dt>头部商品销量</dt><dd>${validation.topSales7d}</dd></div><div><dt>准确匹配商品数</dt><dd>${validation.matchedCount}</dd></div></dl>`;
    const externalSignal = decision.channel === "temu-mx" || decision.channel === "mercado-libre-mx"
      ? `<p>FastMoss 当前提供的是外部市场验证信号，不是该平台官方销量。</p>`
      : "";
    const fastMossLink = validation?.topProductUrl
      ? `<p><a href="${escapeHtml(validation.topProductUrl)}" target="_blank" rel="noreferrer">打开 FastMoss 头部商品</a></p>`
      : "";
    const reportLink = validation && decision.status !== "pending"
      ? `<p><a href="${escapeHtml(siteHref(options.basePath, `/recommendations/${decision.slug}/`))}">查看完整产品分析</a></p>`
      : "";
    return `<article class="platform-decision-card"><header class="platform-decision-card__heading"><span>${escapeHtml(PLATFORM_DECISION_LABELS[decision.channel])}</span><b class="status status--${decision.status}">${platformDecisionStatusLabels[decision.status]}</b></header><h3>${escapeHtml(decision.productZh)}</h3><section><h4>为什么建议</h4><p>${escapeHtml(decision.whyRecommended)}</p></section><section><h4>主要风险</h4><p>${escapeHtml(decision.riskZh)}</p></section><section class="next-action"><h4>下一步</h4><p>${escapeHtml(decision.nextAction)}</p></section><details><summary>查看详细依据</summary><p><strong>西语产品名：</strong>${escapeHtml(decision.productEs)}</p>${metrics}${externalSignal}${fastMossLink}${reportLink}</details></article>`;
  }).join("");
  return `<section aria-labelledby="platform-decision-title"><header><h1 id="platform-decision-title">${isCurrent ? "今日三平台新品建议" : "最近一期三平台新品建议"}</h1>${isCurrent ? "" : `<p>最近一次有效数据：${escapeHtml(batch.date)}</p>`}<p>${isFullyValidated ? "三个产品均已由 FastMoss 完成外部市场验证。" : "本期候选正在按 FastMoss 外部市场信号逐一验证，缺失数据的产品不会给出打样结论。"}</p><p>对 Temu 和 Mercado Libre 来说，FastMoss 提供的是外部市场验证信号，不是该平台官方销量。</p></header><div class="platform-brief-grid">${cards}</div></section>`;
}

export function renderPlatformDecisionHome(
  batch: PlatformDecisionBatch,
  reports: RecommendationReport[],
  options: StaticRenderOptions,
  today = new Date().toISOString().slice(0, 10),
): string {
  const [, ...history] = reports;
  const historyReports = (history.length ? history : reports).slice(0, 3);
  const historyHtml = historyReports.map((item) => historyCard(item, options.basePath)).join("");
  const body = `<main class="shell">${renderPlatformDecisionSection(batch, options, today)}<section class="section-heading"><div><span class="eyebrow">ARCHIVE</span><h2>历史推荐</h2></div><a href="${siteHref(options.basePath, "/archive/")}">查看全部记录 →</a></section><div class="history-grid">${historyHtml}</div></main>`;
  return shell("今日推荐", body, options);
}

export function renderDailyBriefPage(brief: DailyPlatformBrief, options: StaticRenderOptions): string {
  const analyses = brief.recommendations.map((item) => `<section class="panel platform-analysis"><h2>${escapeHtml(item.report.product.zh)}：详细分析</h2>${evidenceSummary(item.report)}<ol>${item.analysis.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ol><dl><div><dt>电池/供电</dt><dd>${escapeHtml(item.report.electronics.battery)}</dd></div><div><dt>充电规格</dt><dd>${escapeHtml(item.report.electronics.charging)}</dd></div><div><dt>芯片功能</dt><dd>${escapeHtml(item.report.electronics.chip)}</dd></div></dl><div class="source-list">${item.report.sources.map(sourceCard).join("")}</div></section>`).join("");
  const body = `<main class="shell detail-shell"><a href="${siteHref(options.basePath, "/")}" class="back-link">← 返回首页</a><div class="page-heading"><span class="eyebrow">${escapeHtml(brief.date)} · DAILY BRIEF</span><h1>墨西哥三平台选品简报</h1><p>三款不同的带电带芯片产品，按平台机会分别评估</p></div>${dailyBriefSection(brief, options, false)}${analyses}</main>`;
  return shell(`${brief.date} 三平台简报`, body, options);
}

export function renderArchive(reports: RecommendationReport[], options: StaticRenderOptions): string {
  const dates = [...new Set(reports.map((report) => report.date))].sort((left, right) => right.localeCompare(left));
  const dateOptions = dates.map((date) => `<option value="${escapeHtml(date)}">${escapeHtml(date)}</option>`).join("");
  const body = `<main class="shell"><div class="page-heading"><span class="eyebrow">ARCHIVE</span><h1>历史推荐</h1><p>按关键词、平台、结论和日期翻查每日公开记录</p></div><div class="filter-bar"><label class="search-field"><span>搜索</span><input id="archive-search" placeholder="中文、西语或英文关键词"></label><label><span>平台</span><select id="archive-platform"><option value="">全部平台</option><option>TK</option><option>ML</option><option>TM</option></select></label><label><span>结论</span><select id="archive-verdict"><option value="">全部结论</option><option value="recommend">推荐</option><option value="watch">观察</option><option value="reject">不建议</option></select></label><label><span>简报日期</span><select id="archive-date"><option value="">全部日期</option>${dateOptions}</select></label></div><div class="archive-summary">找到 <strong id="archive-count">${reports.length}</strong> 条记录</div><div class="history-grid">${reports.map((item) => historyCard(item, options.basePath)).join("")}</div></main>`;
  return shell("历史推荐", body, options, true);
}

export function renderTrends(reports: RecommendationReport[], options: StaticRenderOptions, fastMossBatch: FastMossHomepageBatch): string {
  const summary = buildTrendSummary(reports);
  const maxPlatformCount = Math.max(1, ...summary.platforms.map((item) => item.count));
  const maxSales = Math.max(1, ...fastMossBatch.candidates.map((candidate) => candidate.sales7dTotal));
  const dateRange = summary.earliestDate && summary.latestDate ? `${summary.earliestDate} 至 ${summary.latestDate}` : "暂无记录";
  const coverage = summary.hasEnoughHistory ? `目前覆盖 ${dateRange}，可以开始观察重复出现的品类和平台信号。` : `目前仅覆盖 ${summary.dateCount} 个记录日期（${dateRange}），暂不生成长期趋势曲线，避免制造虚假趋势。`;
  const sales = fastMossBatch.candidates.map((candidate) => `<article class="trend-sales-row"><div class="trend-sales-title"><span>TOP ${candidate.rank}</span><strong>${escapeHtml(candidate.productZh)}</strong><b class="status status--${candidate.verdict}">${verdictLabels[candidate.verdict]}</b></div><div class="trend-sales-bar" aria-label="${escapeHtml(`${candidate.productZh}近7日销量${candidate.sales7dTotal}`)}"><i style="width:${Math.max(4, candidate.sales7dTotal / maxSales * 100)}%"></i></div><div class="trend-sales-values"><span>近7日 <strong>${candidate.sales7dTotal}</strong></span><span>头部商品 <strong>${candidate.topSales7d}</strong></span><span>匹配 <strong>${candidate.matchedCount}条</strong></span></div><p>${escapeHtml(candidate.reason)}</p></article>`).join("");
  const platforms = summary.platforms.map(({ platform, count }) => `<div><span>${platform}</span><div><i style="width:${count ? Math.max(8, count / maxPlatformCount * 100) : 0}%"></i></div><strong>${count}</strong></div>`).join("");
  const categories = summary.categories.map(({ category, count }) => `<div><span>${escapeHtml(category)}</span><strong>${count}次</strong></div>`).join("");
  const timeline = summary.recentReports.map((report) => `<a href="${siteHref(options.basePath, `/recommendations/${report.slug}/`)}"><time datetime="${escapeHtml(report.date)}">${escapeHtml(report.date)}</time><span><strong>${escapeHtml(report.product.zh)}</strong><small>${escapeHtml(report.platforms.join(" / "))} · ${report.trend.status === "rising" ? "上涨信号" : report.trend.status === "hot" ? "热度信号" : "稳定信号"}</small></span><b class="status status--${report.verdict}">${verdictLabels[report.verdict]}</b></a>`).join("");
  const body = `<main class="shell trend-dashboard"><div class="page-heading"><span class="eyebrow">VERIFIED SIGNALS ONLY</span><h1>趋势与信号</h1><p>只汇总已保存的推荐记录和 FastMoss 真实验证，不估算未公开销量或 GMV。</p></div><div class="metrics trend-metrics">${metric("已收录产品", String(summary.reportCount), true)}${metric("推荐测试", String(summary.recommendCount))}${metric("上涨信号", String(summary.risingCount))}${metric("覆盖日期", `${summary.dateCount}天`)}</div><section class="trend-coverage ${summary.hasEnoughHistory ? "trend-coverage--ready" : "trend-coverage--limited"}" role="status"><strong>${summary.hasEnoughHistory ? "已具备基础历史观察条件" : "当前历史数据仍不足"}</strong><p>${escapeHtml(coverage)}</p></section><div class="trend-dashboard-grid"><section class="panel trend-sales-panel"><div class="trend-panel-heading"><div><span class="eyebrow">FASTMOSS SNAPSHOT · ${escapeHtml(fastMossBatch.date)}</span><h2>近7日真实销量快照</h2></div><time datetime="${escapeHtml(fastMossBatch.checkedAt)}">验证日期 ${escapeHtml(fastMossBatch.date)}</time></div><div class="trend-sales-list">${sales}</div></section><section class="panel"><div class="trend-panel-heading"><div><span class="eyebrow">PLATFORM COVERAGE</span><h2>平台证据覆盖</h2></div></div><div class="platform-bars">${platforms}</div><p class="trend-helper">这里统计产品记录在哪些平台出现，不代表平台成交量。</p></section></div><div class="trend-dashboard-grid trend-dashboard-grid--lower"><section class="panel"><div class="trend-panel-heading"><div><span class="eyebrow">CATEGORY FREQUENCY</span><h2>品类出现频次</h2></div></div><div class="category-frequency">${categories}</div></section><section class="panel"><div class="trend-panel-heading"><div><span class="eyebrow">RECENT EVIDENCE</span><h2>近期推荐记录</h2></div><a href="${siteHref(options.basePath, "/archive/")}">查看全部 →</a></div><div class="trend-timeline">${timeline}</div></section></div></main>`;
  return shell("趋势看板", body, options);
}

export function renderRecommendation(report: RecommendationReport, options: StaticRenderOptions): string {
  const evidence = report.trend.evidence.map((item) => `<a class="evidence" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer"><strong>${escapeHtml(item.signal)}</strong><small>${escapeHtml(item.title)} · ${escapeHtml(item.capturedAt)} ↗</small></a>`).join("");
  const media = report.media.map((item) => mediaCard(item, options.basePath)).join("");
  const sources = report.sources.map(sourceCard).join("");
  const intelligenceSection = report.intelligence
    ? `<section class="panel intelligence-section"><span class="eyebrow">AI INTELLIGENCE</span><h2>大模型专业运营建议</h2><div class="intelligence-body"><p>${escapeHtml(report.intelligence)}</p></div></section>`
    : "";
  const body = `<main class="shell detail-shell"><a href="${siteHref(options.basePath, "/archive/")}" class="back-link">← 返回历史记录</a><div class="page-heading"><span class="eyebrow">${escapeHtml(report.date)} · ${escapeHtml(report.platforms.join(" / "))}</span><h1>${escapeHtml(report.product.zh)}</h1><p>${escapeHtml(report.product.es)} · ${escapeHtml(report.product.keywords.join(" · "))}</p></div>${evidenceSummary(report)}${monthlyRevenueCard(report)}<div class="detail-grid"><section class="panel"><h2>趋势证据</h2>${evidence}</section><section class="panel"><h2>带电带芯片依据</h2><dl><div><dt>电池</dt><dd>${escapeHtml(report.electronics.battery)}</dd></div><div><dt>充电</dt><dd>${escapeHtml(report.electronics.charging)}</dd></div><div><dt>芯片</dt><dd>${escapeHtml(report.electronics.chip)}</dd></div></dl></section><section class="panel"><h2>推荐理由</h2><ol>${report.reasons.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol></section><section class="panel"><h2>供应链与售价</h2><dl><div><dt>当前售价</dt><dd>${report.metrics.price ? `${escapeHtml(String(report.metrics.price))} ${escapeHtml(report.metrics.currency || "MXN")}` : "未公开"}</dd></div><div><dt>客单价</dt><dd>${report.metrics.averageSellingPrice ? `${escapeHtml(String(report.metrics.averageSellingPrice))} ${escapeHtml(report.metrics.currency || "MXN")}` : "未公开"}</dd></div><div><dt>参考采购</dt><dd>${range("US$", report.supplyChain.purchaseUsdMin, report.supplyChain.purchaseUsdMax)}</dd></div><div><dt>建议零售</dt><dd>${range("MXN", report.supplyChain.retailMxnMin, report.supplyChain.retailMxnMax)}</dd></div></dl><p>${escapeHtml(report.supplyChain.logistics ?? "物流参数需向供应商复核")}</p></section><section class="panel panel--risk"><h2>主要风险</h2><ul>${report.risks.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section><section class="panel panel--action"><h2>下一步</h2><p>${escapeHtml(report.nextAction)}</p></section></div>${intelligenceSection}<section class="detail-section"><div class="section-heading"><div><span class="eyebrow">MEDIA</span><h2>图片与视频</h2></div></div><div class="media-list">${media}</div></section><section class="detail-section"><div class="section-heading"><div><span class="eyebrow">SOURCES</span><h2>数据来源</h2></div></div><div class="source-list">${sources}</div></section></main>`;
  return shell(report.product.zh, body, options);
}
