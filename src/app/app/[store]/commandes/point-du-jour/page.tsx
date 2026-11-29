import React from "react";
import { DailyReportClient } from "@/components/app/daily-report";

export default async function CloserDailyReportPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <DailyReportClient storeSlug={store} mode="closer" />;
}
