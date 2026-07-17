import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { checkSource, writeAuditFile } from "../scripts/verify-sources";

describe("source verification", () => {
  it("marks a successful response as reachable", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("ok", { status: 200 }));
    await expect(checkSource({ url: "https://example.com", accessState: "available" }, fetchMock)).resolves.toMatchObject({
      status: "reachable",
      httpStatus: 200,
      expectedAccessState: "available",
    });
    expect(fetchMock).toHaveBeenCalledWith("https://example.com", expect.objectContaining({ method: "GET" }));
  });

  it("keeps blocked sources as audit failures without treating them as verified", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("blocked", { status: 403 }));
    await expect(checkSource({ url: "https://example.com/product", accessState: "blocked" }, fetchMock)).resolves.toMatchObject({
      status: "unreachable",
      httpStatus: 403,
      expectedAccessState: "blocked",
    });
  });

  it("records network errors instead of hiding them", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error("network down"));
    await expect(checkSource({ url: "https://example.com", accessState: "available" }, fetchMock)).resolves.toMatchObject({
      status: "unreachable",
      error: "network down",
    });
  });

  it("rejects HTTP 200 responses that end on an account verification page", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      url: "https://shop.example.com/account-verification?next=/product",
    } as Response);
    await expect(checkSource({ url: "https://shop.example.com/product", accessState: "available" }, fetchMock)).resolves.toMatchObject({
      status: "unreachable",
      failureClass: "redirect",
      finalUrl: "https://shop.example.com/account-verification?next=/product",
    });
  });

  it("writes a structured audit file and creates its parent directory", async () => {
    const root = await mkdtemp(join(tmpdir(), "source-verification-"));
    const outputPath = join(root, "nested", "latest.json");
    try {
      const result = await checkSource({ url: "https://example.com", accessState: "available" }, vi.fn<typeof fetch>().mockResolvedValue(new Response("ok")));
      await writeAuditFile([result], outputPath);
      const audit = JSON.parse(await readFile(outputPath, "utf8"));
      expect(audit.summary).toMatchObject({ total: 1, reachable: 1, unreachable: 0, availableFailures: 0 });
      expect(audit.results[0]).toMatchObject({ url: "https://example.com", status: "reachable" });
      expect(audit.checkedAt).toEqual(expect.any(String));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
