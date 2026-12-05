import React from "react";
import { OffreEditorClient } from "./offre-editor-client";

export default async function OffreEditorPage({
  params,
}: {
  params: Promise<{ store: string; id: string }>;
}) {
  const { store, id } = await params;
  return <OffreEditorClient storeSlug={store} groupId={id} />;
}
