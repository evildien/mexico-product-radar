import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assessFastMossMatches,
  defaultDependencies,
  ensureFastMossSearchPage,
  filterFastMossMatches,
  parseFastMossRow,
  queryFastMoss,
  validateFastMossCandidate,
  validateFastMossPackage,
} from "../scripts/validate-fastmoss";
import { collectFastMossReferenceVideo } from "../scripts/fastmoss-video-browser";
import { makeReport } from "./fixtures/report";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))); });

function isLoggedOutProbe(input?: string): boolean {
  return Boolean(input?.includes("document.body.innerText")
    && input.includes('querySelectorAll("div, span")')
    && input.includes("登录/注册"));
}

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
  it("uses OpenAPI results without opening the browser", async () => {
    const browserSearch = async () => { throw new Error("browser should not run"); };
    const matches = await queryFastMoss("sensor light", {
      apiKey: "test-key",
        apiSearch: async () => [{
        productId: "123",
        title: "USB-C sensor light",
        region: "MX",
        coverUrl: "https://s.500fd.com/product/light.webp",
        categories: ["Home"],
        commissionRate: 10,
        priceMxn: 299,
        sales7d: 350,
        gmv7dMxn: 104650,
        totalSales: 1200,
        totalGmvMxn: 358800,
        relatedCreators: 42,
        shop: { sellerId: "shop-1", name: "Lighting MX" },
      }],
      browserSearch,
    });

    expect(matches).toMatchObject([{
      productId: "123",
      coverUrl: "https://s.500fd.com/product/light.webp",
      productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/123",
      storeUrl: "https://www.fastmoss.com/zh/shop-marketing/detail/shop-1",
      sales7d: 350,
    }]);
  });

  it("falls back to browser search when OpenAPI fails", async () => {
    const browserMatches = [parseFastMossRow(row)];
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(queryFastMoss("sensor light", {
      apiKey: "test-key",
      apiSearch: async () => { throw new Error("quota"); },
      browserSearch: async () => browserMatches,
    })).resolves.toEqual(browserMatches);
    expect(warning).toHaveBeenCalledWith(expect.stringMatching(/OpenAPI.*browser fallback/i));
    warning.mockRestore();
  });

  it("uses the real validation and video collection functions by default", () => {
    expect(defaultDependencies).toMatchObject({
      validateCandidate: validateFastMossCandidate,
      collectVideo: collectFastMossReferenceVideo,
    });
    expect(defaultDependencies.generateIntelligence).toBeDefined();
  });

  it("attaches one complete FastMoss video after validating a candidate", async () => {
    const root = await mkdtemp(join(tmpdir(), "fastmoss-validation-"));
    roots.push(root);
    const input = join(root, "input.json");
    const candidate = {
      slug: "mini-thermal-printer",
      report: makeReport(),
      collectedBy: "codex-web" as const,
      fastMossMatch: {
        query: "impresora termica portatil",
        requiredTitleGroups: [["impresora"], ["termica", "thermal"]],
        excludedTitleTerms: ["papel"],
      },
    };
    const match = {
      title: "Mini impresora termica portatil",
      coverUrl: "https://s.500fd.com/product/printer.webp",
      productUrl: "https://www.fastmoss.com/zh/e-commerce/detail/1735529017550472848",
      storeName: "Top Finds",
      storeUrl: "https://www.fastmoss.com/zh/shop-marketing/detail/7494467968709133968",
      priceMxn: 278,
      rating: 4.8,
      creatorOrderRate: 12,
      sales7d: 52,
      gmv7dMxn: 14_456,
      totalSales: 227,
      totalGmvMxn: 63_106,
      relatedCreators: 16,
    };
    const checkedAt = "2026-07-18T10:00:00.000Z";
    const video = {
      type: "video" as const,
      title: "FastMoss 最佳参考视频",
      url: "/media/fastmoss-videos/2026-07-13/mini-thermal-printer.mp4",
      thumbnailUrl: "https://cdn.example.com/reference.jpg",
      sourceUrl: "https://www.fastmoss.com/zh/media-source/video/reference",
      author: "@reference",
      durationSeconds: 18,
      plays: 12_345,
      sales: 52,
      salesAmountMxn: 14_456,
      publishedAt: "2026-07-17",
      note: "按带货销量优先、播放量辅助自动选择",
      accessState: "available" as const,
      direct: true,
      checkedAt,
      sourceTitle: "FastMoss",
    };
    await writeFile(input, JSON.stringify({ candidates: [candidate] }), "utf8");

    const output = await validateFastMossPackage(root, input, false, {
      validateCandidate: async (value) => ({
        ...value,
        fastMossValidation: {
          source: "fastmoss",
          market: "MX",
          query: value.fastMossMatch.query,
          checkedAt,
          sourceUrl: "https://www.fastmoss.com/zh/e-commerce/search",
          verdict: "watch",
          reason: "固定验证结果",
          sales7dTotal: 52,
          topSales7d: 52,
          matches: [match],
        },
      }),
      collectVideo: async (options) => {
        expect(options).toEqual({
          root,
          date: "2026-07-13",
          slug: "mini-thermal-printer",
          productMatches: [match],
          checkedAt,
          run: expect.any(Function),
        });
        return video;
      },
      generateIntelligence: async (fields) => {
        expect(fields.title).toBe(match.title);
        expect(fields.storeName).toBe("Top Finds");
        return { platform: "tiktok-mx", text: "基于平台数据的分析建议", tokensUsed: 15 };
      },
    });

    const saved = JSON.parse(await readFile(output, "utf8"));
    const expectedImage = {
      type: "image",
      title: "FastMoss 头部商品主图",
      url: match.productUrl,
      thumbnailUrl: match.coverUrl,
      note: match.title,
      accessState: "available",
      direct: true,
      checkedAt,
      sourceTitle: "FastMoss 商品",
    };
    expect(saved.candidates[0].report.media).toEqual([expectedImage, candidate.report.media[0], video]);
    expect(saved.candidates[0].report.media.filter((item: typeof video) => item.type === "video" && item.sourceTitle === "FastMoss")).toHaveLength(1);
    expect(saved.candidates[0].report.media.filter((item: typeof video) => item.type === "image" && item.sourceTitle === "FastMoss 商品")).toHaveLength(1);
    expect(saved.candidates[0].report.intelligence).toBe("基于平台数据的分析建议");
  });

  it("uses the original candidate identity for video paths", async () => {
    const root = await mkdtemp(join(tmpdir(), "fastmoss-validation-"));
    roots.push(root);
    const input = join(root, "input.json");
    const report = makeReport();
    const candidate = {
      slug: report.slug,
      report,
      collectedBy: "codex-web" as const,
      fastMossMatch: {
        query: "impresora termica portatil",
        requiredTitleGroups: [["impresora"], ["termica", "thermal"]],
        excludedTitleTerms: ["papel"],
      },
    };
    const sentinel = new Error("stop after capturing video identity");
    let captured: { date: string; slug: string } | undefined;
    await writeFile(input, JSON.stringify({ candidates: [candidate] }), "utf8");

    await expect(validateFastMossPackage(root, input, false, {
      validateCandidate: async (value) => ({
        ...value,
        slug: "rewritten-slug",
        report: { ...value.report, date: "2026-01-01", slug: "rewritten-slug" },
        fastMossValidation: {
          source: "fastmoss",
          market: "MX",
          query: value.fastMossMatch.query,
          checkedAt: "2026-07-18T10:00:00.000Z",
          sourceUrl: "https://www.fastmoss.com/zh/e-commerce/search",
          verdict: "watch",
          reason: "固定验证结果",
          sales7dTotal: 0,
          topSales7d: 0,
          matches: [],
        },
      }),
      collectVideo: async ({ date, slug }) => {
        captured = { date, slug };
        throw sentinel;
      },
    })).rejects.toBe(sentinel);

    expect(captured).toEqual({ date: report.date, slug: report.slug });
  });

  it("keeps a valid saved session without requesting credentials", async () => {
    const calls: string[][] = [];
    await ensureFastMossSearchPage((args, input) => {
      calls.push(args);
      if (args[0] === "eval" && input?.includes("role='combobox'")) return "true";
      if (args[0] === "eval" && isLoggedOutProbe(input)) return "false";
      if (args[0] === "eval") return "false";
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
      if (args[0] === "eval" && isLoggedOutProbe(input)) return String(!loggedIn);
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
      if (args[0] === "eval" && isLoggedOutProbe(input)) return String(!loggedIn);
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
      if (args[0] === "eval" && input?.includes("role='combobox'")) return "false";
      if (args[0] === "eval" && isLoggedOutProbe(input)) return "true";
      if (args[0] === "eval") return "false";
      if (args[0] === "get") return "https://www.fastmoss.com/zh/login";
      if (args[0] === "auth") throw new Error("profile not found");
      return "";
    })).rejects.toThrow("fastmoss:setup-auth");
  });

  it("classifies a login selector timeout as an unready login page", async () => {
    await expect(ensureFastMossSearchPage((args, input) => {
      if (args[0] === "eval" && input?.includes("role='combobox'")) return "false";
      if (args[0] === "eval" && isLoggedOutProbe(input)) return "true";
      if (args[0] === "eval") return "false";
      if (args[0] === "get") return "https://www.fastmoss.com/zh/e-commerce/search";
      if (args[0] === "auth") throw new Error("Timeout waiting for selector #phone");
      return "";
    })).rejects.toThrow("登录页面未准备好");
  });

  it("reports a captcha before classifying the auth error", async () => {
    await expect(ensureFastMossSearchPage((args, input) => {
      if (args[0] === "eval" && input?.includes("role='combobox'")) return "false";
      if (args[0] === "eval" && isLoggedOutProbe(input)) return "true";
      if (args[0] === "eval" && input?.includes("captcha")) return "true";
      if (args[0] === "eval") return "false";
      if (args[0] === "get") return "https://www.fastmoss.com/zh/e-commerce/search";
      if (args[0] === "auth") throw new Error("Timeout waiting for selector #phone");
      return "";
    })).rejects.toThrow("手动完成");
  });

  it("counts only visible exact login entries as logged out", async () => {
    const source = await readFile(join(process.cwd(), "scripts/validate-fastmoss.ts"), "utf8");
    const loginStateScript = source.match(/const LOGIN_STATE_SCRIPT = `([\s\S]*?)`;/)?.[1];
    expect(loginStateScript).toBeDefined();
    const evaluate = (visible: boolean) => runInNewContext(loginStateScript!, {
      document: {
        body: { innerText: "" },
        querySelectorAll: () => [{
          textContent: "登录/注册",
          getClientRects: () => visible ? [{}] : [],
        }],
      },
    });

    expect(evaluate(false)).toBe(false);
    expect(evaluate(true)).toBe(true);
  });

  it("reruns the login bootstrap when auth reloads its saved URL", async () => {
    const source = await readFile(join(process.cwd(), "scripts/validate-fastmoss.ts"), "utf8");
    expect(source).toContain('if (!browserBootstrapped || args[0] === "auth")');
  });

  it("always selects the phone tab before password login, including a reopened dialog", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    const clicks: string[] = [];
    let phase = 0;
    let tick: (() => void) | undefined;
    let cleared = false;
    const node = (label: string, next: number) => ({
      textContent: label,
      getClientRects: () => [{}],
      click: () => { clicks.push(label); phase = next; },
    });
    const document = {
      body: { innerText: "您当前是游客身份，登录/注册后可继续进行搜索" },
      querySelector: (selector: string) => {
        if (selector === "input[type='password']") return phase === 3 ? {} : null;
        if (selector === "input.ant-input[role='combobox']") return {};
        return null;
      },
      querySelectorAll: (selector: string) => {
        if (selector === "button" && phase === 0) return [node("登录", 1)];
        if (selector === "[role='tab']" && (phase === 1 || phase === 2)) return [node("手机号登录/注册", 2)];
        if (selector === "span" && (phase === 1 || phase === 2)) return [node("密码登录", 3)];
        if (selector === "div, span" && phase === 0) return [{ textContent: "登录/注册", getClientRects: () => [{}] }];
        return [];
      },
    };

    runInNewContext(source, {
      window: {},
      document,
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => { cleared = true; },
    });
    tick?.();
    tick?.();
    expect(clicks).toEqual(["登录", "手机号登录/注册"]);
    tick?.();
    tick?.();
    expect(clicks).toEqual(["登录", "手机号登录/注册", "密码登录"]);

    phase = 0;
    tick?.();
    tick?.();
    tick?.();
    expect(clicks).toEqual([
      "登录", "手机号登录/注册", "密码登录",
      "登录", "手机号登录/注册", "密码登录",
    ]);
    expect(cleared).toBe(false);
  });

  it("requires eight truly consecutive stable ticks before stopping", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    let passwordVisible = false;
    let tick: (() => void) | undefined;
    let cleared = false;
    const document = {
      body: { innerText: "" },
      querySelector: (selector: string) => {
        if (selector === "input[type='password']") return passwordVisible ? {} : null;
        if (selector === "input.ant-input[role='combobox']") return {};
        return null;
      },
      querySelectorAll: () => [],
    };

    runInNewContext(source, {
      window: {},
      document,
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => { cleared = true; },
    });
    for (let count = 0; count < 7; count += 1) tick?.();
    passwordVisible = true;
    tick?.();
    passwordVisible = false;
    tick?.();
    expect(cleared).toBe(false);
    for (let count = 0; count < 7; count += 1) tick?.();
    expect(cleared).toBe(true);
  });

  it("keeps only one bootstrap timer across repeated injection", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const context = {
      window: {},
      document: {
        body: { innerText: "" },
        querySelector: () => null,
        querySelectorAll: () => [],
      },
      setInterval: (callback: () => void) => {
        const timer = nextTimer;
        nextTimer += 1;
        timers.set(timer, callback);
        return timer;
      },
      clearInterval: (timer: number) => { timers.delete(timer); },
    };

    runInNewContext(source, context);
    runInNewContext(source, context);
    expect(timers.size).toBe(1);
  });

  it("stops password-stuck and guest-stuck bootstrap timers at the total tick limit", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    const runStuck = (passwordVisible: boolean, guestVisible: boolean) => {
      let tick: (() => void) | undefined;
      let cleared = false;
      runInNewContext(source, {
        window: {},
        document: {
          body: { innerText: guestVisible ? "您当前是游客身份" : "" },
          querySelector: (selector: string) => {
            if (selector === "input[type='password']") return passwordVisible ? {} : null;
            if (selector === "input.ant-input[role='combobox']") return {};
            return null;
          },
          querySelectorAll: () => [],
        },
        setInterval: (callback: () => void) => { tick = callback; return 1; },
        clearInterval: () => { cleared = true; },
      });
      for (let count = 0; count < 300; count += 1) tick?.();
      return cleared;
    };

    expect(runStuck(true, false)).toBe(true);
    expect(runStuck(false, true)).toBe(true);
  });

  it("ignores hidden login, phone, and password controls", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    const clicks: string[] = [];
    let phase = 0;
    let tick: (() => void) | undefined;
    const node = (label: string, id: string, visible: boolean, next: number) => ({
      textContent: label,
      getClientRects: () => visible ? [{}] : [],
      click: () => { clicks.push(id); phase = next; },
    });
    runInNewContext(source, {
      window: {},
      document: {
        body: { innerText: "您当前是游客身份" },
        querySelector: (selector: string) => selector === "input[type='password']" && phase === 3 ? {} : null,
        querySelectorAll: (selector: string) => {
          if (selector === "button" && phase === 0) return [
            node("登录", "visible-login", true, 1),
            node("登录", "hidden-login", false, 1),
          ];
          if (selector === "[role='tab']" && (phase === 1 || phase === 2)) return [
            node("手机号登录/注册", "visible-phone", true, 2),
            node("手机号登录/注册", "hidden-phone", false, 2),
          ];
          if (selector === "span" && (phase === 1 || phase === 2)) return [
            node("密码登录", "visible-password", true, 3),
            node("密码登录", "hidden-password", false, 3),
          ];
          return [];
        },
      },
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => {},
    });
    tick?.();
    tick?.();
    tick?.();
    expect(clicks).toEqual(["visible-login", "visible-phone", "visible-password"]);

    let hiddenClicks = 0;
    let stableTick: (() => void) | undefined;
    let cleared = false;
    runInNewContext(source, {
      window: {},
      document: {
        body: { innerText: "" },
        querySelector: (selector: string) => selector === "input.ant-input[role='combobox']" ? {} : null,
        querySelectorAll: (selector: string) => selector === "button" ? [{
          textContent: "登录",
          getClientRects: () => [],
          click: () => { hiddenClicks += 1; },
        }] : [],
      },
      setInterval: (callback: () => void) => { stableTick = callback; return 1; },
      clearInterval: () => { cleared = true; },
    });
    for (let count = 0; count < 8; count += 1) stableTick?.();
    expect(hiddenClicks).toBe(0);
    expect(cleared).toBe(true);
  });

  it("ignores a hidden password input and continues through the visible login entry", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    let tick: (() => void) | undefined;
    let clicks = 0;
    const loginEntry = {
      textContent: "登录/注册",
      getClientRects: () => [{}],
      click: () => { clicks += 1; },
    };
    runInNewContext(source, {
      window: {},
      document: {
        body: { innerText: "您当前是游客身份" },
        querySelector: (selector: string) => selector === "input[type='password']"
          ? { getClientRects: () => [] }
          : null,
        querySelectorAll: (selector: string) => selector === "div, span" ? [loginEntry] : [],
      },
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => {},
    });

    for (let count = 0; count < 4; count += 1) tick?.();
    expect(clicks).toBe(1);
  });

  it("waits when any password input is visible even if the first one is hidden", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    let tick: (() => void) | undefined;
    let clicks = 0;
    const hiddenPassword = { getClientRects: () => [] };
    const visiblePassword = { getClientRects: () => [{}] };
    const loginEntry = {
      textContent: "登录/注册",
      getClientRects: () => [{}],
      click: () => { clicks += 1; },
    };
    runInNewContext(source, {
      window: {},
      document: {
        body: { innerText: "您当前是游客身份" },
        querySelector: (selector: string) => selector === "input[type='password']" ? hiddenPassword : null,
        querySelectorAll: (selector: string) => {
          if (selector === "input[type='password']") return [hiddenPassword, visiblePassword];
          if (selector === "div, span") return [loginEntry];
          return [];
        },
      },
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => {},
    });

    tick?.();
    expect(clicks).toBe(0);
  });

  it("does not open login for a transient login entry while the authenticated page hydrates", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    let tick: (() => void) | undefined;
    let hydrated = false;
    let clicks = 0;
    let cleared = false;
    const loginEntry = {
      textContent: "登录/注册",
      getClientRects: () => [{}],
      click: () => { clicks += 1; },
    };
    runInNewContext(source, {
      window: {},
      document: {
        body: { innerText: "" },
        querySelector: (selector: string) => hydrated && selector === "input.ant-input[role='combobox']" ? {} : null,
        querySelectorAll: (selector: string) => !hydrated && selector === "div, span" ? [loginEntry] : [],
      },
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => { cleared = true; },
    });

    tick?.();
    tick?.();
    tick?.();
    hydrated = true;
    for (let count = 0; count < 8; count += 1) tick?.();

    expect(clicks).toBe(0);
    expect(cleared).toBe(true);
  });

  it("requires consecutive login-entry ticks before opening login", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    let tick: (() => void) | undefined;
    let mode: "entry" | "phone" = "entry";
    let loginClicks = 0;
    const loginEntry = {
      textContent: "登录/注册",
      getClientRects: () => [{}],
      click: () => { loginClicks += 1; },
    };
    const phoneTab = {
      textContent: "手机号登录/注册",
      getClientRects: () => [{}],
      click: () => {},
    };
    runInNewContext(source, {
      window: {},
      document: {
        body: { innerText: "" },
        querySelector: () => null,
        querySelectorAll: (selector: string) => {
          if (selector === "div, span" && mode === "entry") return [loginEntry];
          if (selector === "[role='tab']" && mode === "phone") return [phoneTab];
          return [];
        },
      },
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => {},
    });

    tick?.();
    tick?.();
    mode = "phone";
    tick?.();
    mode = "entry";
    tick?.();
    tick?.();
    expect(loginClicks).toBe(0);
    tick?.();
    tick?.();
    expect(loginClicks).toBe(1);
  });

  it("ignores hidden login entries but still clicks a visible entry", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    const runEntry = (visible: boolean) => {
      let tick: (() => void) | undefined;
      let clicks = 0;
      let cleared = false;
      runInNewContext(source, {
        window: {},
        document: {
          body: { innerText: "" },
          querySelector: (selector: string) => selector === "input.ant-input[role='combobox']" ? {} : null,
          querySelectorAll: (selector: string) => selector === "div, span" ? [{
            textContent: "登录/注册",
            getClientRects: () => visible ? [{}] : [],
            click: () => { clicks += 1; },
          }] : [],
        },
        setInterval: (callback: () => void) => { tick = callback; return 1; },
        clearInterval: () => { cleared = true; },
      });
      return {
        tick: () => tick?.(),
        result: () => ({ clicks, cleared }),
      };
    };

    const hidden = runEntry(false);
    for (let count = 0; count < 8; count += 1) hidden.tick();
    expect(hidden.result()).toEqual({ clicks: 0, cleared: true });

    const visible = runEntry(true);
    for (let count = 0; count < 4; count += 1) visible.tick();
    expect(visible.result()).toEqual({ clicks: 1, cleared: false });
  });

  it("dismisses a visible onboarding overlay before continuing login", async () => {
    const source = await readFile(join(process.cwd(), "scripts/fastmoss-login-bootstrap.js"), "utf8");
    const clicks: string[] = [];
    let phase = 0;
    let tick: (() => void) | undefined;
    const node = (label: string, id: string, visible: boolean, next: number) => ({
      textContent: label,
      getClientRects: () => visible ? [{}] : [],
      click: () => { clicks.push(id); phase = next; },
    });
    runInNewContext(source, {
      window: {},
      document: {
        body: { innerText: "您当前是游客身份" },
        querySelector: (selector: string) => selector === "input[type='password']" && phase === 4 ? {} : null,
        querySelectorAll: (selector: string) => {
          if (selector === "button, div, span" && phase === 0) return [
            node("明白了", "visible-notice", true, 1),
            node("明白了", "hidden-notice", false, 1),
          ];
          if (selector === "button" && (phase === 0 || phase === 1)) return [node("登录", "login", true, 2)];
          if (selector === "[role='tab']" && phase === 2) return [node("手机号登录/注册", "phone", true, 3)];
          if (selector === "span" && phase === 3) return [node("密码登录", "password", true, 4)];
          return [];
        },
      },
      setInterval: (callback: () => void) => { tick = callback; return 1; },
      clearInterval: () => {},
    });

    tick?.();
    expect(clicks).toEqual(["visible-notice"]);
    tick?.();
    tick?.();
    tick?.();
    expect(clicks).toEqual(["visible-notice", "login", "phone", "password"]);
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
