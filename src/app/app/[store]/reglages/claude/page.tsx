import React from "react";
import { ClaudeConnectorClient } from "./claude-connector-client";

export default async function ClaudeConnectorPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <ClaudeConnectorClient storeSlug={store} />;
}
