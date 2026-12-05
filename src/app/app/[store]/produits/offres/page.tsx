import React from "react";
import { OffresGroupeesClient } from "./offres-client";

export default async function OffresGroupeesPage({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const { store } = await params;
  return <OffresGroupeesClient storeSlug={store} />;
}
