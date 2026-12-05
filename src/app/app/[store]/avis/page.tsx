import React from "react";
import { ReviewsAdminClient } from "./reviews-admin-client";

export default async function ReviewsPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  return <ReviewsAdminClient storeSlug={store} />;
}
