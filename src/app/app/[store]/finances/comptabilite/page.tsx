import React from "react";
import { ComptabiliteClient } from "./comptabilite-client";

export default async function ComptabilitePage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <ComptabiliteClient storeSlug={store} />;
}
