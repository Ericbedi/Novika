"use client";

import React from "react";
import Link from "next/link";
import { useMoney } from "@/lib/store-currency";
import { ProductImage } from "@/components/ui/ProductImage";
import { getProductPublicUrl } from "@/lib/storefront-urls";
import { Product } from "@/server/data/types";

/**
 * Carte produit commune à l'accueil et au catalogue (style Shopify) :
 * image carrée, titre et prix sous l'image, un seul bouton d'action.
 * Aucune mention de rupture : un produit publié est toujours commandable.
 */
export function StorefrontProductCard({
  product,
  storeSlug,
  themePrimary = "#121212",
}: {
  product: Product;
  storeSlug: string;
  themePrimary?: string;
}) {
  const fmt = useMoney();
  const url = getProductPublicUrl(product, storeSlug);
  const image = (product.images && product.images[0]) || (product as any).image || "";
  const compare = Number(product.compareAtPrice) || 0;
  const hasDiscount = compare > product.salePrice;
  const discountPercent = hasDiscount
    ? Math.round(((compare - product.salePrice) / compare) * 100)
    : 0;

  return (
    <article className="group flex flex-col">
      <Link
        href={url}
        className="relative block aspect-square overflow-hidden rounded-md bg-[#F3F3F3]"
        aria-label={product.name}
      >
        <ProductImage
          src={image}
          alt={product.name}
          fill
          fallbackLabel={product.name}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
        />
        {hasDiscount && discountPercent > 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-[var(--sf-primary,#121212)] px-2.5 py-1 text-[11px] font-semibold leading-none text-[var(--sf-on-primary,#fff)]">
            -{discountPercent} %
          </span>
        )}
      </Link>

      <div className="mt-3 flex flex-1 flex-col gap-1.5">
        <Link
          href={url}
          className="line-clamp-2 text-[13px] font-medium leading-snug text-[#121212] hover:underline hover:underline-offset-4 sm:text-sm"
        >
          {product.name}
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-2 text-[13px] sm:text-sm">
          <span className="font-semibold text-[#121212]">{fmt(product.salePrice)}</span>
          {hasDiscount && (
            <span className="text-[#121212]/50 line-through">{fmt(compare)}</span>
          )}
        </div>
      </div>

      <Link
        href={url}
        className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-md border border-[var(--sf-primary,#121212)] text-[13px] font-semibold text-[var(--sf-primary,#121212)] transition-colors hover:bg-[var(--sf-primary,#121212)] hover:text-[var(--sf-on-primary,#fff)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#121212]"
      >
        Commander
      </Link>
    </article>
  );
}
