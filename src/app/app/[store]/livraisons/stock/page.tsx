import React from "react";
import { RiderStockClient } from "./rider-stock-client";

export default async function RiderStockPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <RiderStockClient storeSlug={store} />;
}
