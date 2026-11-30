import React from "react";
import type { Metadata } from "next";
import { loadPublicTracking } from "@/server/tracking/public-tracking";
import { TrackingClient } from "./tracking-client";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const view = await loadPublicTracking(token);
  return {
    title: view ? `${view.lang === "en" ? "Order" : "Commande"} ${view.orderNumber} · ${view.shopName}` : "Suivi de commande",
    robots: { index: false, follow: false },
  };
}

export default async function PublicTrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const initial = await loadPublicTracking(token);
  return <TrackingClient token={token} initial={initial} />;
}
