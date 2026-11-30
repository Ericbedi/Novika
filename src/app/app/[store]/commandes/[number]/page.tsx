import React from "react";
import { OrderDetailLoader } from "./order-detail-loader";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ store: string; number: string }>;
}) {
  const { store, number } = await params;
  return <OrderDetailLoader storeSlug={store} orderNumber={number} />;
}
