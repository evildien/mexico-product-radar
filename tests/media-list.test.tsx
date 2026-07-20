import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MediaList } from "../app/components/media-list";

describe("MediaList", () => {
  it("embeds an available TikTok reference video without autoplay", () => {
    const html = renderToStaticMarkup(<MediaList media={[{
      type: "video",
      title: "FastMoss reference video",
      url: "https://www.tiktok.com/@seller/video/7523456789012345678",
      tiktokUrl: "https://www.tiktok.com/@seller/video/7523456789012345678",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/123",
      accessState: "available",
      direct: true,
      checkedAt: "2026-07-20T10:00:00.000Z",
      sourceTitle: "FastMoss",
    }]} />);

    expect(html).toContain('src="https://www.tiktok.com/player/v1/7523456789012345678?autoplay=0&amp;controls=1&amp;rel=0"');
    expect(html).toContain('allowFullScreen=""');
    expect(html).not.toContain("autoplay=1");
    expect(html).toContain("查看 FastMoss 来源");
  });

  it("plays an available local FastMoss video with its business context", () => {
    const html = renderToStaticMarkup(<MediaList media={[{
      type: "video",
      title: "感应灯演示",
      url: "/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4",
      tiktokUrl: "https://www.tiktok.com/@seller/video/7523456789012345678",
      thumbnailUrl: "https://cdn.example.com/poster.jpg",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/123",
      author: "FastMoss 达人",
      durationSeconds: 18,
      plays: 123456,
      sales: 212,
      publishedAt: "2026-06-13",
      note: "验证真实使用场景",
      accessState: "available",
      direct: true,
    }]} />);

    expect(html).toContain('<article class="media-video">');
    expect(html).toContain('<video controls="" preload="metadata" playsInline="" poster="https://cdn.example.com/poster.jpg">');
    expect(html).toContain('<source src="/media/fastmoss-videos/2026-07-18/rechargeable-pir-light.mp4" type="video/mp4"/>');
    expect(html).not.toContain("/player/v1/");
    expect(html).toContain("当前浏览器无法播放该视频。");
    expect(html).toContain("感应灯演示");
    expect(html).toContain("FastMoss 达人");
    expect(html).toContain("18 秒");
    expect(html).toContain("发布 2026-06-13");
    expect(html).toContain("播放量 123,456");
    expect(html).toContain("带货销量 212");
    expect(html).toContain("验证真实使用场景");
    expect(html).toContain("查看 FastMoss 来源");
    expect(html).not.toContain("autoplay");
  });

  it("explains an unavailable video and links its HTTPS source without a player", () => {
    const html = renderToStaticMarkup(<MediaList media={[{
      type: "video",
      title: "待验证视频",
      url: "https://www.fastmoss.com/zh/media-source/video/456",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/456",
      thumbnailUrl: "https://cdn.example.com/unavailable.jpg",
      note: "本地文件尚未通过校验",
      accessState: "unverified",
      direct: false,
    }]} />);

    expect(html).toContain("当前暂无可验证视频");
    expect(html).toContain("本地文件尚未通过校验");
    expect(html).toContain('src="https://cdn.example.com/unavailable.jpg"');
    expect(html).toContain('href="https://www.fastmoss.com/zh/media-source/video/456"');
    expect(html).toContain("查看 FastMoss 来源");
    expect(html).not.toContain("<video");
  });
});
