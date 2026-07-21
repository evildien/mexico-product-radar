import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { FastMossProductMatch } from "../scripts/validate-fastmoss";
import { generateIntelligence } from "../app/lib/intelligence/generate";

const validMatch: FastMossProductMatch = {
  productId: "prod-1",
  title: "Mini impresora termica portatil",
  priceMxn: 278,
  rating: 4.8,
  creatorOrderRate: 12,
  sales7d: 52,
  gmv7dMxn: 14_456,
  totalSales: 227,
  totalGmvMxn: 63_106,
  relatedCreators: 16,
  storeName: "Top Finds",
  storeUrl: "https://www.fastmoss.com/zh/shop-marketing/detail/test",
  productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/test",
};

const validChatResponse = {
  choices: [{ message: { content: "这是一条基于数据的平台专项分析建议文本，长度在150到250字之间，涵盖墨西哥市场本地化需求、定价策略、达人合作机会以及近期的市场增长信号。" } }],
  usage: { total_tokens: 42, prompt_tokens: 30, completion_tokens: 12 },
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("intelligence generation", () => {
  it("returns null when API key is missing", async () => {
    vi.stubEnv("APIBEST_API_KEY", "");
    const result = await generateIntelligence(validMatch, "tiktok-mx");
    expect(result).toBeNull();
  });

  it("returns text for a valid API response", async () => {
    vi.stubEnv("APIBEST_API_KEY", "test-api-key");
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => validChatResponse,
    } as Response);

    const result = await generateIntelligence(validMatch, "tiktok-mx");
    expect(result).not.toBeNull();
    expect(result!.platform).toBe("tiktok-mx");
    expect(result!.text).toContain("平台专项分析");
    expect(result!.tokensUsed).toBe(42);
  });

  it("returns null on 4xx without retry", async () => {
    vi.stubEnv("APIBEST_API_KEY", "test-api-key");
    let callCount = 0;
    vi.mocked(fetch).mockImplementation(async () => {
      callCount++;
      return { ok: false, status: 401, json: async () => ({}) } as Response;
    });

    const result = await generateIntelligence(validMatch, "mercado-libre-mx");
    expect(result).toBeNull();
    expect(callCount).toBe(1);
  });

  it("retries once on 5xx then returns null", async () => {
    vi.stubEnv("APIBEST_API_KEY", "test-api-key");
    let callCount = 0;
    vi.mocked(fetch).mockImplementation(async () => {
      callCount++;
      return { ok: false, status: 500, json: async () => ({}) } as Response;
    });

    const result = await generateIntelligence(validMatch, "tiktok-mx");
    expect(result).toBeNull();
    expect(callCount).toBe(2);
  });

  it("returns null on timeout after single retry", async () => {
    vi.stubEnv("APIBEST_API_KEY", "test-api-key");
    let callCount = 0;
    vi.mocked(fetch).mockImplementation(async () => {
      callCount++;
      const err = new DOMException("The operation was aborted", "TimeoutError");
      throw err;
    });

    const result = await generateIntelligence(validMatch, "tiktok-mx");
    expect(result).toBeNull();
    expect(callCount).toBe(2);
  });
});
