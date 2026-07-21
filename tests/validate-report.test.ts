import { describe, expect, it } from "vitest";
import { validateReport } from "../app/lib/recommendations/validate";
import { makeReport } from "./fixtures/report";

describe("validateReport", () => {
  it("accepts a verified TikTok video URL", () => {
    const report = makeReport({
      media: [{
        type: "video",
        title: "FastMoss reference video",
        url: "https://www.tiktok.com/@seller/video/7523456789012345678",
        tiktokUrl: "https://www.tiktok.com/@seller/video/7523456789012345678",
        sourceUrl: "https://www.fastmoss.com/media-source/video/123",
        accessState: "available",
        direct: true,
        checkedAt: "2026-07-20T10:00:00.000Z",
        sourceTitle: "FastMoss",
      }],
    });

    expect(() => validateReport(report)).not.toThrow();
  });

  it.each([
    "https://www.fastmoss.com/media-source/video/",
    "https://www.fastmoss.com/media-source/video/123/anything",
  ])("rejects an invalid FastMoss video source path: %s", (sourceUrl) => {
    const report = makeReport({
      media: [{
        type: "video",
        title: "Invalid FastMoss video",
        url: "https://www.tiktok.com/@seller/video/7523456789012345678",
        tiktokUrl: "https://www.tiktok.com/@seller/video/7523456789012345678",
        sourceUrl,
      }],
    });

    expect(() => validateReport(report)).toThrow(/FastMoss/);
  });

  it.each([
    "https://evil.example/@seller/video/7523456789012345678",
    "https://www.tiktok.com/@seller/video/not-a-number",
    "https://www.tiktok.com/player/v1/7523456789012345678",
  ])("rejects an unsafe TikTok embed source: %s", (tiktokUrl) => {
    const report = makeReport({
      media: [{
        type: "video",
        title: "Unsafe TikTok video",
        url: tiktokUrl,
        tiktokUrl,
      }],
    });

    expect(() => validateReport(report)).toThrow(/TikTok/);
  });

  it("accepts a complete report", () => {
    expect(validateReport(makeReport()).slug).toBe("mini-thermal-printer");
  });

  it("rejects text damaged into repeated question marks", () => {
    const report = makeReport();
    report.product.zh = "Wi-Fi ????????????+???";

    expect(() => validateReport(report)).toThrow(/中文产品名.*乱码/);
  });

  it("rejects a source without a capture date", () => {
    const report = makeReport({
      sources: [{ title: "来源", url: "https://example.com", capturedAt: "" }],
    });
    expect(() => validateReport(report)).toThrow(/来源.*日期/);
  });

  it("rejects non-https media URLs", () => {
    const report = makeReport({
      media: [{ type: "image", title: "危险链接", url: "javascript:alert(1)" }],
    });
    expect(() => validateReport(report)).toThrow(/HTTPS/);
  });

  it("accepts an audited local FastMoss video", () => {
    const report = makeReport({
      media: [{
        type: "video",
        title: "Mini thermal printer",
        url: "/media/fastmoss-videos/2026-07-13/mini-thermal-printer.mp4",
        thumbnailUrl: "https://cdn.example.com/rechargeable-pir-light.jpg",
        sourceUrl: "https://www.fastmoss.com/zh/media-source/video/123456",
        author: "FastMoss creator",
        durationSeconds: 10,
        plays: 77900,
        sales: 212,
        salesAmountMxn: 13600,
        publishedAt: "2026-06-13",
        accessState: "available",
        direct: true,
        checkedAt: "2026-07-17T08:00:00.000Z",
        sourceTitle: "FastMoss 视频详情",
      }],
    });

    expect(() => validateReport(report)).not.toThrow();
  });

  it.each([
    ["missing source URL", "/media/fastmoss-videos/2026-07-13/mini-thermal-printer.mp4", undefined],
    ["wrong report date", "/media/fastmoss-videos/2026-07-12/mini-thermal-printer.mp4", "https://www.fastmoss.com/zh/media-source/video/1"],
    ["wrong product slug", "/media/fastmoss-videos/2026-07-13/other-product.mp4", "https://www.fastmoss.com/zh/media-source/video/1"],
  ])("rejects a local FastMoss video with %s", (_case, url, sourceUrl) => {
    const report = makeReport({
      media: [{
        type: "video",
        title: "Unbound local video",
        url,
        ...(sourceUrl ? { sourceUrl } : {}),
      }],
    });

    expect(() => validateReport(report)).toThrow(/FastMoss/);
  });

  it.each([
    "/media/fastmoss-videos/../../secret.mp4",
    "/uploads/video.mp4",
    "/media/fastmoss-videos/2026-07-17/video.webm",
  ])("rejects a non-whitelisted local media path: %s", (url) => {
    const report = makeReport({
      media: [{ type: "video", title: "Unsafe local video", url }],
    });

    expect(() => validateReport(report)).toThrow();
  });

  it("rejects a FastMoss source URL hosted elsewhere", () => {
    const report = makeReport({
      media: [{
        type: "video",
        title: "Spoofed FastMoss video",
        url: "/media/fastmoss-videos/2026-07-17/video.mp4",
        sourceUrl: "https://example.com/zh/media-source/video/1",
      }],
    });

    expect(() => validateReport(report)).toThrow(/FastMoss/);
  });

  it.each(["durationSeconds", "plays", "sales", "salesAmountMxn"] as const)(
    "rejects a negative FastMoss video metric: %s",
    (field) => {
      const report = makeReport({
        media: [{
          type: "video",
          title: "FastMoss video",
          url: "/media/fastmoss-videos/2026-07-17/video.mp4",
          [field]: -1,
        }],
      });

      expect(() => validateReport(report)).toThrow();
    },
  );

  it.each([
    ["empty author", { author: "" }],
    ["invalid publication date", { publishedAt: "2026/06/13" }],
  ])("rejects invalid FastMoss video metadata: %s", (_name, metadata) => {
    const report = makeReport({
      media: [{
        type: "video",
        title: "FastMoss video",
        url: "/media/fastmoss-videos/2026-07-17/video.mp4",
        ...metadata,
      }],
    });

    expect(() => validateReport(report)).toThrow();
  });

  it("requires at least two trend signals", () => {
    const report = makeReport({
      trend: { ...makeReport().trend, evidence: [makeReport().trend.evidence[0]] },
    });
    expect(() => validateReport(report)).toThrow(/两条趋势证据/);
  });

  it("keeps legacy reports without monthly revenue estimates valid", () => {
    const report = makeReport();
    expect(() => validateReport(report)).not.toThrow();
  });

  it.each([
    ["negative units", { estimatedMonthlyUnitsMin: -1 }, /月销量/],
    ["reversed bounds", { estimatedMonthlyUnitsMin: 121, estimatedMonthlyUnitsMax: 120 }, /上下限/],
    ["zero exchange rate", { mxnPerUsd: 0 }, /汇率/],
    ["unsafe product URL", { sourceProductUrl: "http://example.test/product" }, /HTTPS/],
  ])("rejects invalid monthly revenue evidence: %s", (_name, overrides, error) => {
    const report = makeReport() as ReturnType<typeof makeReport> & { monthlyRevenueEstimate: Record<string, unknown> };
    report.monthlyRevenueEstimate = {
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
      ...overrides,
    };
    expect(() => validateReport(report)).toThrow(error);
  });

  it("requires an unavailable reason instead of a fabricated amount", () => {
    const report = makeReport();
    Object.assign(report, { monthlyRevenueEstimate: { status: "unavailable", unavailableReason: "" } });
    expect(() => validateReport(report)).toThrow(/无法估算原因/);
  });

  it("rejects malformed FastMoss evidence on an external report", () => {
    const report = makeReport();
    Object.assign(report, { fastMossValidation: {
      checkedAt: "2026-07-17T08:00:00.000Z",
      verdict: "recommend",
      reason: "测试非法销量类型",
      sales7dTotal: "350",
      topSales7d: 292,
      matchedCount: 2,
    } });

    expect(() => validateReport(report)).toThrow(/FastMoss 近7日销量/);
  });
});
