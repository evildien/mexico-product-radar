import type { MediaLink } from "../lib/recommendations/types";
import { tiktokEmbedUrl } from "../lib/recommendations/tiktok";

const LOCAL_FASTMOSS_VIDEO = /^\/media\/fastmoss-videos\/\d{4}-\d{2}-\d{2}\/[a-z0-9]+(?:-[a-z0-9]+)*\.mp4$/;

function isHttpsUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function MediaList({ media }: { media: MediaLink[] }) {
  return <div className="media-list">{media.map((item) => {
    const usable = item.accessState === "available" && item.direct === true;
    if (item.type === "video" && usable && LOCAL_FASTMOSS_VIDEO.test(item.url)) {
      return <article className="media-video" key={item.url}>
        <video controls preload="metadata" playsInline poster={item.thumbnailUrl}>
          <source src={item.url} type="video/mp4" />
          当前浏览器无法播放该视频。
        </video>
        <div className="media-video__body">
          <strong>{item.title}</strong>
          {item.author && <small>作者：{item.author}</small>}
          {item.durationSeconds !== undefined && <small>时长：{item.durationSeconds} 秒</small>}
          {item.publishedAt && <small>发布 {item.publishedAt}</small>}
          {item.plays !== undefined && <small>播放量 {item.plays.toLocaleString("zh-CN")}</small>}
          {item.sales !== undefined && <small>带货销量 {item.sales.toLocaleString("zh-CN")}</small>}
          {item.note && <small>{item.note}</small>}
          {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer">查看 FastMoss 来源</a>}
        </div>
      </article>;
    }
    const embedUrl = usable ? tiktokEmbedUrl(item.tiktokUrl) : null;
    if (item.type === "video" && embedUrl) {
      return <article className="media-video" key={item.url}>
        <iframe
          className="media-video__player"
          src={embedUrl}
          title={item.title}
          loading="lazy"
          allow="fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <div className="media-video__body">
          <strong>{item.title}</strong>
          {item.note && <small>{item.note}</small>}
          {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer">查看 FastMoss 来源</a>}
        </div>
      </article>;
    }
    if (!usable || item.type === "video") {
      const sourceUrl = item.sourceUrl ?? item.url;
      const showSource = item.type === "video" && isHttpsUrl(sourceUrl);
      const sourceLabel = item.sourceUrl ? "查看 FastMoss 来源" : "查看视频来源";
      return <div className="media-unavailable" key={item.url}>
        {showSource && item.thumbnailUrl ? <img className="media-icon" src={item.thumbnailUrl} alt={item.title} loading="lazy" /> : <span className="media-icon">!</span>}
        <div className="media-video__body"><strong>{item.type === "video" ? "当前暂无可验证视频" : "当前暂无可验证图片"}</strong><small>{item.note ?? item.title}</small>{showSource && <a href={sourceUrl} target="_blank" rel="noreferrer">{sourceLabel}</a>}</div>
      </div>;
    }
    return <a className="media-card" key={item.url} href={item.url} target="_blank" rel="noreferrer">
      {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt={item.title} loading="lazy" /> : <span className="media-icon">▧</span>}
      <div><strong>{item.title}</strong><small>{item.note ?? "打开素材来源"}</small><small>{item.sourceTitle ?? "来源未记录"} · 最后核查：{item.checkedAt ?? "未记录"}</small></div><b>↗</b>
    </a>;
  })}</div>;
}
