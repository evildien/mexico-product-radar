import { describe, expect, it } from "vitest";
import config from "../data/platform-decisions/latest.json";
import { STATIC_FASTMOSS_BATCH } from "../app/lib/fastmoss/static-data";
import {
  buildPlatformDecisionBatch,
  STATIC_PLATFORM_DECISION_BATCH,
} from "../app/lib/platform-decisions/static-data";
import {
  PLATFORM_DECISION_CHANNELS,
  PLATFORM_DECISION_LABELS,
} from "../app/lib/platform-decisions/types";

const cloneConfig = () => structuredClone(config) as typeof config;

describe("platform decision data", () => {
  it("binds the three verified products in fixed platform order without a top-level rank", () => {
    expect(PLATFORM_DECISION_CHANNELS).toEqual([
      "tiktok-mx",
      "temu-mx",
      "mercado-libre-mx",
    ]);
    expect(PLATFORM_DECISION_LABELS).toEqual({
      "tiktok-mx": "TikTok Mexico",
      "temu-mx": "Temu Mexico",
      "mercado-libre-mx": "Mercado Libre Mexico",
    });
    expect(STATIC_PLATFORM_DECISION_BATCH.decisions.map((item) => ({
      channel: item.channel,
      slug: item.slug,
      status: item.status,
    }))).toEqual([
      {
        channel: "tiktok-mx",
        slug: "rechargeable-pir-motion-light-mx-2026-07-17",
        status: "recommend",
      },
      {
        channel: "temu-mx",
        slug: "wifi-smart-plug-pack-mx-2026-07-17",
        status: "watch",
      },
      {
        channel: "mercado-libre-mx",
        slug: "automatic-infrared-soap-dispenser-mx-2026-07-17",
        status: "watch",
      },
    ]);
    for (const item of STATIC_PLATFORM_DECISION_BATCH.decisions) {
      expect(item.validation?.verdict).toBe(item.status);
      expect(item).not.toHaveProperty("rank");
    }
  });

  it("keeps the platform product pending when one validation is missing", () => {
    const fastMossBatch = {
      ...STATIC_FASTMOSS_BATCH,
      candidates: STATIC_FASTMOSS_BATCH.candidates.filter((candidate) => candidate.slug !== config.decisions[2].slug),
    };

    const result = buildPlatformDecisionBatch(config, fastMossBatch);

    for (const index of [0, 1]) {
      const validation = STATIC_FASTMOSS_BATCH.candidates.find((candidate) => candidate.slug === config.decisions[index].slug);
      expect(validation).toBeDefined();
      expect(result.decisions[index]).toMatchObject({
        status: validation?.verdict,
        validation,
      });
    }
    expect(result.checkedAt).toBe(STATIC_FASTMOSS_BATCH.checkedAt);
    expect(result.decisions[2]).toMatchObject({
      channel: "mercado-libre-mx",
      slug: config.decisions[2].slug,
      productZh: config.decisions[2].productZh,
      whyRecommended: config.decisions[2].whyRecommended,
      status: "pending",
      validation: null,
    });
  });

  it("leaves every platform pending and clears checkedAt when dates differ", () => {
    const result = buildPlatformDecisionBatch(
      { ...config, date: "2026-07-16" },
      STATIC_FASTMOSS_BATCH,
    );

    expect(result.checkedAt).toBeNull();
    expect(result.decisions.every((item) => item.status === "pending" && item.validation === null)).toBe(true);
  });

  it("rejects duplicate, missing, or out-of-order platforms with a readable message", () => {
    const invalidConfigs = [
      { ...config, decisions: [config.decisions[0], config.decisions[0], config.decisions[2]] },
      { ...config, decisions: config.decisions.slice(0, 2) },
      { ...config, decisions: [...config.decisions].reverse() },
    ];

    for (const invalidConfig of invalidConfigs) {
      expect(() => buildPlatformDecisionBatch(invalidConfig, STATIC_FASTMOSS_BATCH))
        .toThrowError(/TikTok.*Temu.*Mercado Libre/);
    }
  });

  it("rejects duplicate product slugs", () => {
    const invalidConfig = cloneConfig();
    invalidConfig.decisions[1].slug = invalidConfig.decisions[0].slug;

    expect(() => buildPlatformDecisionBatch(invalidConfig, STATIC_FASTMOSS_BATCH))
      .toThrowError(/slug.*重复/i);
  });

  it("rejects empty business copy or a validation source other than fastmoss", () => {
    const emptyCopy = cloneConfig();
    emptyCopy.decisions[0].whyRecommended = "   ";
    const wrongSource = cloneConfig();
    wrongSource.decisions[2].validationSource = "mercado-libre";

    expect(() => buildPlatformDecisionBatch(emptyCopy, STATIC_FASTMOSS_BATCH))
      .toThrowError(/非空/);
    expect(() => buildPlatformDecisionBatch(wrongSource, STATIC_FASTMOSS_BATCH))
      .toThrowError(/fastmoss/);
  });
});
