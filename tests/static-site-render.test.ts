import { describe, expect, it } from "vitest";
import { SAMPLE_REPORT } from "../app/lib/recommendations/sample";
import { makeReport } from "./fixtures/report";
import { renderArchive, renderRecommendation, siteHref } from "../app/lib/static-site/render";

describe("GitHub Pages static renderer", () => {
  it("prefixes project-site links with the repository base path", () => {
    expect(siteHref("/mexico-product-radar", "/archive/"))
      .toBe("/mexico-product-radar/archive/");
  });

  it("renders a product detail with source and media links", () => {
    const html = renderRecommendation(SAMPLE_REPORT, { basePath: "/mexico-product-radar" });
    expect(html).toContain(SAMPLE_REPORT.product.zh);
    expect(html).toContain("墨西哥选品雷达");
    expect(html).not.toContain("墨西哥新品雷达");
    expect(html).toContain("趋势证据");
    expect(html).toContain(SAMPLE_REPORT.sources[0].url);
    expect(html).toContain("/mexico-product-radar/archive/");
    expect(html).toContain("单链接月销售额预估");
    expect(html).toContain("暂无可靠估算");
  });

  it("renders the USD monthly revenue range and evidence when available", () => {
    const report = makeReport({
      monthlyRevenueEstimate: {
        status: "available",
        sourceProductUrl: "https://articulo.mercadolibre.com.mx/example",
        period: "2026-06",
        estimatedMonthlyUnitsMin: 100,
        estimatedMonthlyUnitsMax: 120,
        unitPrice: 200,
        unitPriceCurrency: "MXN",
        mxnPerUsd: 20,
        fxCapturedAt: "2026-07-13",
        fxSourceUrl: "https://www.banxico.org.mx/example",
        fxPublisher: "Banco de México",
        method: "平台近30天销量区间 × 商品单价",
        confidence: "high",
        sourceUrls: ["https://articulo.mercadolibre.com.mx/example"],
        unavailableReason: null,
      },
    });
    const html = renderRecommendation(report, { basePath: "/mexico-product-radar" });
    expect(html).toContain("US$1,000–US$1,200 / 月");
    expect(html).toContain("Banco de México");
    expect(html).toContain("可信度：高");
  });

  it("renders descending date options and date hooks for archive cards", () => {
    const older = makeReport({ date: "2026-07-12", slug: "older-report" });
    const html = renderArchive([older, makeReport()], { basePath: "/mexico-product-radar" });
    expect(html).toContain('id="archive-date"');
    expect(html).toContain('<option value="">全部日期</option>');
    expect(html.indexOf('value="2026-07-13"')).toBeLessThan(html.indexOf('value="2026-07-12"'));
    expect(html).toContain('data-date="2026-07-13"');
  });
});

it("embeds verified image thumbnails and explains unavailable videos", () => {
  const report = makeReport({
    media: [
      {
        type: "image",
        title: "官方产品图",
        url: "https://example.com/product",
        thumbnailUrl: "https://example.com/product.jpg",
        accessState: "available",
        direct: true,
        checkedAt: "2026-07-13T10:00:00+08:00",
        sourceTitle: "Official Brand",
      },
      {
        type: "video",
        title: "搜索页（已排除）",
        url: "https://www.youtube.com/results?search_query=product",
        accessState: "invalid",
        direct: false,
        checkedAt: "2026-07-13T10:00:00+08:00",
        sourceTitle: "YouTube",
      },
    ],
  });
  const html = renderRecommendation(report, { basePath: "/mexico-product-radar" });
  expect(html).toContain('<img src="https://example.com/product.jpg"');
  expect(html).toContain("当前暂无可验证视频");
  expect(html).toContain('href="https://www.youtube.com/results?search_query=product"');
  expect(html).not.toContain("<video");
});

it("plays a local FastMoss video with the static base path and escaped context", () => {
  const report = makeReport({
    media: [{
      type: "video",
      title: "演示 <灯具>",
      url: "/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4",
      tiktokUrl: "https://www.tiktok.com/@seller/video/7523456789012345678",
      thumbnailUrl: "https://cdn.example.com/poster.jpg?size=1&crop=<portrait>",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/123?label=<source>&mode=\"full\"",
      author: "达人 <A>",
      durationSeconds: 18,
      plays: 123456,
      sales: 212,
      publishedAt: "2026-06-13",
      note: "场景 <真实> & 可核验",
      accessState: "available",
      direct: true,
    }],
  });

  const html = renderRecommendation(report, { basePath: "/mexico-product-radar" });
  expect(html).toContain('<article class="media-video">');
  expect(html).toContain('<video controls preload="metadata" playsinline poster="https://cdn.example.com/poster.jpg?size=1&amp;crop=&lt;portrait&gt;">');
  expect(html).toContain('<source src="/mexico-product-radar/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4" type="video/mp4">');
  expect(html).not.toContain("/player/v1/");
  expect(html).toContain("当前浏览器无法播放该视频。");
  expect(html).toContain("演示 &lt;灯具&gt;");
  expect(html).toContain("达人 &lt;A&gt;");
  expect(html).toContain("18 秒");
  expect(html).toContain("发布 2026-06-13");
  expect(html).toContain("播放量 123,456");
  expect(html).toContain("带货销量 212");
  expect(html).toContain("场景 &lt;真实&gt; &amp; 可核验");
  expect(html).toContain('href="https://www.fastmoss.com/zh/media-source/video/123?label=&lt;source&gt;&amp;mode=&quot;full&quot;"');
  expect(html).toContain("查看 FastMoss 来源");
  expect(html).not.toContain("autoplay");
});

it("embeds a verified TikTok video in the static site without autoplay", () => {
  const report = makeReport({
    media: [{
      type: "video",
      title: "FastMoss reference video",
      url: "https://www.tiktok.com/@seller/video/7523456789012345678",
      tiktokUrl: "https://www.tiktok.com/@seller/video/7523456789012345678",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/123",
      accessState: "available",
      direct: true,
      checkedAt: "2026-07-20T10:00:00.000Z",
      sourceTitle: "FastMoss",
    }],
  });

  const html = renderRecommendation(report, { basePath: "/mexico-product-radar" });
  expect(html).toContain('src="https://www.tiktok.com/player/v1/7523456789012345678?autoplay=0&amp;controls=1&amp;rel=0"');
  expect(html).toContain("allowfullscreen");
  expect(html).not.toContain("autoplay=1");
});
