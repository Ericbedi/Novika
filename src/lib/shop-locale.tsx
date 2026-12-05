"use client";

/**
 * Pays, devise et ville de la boutique (lus en base par la vitrine).
 * Le formulaire et les prix en dépendent : ce ne sont jamais des valeurs du Togo imposées.
 */
import React, { createContext, useContext } from "react";

export interface ShopLocale {
  country: string;
  countryName: string;
  currency: string;
  capital: string;
  flag: string;
}

/** Repli uniquement si la boutique n'a pas de pays enregistré. */
export const DEFAULT_SHOP_LOCALE: ShopLocale = {
  country: "TG",
  countryName: "Togo",
  currency: "XOF",
  capital: "Lomé",
  flag: "🇹🇬",
};

const ShopLocaleContext = createContext<ShopLocale>(DEFAULT_SHOP_LOCALE);

export function ShopLocaleProvider({ value, children }: { value: ShopLocale; children: React.ReactNode }) {
  return <ShopLocaleContext.Provider value={value}>{children}</ShopLocaleContext.Provider>;
}

export function useShopLocale(): ShopLocale {
  return useContext(ShopLocaleContext);
}
