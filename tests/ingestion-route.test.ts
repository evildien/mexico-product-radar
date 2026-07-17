import { describe, expect, it } from "vitest";
import { createIngestionHandler } from "../app/lib/ingestion";
import { makeReport } from "./fixtures/report";

function writableDb() {
  const prepared = {
          bind: () => prepared,
    first: async () => null,
    all: async () => ({ results: [] }),
    run: async () => ({ success: true }),
  };
  return {
    prepare: () => prepared,
  };
}

describe("recommendation ingestion", () => {
  it("rejects requests without the bearer token", async () => {
    const POST = createIngestionHandler({
      db: { prepare: () => { throw new Error("database should not be called"); } },
      ingestToken: "secret-token",
      publicOrigin: "https://example.com",
    });
    const response = await POST(new Request("https://example.com/api/recommendations", {
      method: "POST",
      body: "{}",
    }));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ code: "UNAUTHORIZED", error: "写入凭证无效" });
  });

  it("reports a successful save when Feishu is not configured", async () => {
    const report = makeReport({ slug: "ingestion-without-feishu" });
    const POST = createIngestionHandler({
      db: writableDb(),
      ingestToken: "secret-token",
      publicOrigin: "https://example.com",
    });
    const response = await POST(new Request("https://example.com/api/recommendations", {
      method: "POST",
      headers: { authorization: "Bearer secret-token", "content-type": "application/json" },
      body: JSON.stringify(report),
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ slug: report.slug, feishu: "skipped" });
  });
});
