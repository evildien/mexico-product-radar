import { createIngestionHandler } from "../../lib/ingestion";
import { filterRecommendations } from "../../lib/recommendations/filter";
import { type D1DatabaseLike } from "../../lib/recommendations/repository";
import { getAllReports } from "../../lib/recommendations/server";

export const dynamic = "force-static";

type RuntimeEnv = {
  DB: D1DatabaseLike;
  INGEST_TOKEN?: string;
  FEISHU_WEBHOOK_URL?: string;
  FEISHU_SIGNING_SECRET?: string;
  PUBLIC_SITE_ORIGIN?: string;
};

async function runtime(): Promise<RuntimeEnv> {
  // cloudflare:workers is only available in the Workers runtime; dynamic import keeps
  // local/static builds from failing when the module cannot be resolved.
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  const { env } = await import("cloudflare:workers");
  return env as unknown as RuntimeEnv;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const items = filterRecommendations(await getAllReports(), {
      q: url.searchParams.get("q") ?? undefined,
      platform: url.searchParams.get("platform") ?? undefined,
      verdict: url.searchParams.get("verdict") ?? undefined,
      trend: url.searchParams.get("trend") ?? undefined,
    });
    return Response.json({ items });
  } catch (error) {
    return Response.json({ code: "DATABASE_ERROR", error: error instanceof Error ? error.message : "读取历史记录失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const values = await runtime();
  if (!values.INGEST_TOKEN) {
    return Response.json({ code: "NOT_CONFIGURED", error: "写入服务尚未配置" }, { status: 503 });
  }
  return createIngestionHandler({
    db: values.DB,
    ingestToken: values.INGEST_TOKEN,
    publicOrigin: values.PUBLIC_SITE_ORIGIN,
    feishuWebhookUrl: values.FEISHU_WEBHOOK_URL,
    feishuSigningSecret: values.FEISHU_SIGNING_SECRET,
  })(request);
}
