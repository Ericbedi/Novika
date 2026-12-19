"use client";

import React, { createContext, useContext } from "react";

/** Pays du visiteur détecté par l'hébergeur (code ISO à 2 lettres), ou null si inconnu. */
const VisitorCountryContext = createContext<string | null>(null);

export function VisitorCountryProvider({ value, children }: { value: string | null; children: React.ReactNode }) {
  return <VisitorCountryContext.Provider value={value}>{children}</VisitorCountryContext.Provider>;
}

export function useVisitorCountry(): string | null {
  return useContext(VisitorCountryContext);
}
