import { getAllReports, getReport } from "../../../lib/recommendations/server";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const reports = await getAllReports();
  return reports.map((report) => ({ slug: report.slug }));
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const report = await getReport(slug);
    if (!report) return Response.json({ code: "NOT_FOUND", error: "没有找到这条推荐" }, { status: 404 });
    return Response.json({ report });
  } catch (error) {
    return Response.json({ code: "DATABASE_ERROR", error: error instanceof Error ? error.message : "读取推荐失败" }, { status: 500 });
  }
}
