import React from "react";
import { CloserTeamClient } from "@/components/app/closer-team";

export default async function CloserTeamPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <CloserTeamClient storeSlug={store} />;
}
