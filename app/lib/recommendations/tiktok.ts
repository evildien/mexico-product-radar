const TIKTOK_VIDEO_PATH = /^\/@[^/]+\/video\/(\d+)\/?$/;

export function tiktokVideoId(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "www.tiktok.com") return null;
    return url.pathname.match(TIKTOK_VIDEO_PATH)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function tiktokEmbedUrl(value: string | undefined): string | null {
  const id = tiktokVideoId(value);
  return id ? `https://www.tiktok.com/player/v1/${id}?autoplay=0&controls=1&rel=0` : null;
}
