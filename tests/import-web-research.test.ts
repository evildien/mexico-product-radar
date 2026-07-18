import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildImportedWebResearch, importWebResearch, validateWebResearchPackage } from "../scripts/import-web-research";
import { makeReport } from "./fixtures/report";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))); });

function validPackage() {
  return { candidates: [{
    slug: "mini-thermal-printer",
    report: makeReport(),
    collectedBy: "codex-web",
    fastMossMatch: {
      query: "impresora termica portatil",
      requiredTitleGroups: [["impresora"], ["termica", "thermal"]],
      excludedTitleTerms: ["papel"],
    },
  }] };
}

function fastMossValidatedPackage() {
  const pkg = validPackage();
  Object.assign(pkg.candidates[0], {
    fastMossValidation: {
      source: "fastmoss",
      market: "MX",
      query: "impresora termica portatil",
      checkedAt: "2026-07-16T10:00:00.000Z",
      sourceUrl: "https://www.fastmoss.com/zh/e-commerce/search",
      verdict: "watch",
      reason: "已找到真实成交，但近7天销量尚未达到强推荐门槛。",
      sales7dTotal: 93,
      topSales7d: 52,
      matches: [],
    },
  });
  return pkg;
}

describe("import web research", () => {
  it("validates and builds an auditable package", () => {
    const result = buildImportedWebResearch(validateWebResearchPackage(validPackage()), "2026-07-16T01:00:00.000Z");
    expect(result.audit.candidateCount).toBe(1);
    expect(result.audit.sourceUrls.length).toBe(3);
    expect(result.candidates[0].report.sources[0]).toMatchObject({ accessState: "available", isEstimated: false });
  });

  it("preserves a FastMoss validation attached to a candidate", () => {
    const pkg = fastMossValidatedPackage();

    const result = buildImportedWebResearch(validateWebResearchPackage(pkg));
    expect(result.candidates[0].fastMossValidation).toMatchObject({ source: "fastmoss", verdict: "watch", sales7dTotal: 93 });
  });

  it("rejects more than one FastMoss video for a product", () => {
    const pkg = validPackage();
    const video = {
      type: "video" as const,
      title: "FastMoss 参考视频",
      url: "/media/fastmoss-videos/2026-07-13/mini-thermal-printer.mp4",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/one",
      accessState: "available" as const,
      direct: true,
      checkedAt: "2026-07-18T10:00:00.000Z",
      sourceTitle: "FastMoss",
    };
    pkg.candidates[0].report.media = [video, {
      ...video,
      url: "/media/fastmoss-videos/2026-07-13/mini-thermal-printer-copy.mp4",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/two",
    }];

    expect(() => validateWebResearchPackage(pkg)).toThrow("最多一条 FastMoss 视频");
  });

  it("rejects malformed FastMoss product rows", () => {
    const pkg = validPackage();
    Object.assign(pkg.candidates[0], {
      fastMossValidation: {
        source: "fastmoss",
        market: "MX",
        query: "impresora termica portatil",
        checkedAt: "2026-07-16T10:00:00.000Z",
        sourceUrl: "https://www.fastmoss.com/zh/e-commerce/search",
        verdict: "watch",
        reason: "test",
        sales7dTotal: 1,
        topSales7d: 1,
        matches: [{ title: "bad row", productUrl: "https://example.com/not-fastmoss" }],
      },
    });
    expect(() => validateWebResearchPackage(pkg)).toThrow("商品明细");
  });

  it("rejects FastMoss rows whose titles do not satisfy the candidate rules", () => {
    const pkg = validPackage();
    Object.assign(pkg.candidates[0], {
      fastMossValidation: {
        source: "fastmoss",
        market: "MX",
        query: "impresora termica portatil",
        checkedAt: "2026-07-16T10:00:00.000Z",
        sourceUrl: "https://www.fastmoss.com/zh/e-commerce/search",
        verdict: "watch",
        reason: "test",
        sales7dTotal: 1,
        topSales7d: 1,
        matches: [{
          title: "Paquete de papel térmico",
          productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/1735529017550472848",
          storeName: "Top Finds",
          storeUrl: "https://www.fastmoss.com/zh/shop-marketing/detail/7494467968709133968",
          priceMxn: 76,
          rating: 4.8,
          creatorOrderRate: 10,
          sales7d: 1,
          gmv7dMxn: 76,
          totalSales: 1,
          totalGmvMxn: 76,
          relatedCreators: 1,
        }],
      },
    });

    expect(() => validateWebResearchPackage(pkg)).toThrow("标题不符合匹配规则");
  });

  it("rejects missing source metadata and invalid reports", () => {
    const missingSource = validPackage();
    delete (missingSource.candidates[0].report.sources[0] as { isEstimated?: boolean }).isEstimated;
    expect(() => validateWebResearchPackage(missingSource)).toThrow("isEstimated");
    expect(() => validateWebResearchPackage({ candidates: [{ ...validPackage().candidates[0], report: {} }] })).toThrow();
  });

  it("rejects duplicate slugs", () => {
    const pkg = validPackage();
    pkg.candidates.push({ ...pkg.candidates[0] });
    expect(() => validateWebResearchPackage(pkg)).toThrow("重复 slug");
  });

  it("requires explicit FastMoss title matching rules", () => {
    const pkg = validPackage();
    delete (pkg.candidates[0] as { fastMossMatch?: unknown }).fastMossMatch;
    expect(() => validateWebResearchPackage(pkg)).toThrow("FastMoss 匹配规则");
  });

  it("rejects candidates that are not powered products", () => {
    const pkg = validPackage();
    pkg.candidates[0].report.electronics = {
      battery: "无电池。",
      charging: "无需充电。",
      chip: "无芯片或电子控制。",
    };

    expect(() => validateWebResearchPackage(pkg)).toThrow("必须是带电或用电产品");
  });

  it("rejects candidates whose chip is only hypothetical", () => {
    const pkg = validPackage();
    pkg.candidates[0].report.electronics = {
      battery: "无电池。",
      charging: "USB供电。",
      chip: "高功率型号可能需要 E-Marker 识别芯片，具体方案待确认。",
    };

    expect(() => validateWebResearchPackage(pkg)).toThrow("芯片依据必须明确");
  });

  it("publishes a successful import as the latest homepage batch", async () => {
    const root = await mkdtemp(join(tmpdir(), "web-research-"));
    roots.push(root);
    const input = join(root, "input.json");
    await writeFile(input, JSON.stringify(fastMossValidatedPackage()), "utf8");

    await importWebResearch(root, input);

    const [dated, latest] = await Promise.all([
      readFile(join(root, "data/inbox/validated/2026-07-13.json"), "utf8"),
      readFile(join(root, "data/inbox/validated/latest.json"), "utf8"),
    ]);
    expect(latest).toBe(dated);
    const historyModule = await readFile(join(root, "app/lib/fastmoss/history-data.ts"), "utf8");
    expect(historyModule).toContain("2026-07-13.json");
    expect(historyModule).toContain("STATIC_FASTMOSS_REPORTS");
  });

  it("keeps the latest homepage batch when a duplicate import is rejected", async () => {
    const root = await mkdtemp(join(tmpdir(), "web-research-"));
    roots.push(root);
    const input = join(root, "input.json");
    await writeFile(input, JSON.stringify(fastMossValidatedPackage()), "utf8");
    await importWebResearch(root, input);
    const latestPath = join(root, "data/inbox/validated/latest.json");
    const before = await readFile(latestPath, "utf8");

    await expect(importWebResearch(root, input)).rejects.toThrow("未覆盖");

    expect(await readFile(latestPath, "utf8")).toBe(before);
  });

  it("does not roll the homepage back when an older date is imported", async () => {
    const root = await mkdtemp(join(tmpdir(), "web-research-"));
    roots.push(root);
    const newer = fastMossValidatedPackage();
    newer.candidates[0].report.date = "2026-07-14";
    const newerInput = join(root, "newer.json");
    const olderInput = join(root, "older.json");
    await writeFile(newerInput, JSON.stringify(newer), "utf8");
    await writeFile(olderInput, JSON.stringify(fastMossValidatedPackage()), "utf8");

    await importWebResearch(root, newerInput);
    await importWebResearch(root, olderInput);

    const latest = JSON.parse(await readFile(join(root, "data/inbox/validated/latest.json"), "utf8"));
    expect(latest.date).toBe("2026-07-14");
  });

  it("does not publish a package before every candidate has FastMoss validation", async () => {
    const root = await mkdtemp(join(tmpdir(), "web-research-"));
    roots.push(root);
    const input = join(root, "input.json");
    await writeFile(input, JSON.stringify(validPackage()), "utf8");

    await importWebResearch(root, input);

    await expect(readFile(join(root, "data/inbox/validated/latest.json"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("does not overwrite an existing date without --replace", async () => {
    const root = await mkdtemp(join(tmpdir(), "web-research-"));
    roots.push(root);
    const input = join(root, "input.json");
    await writeFile(input, JSON.stringify(validPackage()), "utf8");
    await importWebResearch(root, input);
    await expect(importWebResearch(root, input)).rejects.toThrow("未覆盖");
    const output = JSON.parse(await readFile(join(root, "data/inbox/validated/2026-07-13.json"), "utf8"));
    expect(output.audit.candidateCount).toBe(1);
  });
});
