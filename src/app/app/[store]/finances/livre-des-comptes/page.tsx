import React from "react";
import { LedgerClient } from "./ledger-client";

export default async function LivreDesComptesPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <LedgerClient storeSlug={store} />;
}
