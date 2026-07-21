const API_ROOT = "https://openapi.fastmoss.com";
const REQUEST_TIMEOUT_MS = 15_000;

export class FastMossApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FastMossApiError";
  }
}

export interface FastMossApiProduct {
  productId: string;
  title: string;
  region: string;
  coverUrl?: string;
  categories: string[];
  commissionRate: number;
  priceMxn: number;
  sales7d: number;
  gmv7dMxn: number;
  totalSales: number;
  totalGmvMxn: number;
  relatedCreators: number;
  shop: { sellerId: string; name: string };
}

export interface FastMossApiVideo {
  productId: string;
  videoId: string;
  creatorId: string;
  sellerId: string;
  isAd: boolean;
  commentCount: number;
  diggCount: number;
  playCount: number;
  shareCount: number;
  createdAt: number | string;
  sales: number;
  gmvMxn: number;
  region: string;
  description: string;
  coverUrl: string;
  durationSeconds: number;
  fastMossUrl: string;
  tikTokUrl: string;
}

type JsonRecord = Record<string, unknown>;

function record(value: unknown, label: string): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new FastMossApiError(`FastMoss ${label} is invalid`);
  }
  return value as JsonRecord;
}

function text(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new FastMossApiError(`FastMoss ${label} is invalid`);
  }
  return value.trim();
}

function id(value: unknown, label: string): string {
  const parsed = typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? String(value)
    : text(value, label);
  if (!/^[A-Za-z0-9_-]+$/.test(parsed)) {
    throw new FastMossApiError(`FastMoss ${label} is invalid`);
  }
  return parsed;
}

function nonNegative(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new FastMossApiError(`FastMoss ${label} must be a number`);
  }
  if (value < 0) throw new FastMossApiError(`FastMoss ${label} must be non-negative`);
  return value;
}

function money(value: unknown, label: string): number {
  if (typeof value === "number") return nonNegative(value, label);
  if (typeof value !== "string") throw new FastMossApiError(`FastMoss ${label} must be a number`);
  const normalized = value.trim().replace(/^(?:MX\$|MXN)\s*/i, "").replace(/\s*MXN$/i, "");
  const range = normalized.match(/^(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s*-\s*(\d+(?:,\d{3})*(?:\.\d+)?))?$/);
  if (!range) {
    throw new FastMossApiError(`FastMoss ${label} must be a number`);
  }
  const lowerBound = nonNegative(Number(range[1].replaceAll(",", "")), label);
  const upperBound = range[2] === undefined ? null : nonNegative(Number(range[2].replaceAll(",", "")), label);
  if (upperBound !== null && upperBound < lowerBound) {
    throw new FastMossApiError(`FastMoss ${label} range is invalid`);
  }
  return lowerBound;
}

function percentage(value: unknown): number {
  if (typeof value === "number") return nonNegative(value, "commission rate");
  if (typeof value !== "string" || !/^\d+(?:\.\d+)?%$/.test(value.trim())) {
    throw new FastMossApiError("FastMoss commission rate must be a number");
  }
  return nonNegative(Number(value.trim().slice(0, -1)), "commission rate");
}

function httpsUrl(value: unknown, label: string, domains: string[]): string {
  const raw = text(value, `${label} URL`);
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new FastMossApiError(`FastMoss ${label} URL is invalid`);
  }
  const allowed = domains.some((domain) => parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`));
  if (parsed.protocol !== "https:" || !allowed || parsed.username || parsed.password) {
    throw new FastMossApiError(`FastMoss ${label} URL is invalid`);
  }
  return parsed.toString();
}

function categories(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => text(item, "category"));
  const category = record(value, "category");
  const names = ["l1", "l2", "l3"]
    .filter((level) => category[level] !== undefined)
    .map((level) => text(record(category[level], "category level").name, "category name"));
  if (!names.length) throw new FastMossApiError("FastMoss category is invalid");
  return names;
}

function envelope(payload: unknown): unknown[] {
  const root = record(payload, "response structure");
  if (root.code !== 0) throw new FastMossApiError("FastMoss API returned an application error");
  const data = record(root.data, "response structure");
  if (!Array.isArray(data.list)) throw new FastMossApiError("FastMoss response structure is invalid");
  return data.list;
}

function key(explicit?: string): string {
  const value = explicit ?? process.env.FASTMOSS_API_KEY;
  if (!value?.trim()) throw new FastMossApiError("FastMoss API key is not configured");
  return value.trim();
}

async function post(path: string, body: JsonRecord, apiKey?: string): Promise<unknown[]> {
  const authorization = `Bearer ${key(apiKey)}`;
  let response: Response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new FastMossApiError("FastMoss API network request failed");
  }

  if (response.status === 401 || response.status === 403) {
    throw new FastMossApiError("FastMoss API authentication failed");
  }
  if (response.status === 429) throw new FastMossApiError("FastMoss API quota exceeded");
  if (!response.ok) throw new FastMossApiError("FastMoss API request failed");

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new FastMossApiError("FastMoss API returned invalid JSON");
  }
  return envelope(payload);
}

function mapProduct(value: unknown): FastMossApiProduct {
  const item = record(value, "product");
  const shop = record(item.shop, "product shop");
  const region = text(item.region, "product region");
  if (!/^[A-Z]{2}$/.test(region)) throw new FastMossApiError("FastMoss product region is invalid");

  return {
    productId: id(item.product_id, "product ID"),
    title: text(item.title, "product title"),
    region,
    ...(item.cover === undefined || item.cover === "" ? {} : {
      coverUrl: httpsUrl(item.cover, "product cover", ["500fd.com", "tiktokcdn.com", "tiktokcdn-eu.com"]),
    }),
    categories: categories(item.category),
    commissionRate: percentage(item.commission_rate),
    priceMxn: money(item.price, "product price"),
    sales7d: nonNegative(item.day7_units_sold, "7-day sales"),
    gmv7dMxn: nonNegative(item.day7_gmv, "7-day GMV"),
    totalSales: nonNegative(item.total_units_sold, "total sales"),
    totalGmvMxn: nonNegative(item.total_gmv, "total GMV"),
    relatedCreators: nonNegative(item.creator_count, "creator count"),
    shop: {
      sellerId: id(shop.seller_id, "seller ID"),
      name: text(shop.name, "shop name"),
    },
  };
}

function mapVideo(value: unknown): FastMossApiVideo {
  const item = record(value, "video");
  const details = record(item.video, "video details");
  const region = item.region === undefined || item.region === "" ? "MX" : text(item.region, "video region");
  if (!/^[A-Z]{2}$/.test(region)) throw new FastMossApiError("FastMoss video region is invalid");
  const isAd = item.is_ad;
  if (isAd !== 0 && isAd !== 1) throw new FastMossApiError("FastMoss video ad flag is invalid");
  const createdAt = item.create_time ?? item.create_date ?? details.create_time;
  if (!(typeof createdAt === "number" && Number.isFinite(createdAt) && createdAt >= 0)
    && !(typeof createdAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(createdAt))) {
    throw new FastMossApiError("FastMoss video creation time is invalid");
  }

  return {
    productId: id(item.product_id, "product ID"),
    videoId: id(item.video_id, "video ID"),
    creatorId: id(item.uid ?? details.uid, "creator ID"),
    sellerId: id(item.seller_id, "seller ID"),
    isAd: isAd === 1,
    commentCount: nonNegative(item.comment_count, "comment count"),
    diggCount: nonNegative(item.digg_count, "digg count"),
    playCount: nonNegative(item.play_count, "play count"),
    shareCount: nonNegative(item.share_count, "share count"),
    createdAt,
    sales: nonNegative(item.units_sold, "video sales"),
    gmvMxn: nonNegative(item.gmv, "video GMV"),
    region,
    description: typeof details.video_desc === "string"
      ? details.video_desc.trim()
      : details.video_desc == null ? "" : text(details.video_desc, "video description"),
    coverUrl: httpsUrl(details.cover, "video cover", ["500fd.com", "tiktokcdn.com", "tiktokcdn-eu.com"]),
    durationSeconds: nonNegative(details.duration, "video duration"),
    fastMossUrl: httpsUrl(details.fastmoss_url, "video source", ["fastmoss.com"]),
    tikTokUrl: httpsUrl(details.tiktok_url, "TikTok source", ["tiktok.com"]),
  };
}

export async function searchFastMossProducts(keywords: string, apiKey?: string): Promise<FastMossApiProduct[]> {
  const query = keywords.trim();
  if (!query || query.length > 200) throw new FastMossApiError("FastMoss search keywords are invalid");
  return (await post("/product/v1/search", {
    keywords: query,
    filter: { region: "MX" },
    orderby: [{ field: "day7_units_sold", order: "desc" }],
    page: 1,
    pagesize: 10,
  }, apiKey)).map(mapProduct);
}

export async function listFastMossProductVideos(productId: string, apiKey?: string): Promise<FastMossApiVideo[]> {
  const safeProductId = id(productId, "product ID");
  return (await post("/product/v1/videoList", {
    filter: { product_id: safeProductId },
    orderby: { field: "units_sold", order: "desc" },
    page: 1,
    pagesize: 10,
  }, apiKey)).map(mapVideo);
}
