"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  X,
  ChevronRight,
  AlertCircle,
  Lock,
} from "lucide-react";
import { Product } from "@/server/data/types";
import { StorefrontProductCard } from "@/components/storefront/product-card";
import { isProductVisibleOnStorefront } from "@/lib/stock-settings-store";
import { ResolvedStorefront } from "@/lib/storefront-resolver";
import { useShopBrand } from "@/lib/use-shop-brand";

interface CatalogueClientProps {
  storeSlug: string;
  initialResolved: ResolvedStorefront;
}

export function CatalogueClient({
  storeSlug,
  initialResolved,
}: CatalogueClientProps) {
  const waDigits = (useShopBrand(storeSlug).whatsapp || "").replace(/\D/g, "");
  const store = initialResolved.store;

  // La base de données fait foi : on n'affiche que des produits que la page
  // produit sait réellement ouvrir (pas de cache local périmé ni de données de démo).
  const [productsList, setProductsList] = useState<Product[]>(
    () => initialResolved.products ?? [],
  );

  const [hideCatalog, setHideCatalog] = useState(false);

  React.useEffect(() => {
    let cancelled = false;
    fetch(`/api/products?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.source === "supabase" && Array.isArray(data.products)) {
          setProductsList(data.products);
        } else if (
          initialResolved.products.length === 0 &&
          Array.isArray(data?.products) &&
          data.products.length > 0
        ) {
          setProductsList(data.products);
        }
      })
      .catch(() => {});

    try {
      const savedSettings = localStorage.getItem(`novika_storefront_settings_${storeSlug}`);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings);
        setHideCatalog(Boolean(parsed.hideCatalog));
      }
    } catch {}
    return () => {
      cancelled = true;
    };
  }, [storeSlug, initialResolved]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCollection, setSelectedCollection] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "price_asc" | "price_desc" | "sales">("sales");
  const [inStockOnly, setInStockOnly] = useState(false);

  // Extraire les collections uniques
  const collections = useMemo(() => {
    const list = Array.from(new Set(productsList.map((p) => p.collection).filter(Boolean)));
    return ["all", ...list];
  }, [productsList]);

  // Filtrage et Tri des produits (exclut les produits masqués selon la politique de stock)
  const filteredProducts = useMemo(() => {
    return productsList
      .filter((p) => isProductVisibleOnStorefront(p, storeSlug))
      .filter((p) => {
        const matchesSearch =
          searchQuery === "" ||
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));

        const matchesCollection = selectedCollection === "all" || p.collection === selectedCollection;
        const matchesStock = !inStockOnly || p.stock > 0;

        return matchesSearch && matchesCollection && matchesStock;
      })
      .sort((a, b) => {
        if (sortBy === "price_asc") return a.salePrice - b.salePrice;
        if (sortBy === "price_desc") return b.salePrice - a.salePrice;
        if (sortBy === "sales") return (b.salesSummary?.unitsSold || 0) - (a.salesSummary?.unitsSold || 0);
        return 0; // newest par défaut
      });
  }, [productsList, searchQuery, selectedCollection, inStockOnly, sortBy, storeSlug]);

  if (hideCatalog) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <div className="h-16 w-16 mx-auto rounded-3xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-800">
          <Lock className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-black text-[#111111]">Catalogue privé</h1>
        <p className="text-xs text-[#666660] leading-relaxed">
          Le catalogue complet de cette boutique est configuré en mode confidentiel direct.
          Veuillez accéder directement à la page de votre offre via son lien dédié ou contacter le vendeur via WhatsApp.
        </p>
        <div className="pt-2">
          <Link
            href={`/boutique/${storeSlug}`}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111111] text-white text-xs font-bold"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[#121212] sm:text-3xl">
          Tous les produits
        </h1>
        <p className="text-sm text-[#121212]/60">
          {filteredProducts.length} produit{filteredProducts.length > 1 ? "s" : ""}
        </p>
      </div>

      {/* Filtres et tri */}
      <div className="flex flex-col gap-3 border-y border-[#121212]/10 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#121212]/50" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un produit"
            className="h-10 w-full rounded-md border border-[#121212]/20 bg-white pl-9 pr-9 text-sm text-[#121212] placeholder:text-[#121212]/45 focus:border-[#121212] focus:outline-hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Effacer la recherche"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#121212]/50 hover:text-[#121212]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          {collections.length > 2 && (
            <select
              value={selectedCollection}
              onChange={(e) => setSelectedCollection(e.target.value)}
              className="h-10 rounded-md border border-[#121212]/20 bg-white px-3 text-[#121212] focus:border-[#121212] focus:outline-hidden"
            >
              <option value="all">Toutes les collections</option>
              {collections
                .filter((c) => c !== "all")
                .map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
            </select>
          )}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-10 rounded-md border border-[#121212]/20 bg-white px-3 text-[#121212] focus:border-[#121212] focus:outline-hidden"
            aria-label="Trier par"
          >
            <option value="sales">Meilleures ventes</option>
            <option value="newest">Nouveautés</option>
            <option value="price_asc">Prix croissant</option>
            <option value="price_desc">Prix décroissant</option>
          </select>
        </div>
      </div>

      {/* GRILLE DES PRODUITS (2 COLONNES SUR SMARTPHONE) */}
      {filteredProducts.length === 0 ? (
        <div className="p-8 sm:p-12 text-center rounded-md border border-[#121212]/10 bg-white space-y-4 max-w-xl mx-auto">
          <div className="h-12 w-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="text-base font-black text-[#111111]">
            Aucun article ne correspond à votre recherche
          </h3>
          <p className="text-xs text-[#666660] leading-relaxed">
            Conseil : Vérifiez l'orthographe du nom ou réinitialisez les filtres. Vous recherchez un produit particulier non répertorié ? Contactez directement notre équipe pour une commande spéciale.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCollection("all");
                setInStockOnly(false);
              }}
              className="px-4 py-2.5 rounded-xl bg-[#111111] text-white text-xs font-bold hover:bg-black transition-colors cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
            {waDigits && (
            <a
              href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                `Bonjour ${store.name}, je recherche un produit spécifique qui n'apparaît pas sur votre catalogue.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:bg-[#1EBE5D] transition-colors cursor-pointer"
            >
              Demander sur WhatsApp
            </a>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-y-10">
          {filteredProducts.map((prod) => (
            <StorefrontProductCard
              key={prod.id}
              product={prod}
              storeSlug={storeSlug}
              themePrimary={initialResolved.storefront.activeTheme?.colors?.primary}
            />
          ))}
        </div>
      )}
    </div>
  );
}
