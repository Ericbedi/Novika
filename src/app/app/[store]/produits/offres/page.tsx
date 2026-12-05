import React from "react";
import { OffresListClient } from "./offres-list-client";

export default async function OffresPage({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const { store } = await params;
  return <OffresListClient storeSlug={store} />;
}
