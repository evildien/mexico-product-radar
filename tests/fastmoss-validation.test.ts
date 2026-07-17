import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assessFastMossMatches, ensureFastMossSearchPage, filterFastMossMatches, parseFastMossRow, validateFastMossPackage } from "../scripts/validate-fastmoss";
import { makeReport } from "./fixtures/report";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))); });

const row = {
  cells: [
    "Báscula digital portátil para pesar tu equipaje\n售价：MX$76.00\n旅行箱配件\n4.8\n佣金比例：-\nSKU库存",
    "Top Finds\n店铺销量：1.76万",
    "37.5%",
    "",
    "52",
    "MX$4119",
    "227",
    "MX$1.74万",
    "16",
    "",
  ],
  productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/1735529017550472848",
  storeUrl: "https://www.fastmoss.com/zh/shop-marketing/detail/7494467968709133968",
};

describe("FastMoss candidate validation", () => {
  it("keeps a valid saved session without requesting credentials", async () => {
    const calls: string[][] = [];
    await ensureFastMossSearchPage((args, input) => {
      calls.push(args);
      if (args[0] === "eval") return input?.includes("登录/注册") ? "false" : "true";
      return "";
    });

    expect(calls.some((args) => args.join(" ").includes("auth login"))).toBe(false);
  });

  it("uses the secure auth profile when the saved session has expired", async () => {
    let loggedIn = false;
    const calls: string[][] = [];
    await ensureFastMossSearchPage((args, input) => {
      calls.push(args);
      if (args[0] === "auth" && args[1] === "login") { loggedIn = true; return ""; }
      if (args[0] === "eval" && input?.includes("role='combobox'")) return String(loggedIn);
      if (args[0] === "eval" && input?.includes("登录/注册")) return String(!loggedIn);
      if (args[0] === "eval") return "true";
      if (args[0] === "get") return "https://www.fastmoss.com/zh/e-commerce/search";
      return "";
    });

    expect(calls).toContainEqual([
      "auth", "login", "fastmoss",
      "--username-selector", "#phone",
      "--password-selector", "#password",
      "--submit-selector", ".ant-modal button.ant-btn-primary",
    ]);
  });

  it("signs in when the public preview shows products but still displays login/register", async () => {
    let loggedIn = false;
    const calls: string[][] = [];
    await ensureFastMossSearchPage((args, input) => {
      calls.push(args);
      if (args[0] === "auth") { loggedIn = true; return ""; }
      if (args[0] === "eval" && input?.includes("role='combobox'")) return "true";
      if (args[0] === "eval" && input?.includes("登录/注册")) return String(!loggedIn);
      if (args[0] === "eval") return "false";
      if (args[0] === "get") return "https://www.fastmoss.com/zh/e-commerce/search";
      return "";
    });

    expect(calls).toContainEqual([
      "auth", "login", "fastmoss",
      "--username-selector", "#phone",
      "--password-selector", "#password",
      "--submit-selector", ".ant-modal button.ant-btn-primary",
    ]);
  });

  it("explains the one-time setup when no secure credential profile exists", async () => {
    await expect(ensureFastMossSearchPage((args, input) => {
      if (args[0] === "eval") return input?.includes("role='combobox'") ? "false" : "true";
      if (args[0] === "get") return "https://www.fastmoss.com/zh/login";
      if (args[0] === "auth") throw new Error("profile not found");
      return "";
    })).rejects.toThrow("fastmoss:setup-auth");
  });

  it("does not overwrite an existing FastMoss validation without --replace", async () => {
    const root = await mkdtemp(join(tmpdir(), "fastmoss-validation-"));
    roots.push(root);
    const input = join(root, "input.json");
    const output = join(root, "data/inbox/fastmoss-validated/2026-07-13.json");
    await mkdir(join(root, "data/inbox/fastmoss-validated"), { recursive: true });
    await writeFile(input, JSON.stringify({ candidates: [{
      slug: "mini-thermal-printer",
      report: makeReport(),
      collectedBy: "codex-web",
      fastMossMatch: {
        query: "impresora termica portatil",
        requiredTitleGroups: [["impresora"], ["termica", "thermal"]],
        excludedTitleTerms: ["papel"],
      },
    }] }), "utf8");
    await writeFile(output, "existing", "utf8");

    await expect(validateFastMossPackage(root, input)).rejects.toThrow("未覆盖");
  });

  it("parses a FastMoss Mexico product row into stable numeric fields", () => {
    expect(parseFastMossRow(row)).toEqual({
      title: "Báscula digital portátil para pesar tu equipaje",
      productUrl: row.productUrl,
      storeName: "Top Finds",
      storeUrl: row.storeUrl,
      priceMxn: 76,
      rating: 4.8,
      creatorOrderRate: 37.5,
      sales7d: 52,
      gmv7dMxn: 4119,
      totalSales: 227,
      totalGmvMxn: 17400,
      relatedCreators: 16,
    });
  });

  it("parses FastMoss hundred-million shorthand without losing magnitude", () => {
    const parsed = parseFastMossRow({ ...row, cells: row.cells.map((cell, index) => index === 7 ? "MX$1.2亿" : cell) });
    expect(parsed.totalGmvMxn).toBe(120_000_000);
  });

  it("marks weak recent demand as watch instead of a recommendation", () => {
    const match = parseFastMossRow(row);
    expect(assessFastMossMatches([match, { ...match, sales7d: 41 }])).toMatchObject({
      verdict: "watch",
      sales7dTotal: 93,
      topSales7d: 52,
    });
  });

  it("recommends only after the recent-sales threshold is met", () => {
    const match = parseFastMossRow(row);
    expect(assessFastMossMatches([{ ...match, sales7d: 120 }]).verdict).toBe("recommend");
  });

  it("rejects stale matches but does not reject when search evidence is missing", () => {
    const match = parseFastMossRow(row);
    expect(assessFastMossMatches([{ ...match, sales7d: 0 }]).verdict).toBe("reject");
    expect(assessFastMossMatches([]).verdict).toBe("watch");
  });

  it("counts only products that satisfy required groups and exclusion terms", () => {
    const exactSoapDispenser = { ...parseFastMossRow(row), title: "Dispensador automático de jabón con sensor infrarrojo USB" };
    const manualBrush = { ...exactSoapDispenser, title: "Cepillo de cocina con llenado automático y dispensador de jabón" };
    const filtered = filterFastMossMatches([manualBrush, exactSoapDispenser], {
      query: "dispensador jabon automatico",
      requiredTitleGroups: [["dispensador"], ["jabon"], ["sensor", "sin contacto"]],
      excludedTitleTerms: ["cepillo", "manual"],
    });

    expect(filtered.map((match) => match.title)).toEqual([exactSoapDispenser.title]);
  });

  it("excludes solar outdoor lights from rechargeable indoor motion lights", () => {
    const rechargeable = { ...parseFastMossRow(row), title: "Lámpara con sensor movimiento LED recargable USB inalámbrica" };
    const solar = { ...rechargeable, title: "Lámpara solar exterior con sensor de movimiento" };
    const filtered = filterFastMossMatches([solar, rechargeable], {
      query: "lampara sensor movimiento",
      requiredTitleGroups: [["lampara", "luz"], ["sensor"], ["recargable", "usb"]],
      excludedTitleTerms: ["solar", "exterior"],
    });

    expect(filtered.map((match) => match.title)).toEqual([rechargeable.title]);
  });
});
