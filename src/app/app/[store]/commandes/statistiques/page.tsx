import React from "react";
import { PerformanceStatsClient } from "@/components/app/performance-stats";

export default async function StatsPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <PerformanceStatsClient storeSlug={store} mode="closer" />;
}
