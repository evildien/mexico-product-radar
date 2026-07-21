import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FastMossApiError,
  listFastMossProductVideos,
  searchFastMossProducts,
} from "../scripts/fastmoss-api";

const API_KEY = "test-secret-key";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const product = {
  product_id: "1729384756",
  title: "USB-C rechargeable light",
  region: "MX",
  cover: "https://s.500fd.com/product/light.webp",
  category: {
    l1: { id: 1, name: "Home" },
    l2: { id: 2, name: "Lighting" },
  },
  commission_rate: "12.5%",
  price: "MX$299.90",
  day7_units_sold: 350,
  day7_gmv: 104965,
  total_units_sold: 1200,
  total_gmv: 359880,
  creator_count: 42,
  shop: { seller_id: "shop-88", name: "MX Lighting" },
};

const video = {
  product_id: "1729384756",
  video_id: "video-99",
  uid: "creator-7",
  seller_id: "shop-88",
  is_ad: 0,
  comment_count: 14,
  digg_count: 701,
  play_count: 77900,
  share_count: 55,
  create_time: 1783900800,
  units_sold: 212,
  gmv: 63578.8,
  region: "MX",
  video: {
    video_desc: "Motion sensor light demo",
    cover: "https://s.500fd.com/video/light.webp",
    duration: 10,
    fastmoss_url: "https://www.fastmoss.com/zh/media-source/video/video-99",
    tiktok_url: "https://www.tiktok.com/@creator/video/99",
    uid: "creator-7",
    create_time: 1783900800,
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.FASTMOSS_API_KEY;
});

describe("searchFastMossProducts", () => {
  it("uses the lower bound when FastMoss returns an MXN price range", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({
      code: 0,
      data: { list: [{ ...product, price: "MX$68.00  - 103.00" }], total: 1 },
    })));

    await expect(searchFastMossProducts("sensor light", API_KEY))
      .resolves.toMatchObject([{ priceMxn: 68 }]);
  });

  it("rejects an inverted FastMoss price range", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({
      code: 0,
      data: { list: [{ ...product, price: "MX$103.00 - 68.00" }], total: 1 },
    })));

    await expect(searchFastMossProducts("sensor light", API_KEY))
      .rejects.toThrow(/price/);
  });

  it("sends the documented Mexico search request and maps products", async () => {
    const fetchMock = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>(
      async () => response({ code: 0, data: { list: [product], total: 1 } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchFastMossProducts("sensor light", API_KEY)).resolves.toEqual([{
      productId: "1729384756",
      title: "USB-C rechargeable light",
      region: "MX",
      coverUrl: "https://s.500fd.com/product/light.webp",
      categories: ["Home", "Lighting"],
      commissionRate: 12.5,
      priceMxn: 299.9,
      sales7d: 350,
      gmv7dMxn: 104965,
      totalSales: 1200,
      totalGmvMxn: 359880,
      relatedCreators: 42,
      shop: { sellerId: "shop-88", name: "MX Lighting" },
    }]);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openapi.fastmoss.com/product/v1/search");
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      keywords: "sensor light",
      filter: { region: "MX" },
      orderby: [{ field: "day7_units_sold", order: "desc" }],
      page: 1,
      pagesize: 10,
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("uses FASTMOSS_API_KEY and accepts a successful empty list", async () => {
    process.env.FASTMOSS_API_KEY = API_KEY;
    const fetchMock = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>(
      async () => response({ code: 0, data: { list: [], total: 0 } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchFastMossProducts("empty")).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: `Bearer ${API_KEY}` });
  });
});

describe("listFastMossProductVideos", () => {
  it("accepts a video with an omitted description", async () => {
    const videoWithoutDescription = { ...video, video: { ...video.video, video_desc: undefined } };
    vi.stubGlobal("fetch", vi.fn(async () => response({
      code: 0,
      data: { list: [videoWithoutDescription], total: 1 },
    })));

    await expect(listFastMossProductVideos("1729384756", API_KEY))
      .resolves.toMatchObject([{ description: "" }]);
  });

  it("uses the project market when FastMoss omits the video region", async () => {
    const videoWithoutRegion = { ...video } as Partial<typeof video>;
    delete videoWithoutRegion.region;
    vi.stubGlobal("fetch", vi.fn(async () => response({
      code: 0,
      data: { list: [videoWithoutRegion], total: 1 },
    })));

    await expect(listFastMossProductVideos("1729384756", API_KEY))
      .resolves.toMatchObject([{ region: "MX" }]);
  });

  it("sends the documented product filter and maps related videos", async () => {
    const fetchMock = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>(
      async () => response({ code: 0, data: { list: [video], total: 1 } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listFastMossProductVideos("1729384756", API_KEY)).resolves.toEqual([{
      productId: "1729384756",
      videoId: "video-99",
      creatorId: "creator-7",
      sellerId: "shop-88",
      isAd: false,
      commentCount: 14,
      diggCount: 701,
      playCount: 77900,
      shareCount: 55,
      createdAt: 1783900800,
      sales: 212,
      gmvMxn: 63578.8,
      region: "MX",
      description: "Motion sensor light demo",
      coverUrl: "https://s.500fd.com/video/light.webp",
      durationSeconds: 10,
      fastMossUrl: "https://www.fastmoss.com/zh/media-source/video/video-99",
      tikTokUrl: "https://www.tiktok.com/@creator/video/99",
    }]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openapi.fastmoss.com/product/v1/videoList");
    expect(JSON.parse(String(init?.body))).toEqual({
      filter: { product_id: "1729384756" },
      orderby: { field: "units_sold", order: "desc" },
      page: 1,
      pagesize: 10,
    });
  });

  it("uses create_date when create_time is absent", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({
      code: 0,
      data: { list: [{ ...video, create_time: undefined, create_date: "2026-07-13" }], total: 1 },
    })));

    await expect(listFastMossProductVideos("1729384756", API_KEY))
      .resolves.toMatchObject([{ createdAt: "2026-07-13" }]);
  });
});

describe("FastMoss API boundary safety", () => {
  it.each([
    [401, "authentication failed"],
    [403, "authentication failed"],
    [429, "quota exceeded"],
    [500, "request failed"],
  ])("returns a safe error for HTTP %s", async (status, message) => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ message: `server echoed ${API_KEY}` }, status)));

    const error = await searchFastMossProducts("light", API_KEY).catch((caught) => caught);
    expect(error).toBeInstanceOf(FastMossApiError);
    expect(error.message).toContain(message);
    expect(error.message).not.toContain(API_KEY);
    expect(error.message).not.toContain("Authorization");
  });

  it("sanitizes invalid JSON, network errors, and API business errors", async () => {
    const cases = [
      vi.fn(async () => new Response("not json", { status: 200 })),
      vi.fn(async () => { throw new Error(`network failed with ${API_KEY}`); }),
      vi.fn(async () => response({ code: 123, msg: `bad ${API_KEY}`, data: null })),
    ];

    for (const fetchMock of cases) {
      vi.stubGlobal("fetch", fetchMock);
      const error = await searchFastMossProducts("light", API_KEY).catch((caught) => caught);
      expect(error).toBeInstanceOf(FastMossApiError);
      expect(error.message).not.toContain(API_KEY);
    }
  });

  it("rejects missing keys and invalid caller input without making a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchFastMossProducts("light", "")).rejects.toThrow("API key is not configured");
    await expect(searchFastMossProducts("   ", API_KEY)).rejects.toThrow("search keywords are invalid");
    await expect(listFastMossProductVideos("bad id!", API_KEY)).rejects.toThrow("product ID is invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...product, day7_units_sold: -1 }, "non-negative"],
    [{ ...product, product_id: "" }, "product"],
    [{ ...product, cover: "https://evil.example/cover.webp" }, "URL"],
    [{ ...product, price: "not money" }, "number"],
  ])("rejects malformed product fields", async (invalidProduct, message) => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ code: 0, data: { list: [invalidProduct], total: 1 } })));
    await expect(searchFastMossProducts("light", API_KEY)).rejects.toThrow(message);
  });

  it.each([
    [{ ...video, video_id: "" }, "video"],
    [{ ...video, play_count: -1 }, "non-negative"],
    [{ ...video, video: { ...video.video, fastmoss_url: "https://evil.example/video/99" } }, "URL"],
    [{ ...video, video: { ...video.video, tiktok_url: "http://www.tiktok.com/@creator/video/99" } }, "URL"],
  ])("rejects malformed video fields", async (invalidVideo, message) => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ code: 0, data: { list: [invalidVideo], total: 1 } })));
    await expect(listFastMossProductVideos("1729384756", API_KEY)).rejects.toThrow(message);
  });

  it("rejects malformed response envelopes", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ code: 0, data: { list: "not-an-array" } })));
    await expect(searchFastMossProducts("light", API_KEY)).rejects.toThrow("response structure is invalid");
  });
});
