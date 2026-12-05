import React from "react";
import { AchatsClient } from "./achats-client";

export default async function AchatsPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <AchatsClient storeSlug={store} />;
}
