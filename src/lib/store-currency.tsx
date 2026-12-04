"use client";

/**
 * Devise de la boutique affichée sur la vitrine (XOF/XAF → « FCFA », sinon le code : GNF, GHS…).
 * Fournie une fois par la vitrine ; chaque prix passe par useMoney().
 */
import React, { createContext, useCallback, useContext } from "react";
import { currencyLabel, formatFcfa } from "./money";

const StoreCurrencyContext = createContext<string>("XOF");

export function StoreCurrencyProvider({ currency, children }: { currency?: string | null; children: React.ReactNode }) {
  return <StoreCurrencyContext.Provider value={(currency || "XOF").toUpperCase()}>{children}</StoreCurrencyContext.Provider>;
}

export function useStoreCurrency(): string {
  return useContext(StoreCurrencyContext);
}

/** Libellé court de la devise de la boutique (« FCFA », « GNF »…). */
export function useCurrencyLabel(): string {
  return currencyLabel(useContext(StoreCurrencyContext));
}

/** Formate un montant dans la devise de la boutique. */
export function useMoney(): (value: number, options?: { signed?: boolean }) => string {
  const currency = useContext(StoreCurrencyContext);
  return useCallback((value, options) => formatFcfa(value, { ...options, currency }), [currency]);
}
