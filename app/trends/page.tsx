import type { Metadata } from "next";
import { SiteHeader } from "../components/site-header";
import { TrendDashboard } from "../components/trend-dashboard";
import { STATIC_FASTMOSS_BATCH } from "../lib/fastmoss/static-data";
import { getAllReports } from "../lib/recommendations/server";
export const metadata: Metadata = { title: "趋势看板｜墨西哥选品雷达" };
export default async function TrendsPage(){const reports=await getAllReports();return <><SiteHeader/><TrendDashboard reports={reports} fastMossBatch={STATIC_FASTMOSS_BATCH}/></>}
