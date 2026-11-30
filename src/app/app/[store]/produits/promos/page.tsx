import { PromosClient } from "./promos-client";

export default async function PromosPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <PromosClient storeSlug={store} />;
}
