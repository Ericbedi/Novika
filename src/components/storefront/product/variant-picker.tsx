"use client";

import React, { useMemo } from "react";
import { cn } from "@/lib/utils";
import type { ProductVariant } from "@/server/data/types";

export interface VariantOptionGroup {
  name: string;
  values: string[];
}

const SIZE_RE = /^(xxs|xs|s|m|l|xl|xxl|xxxl|\d{1,2}xl|sm|ml|\d{2}(\.\d)?|\d+\s?(cm|ml|g|kg|l))$/i;
const isSize = (v: string) => SIZE_RE.test(v.trim());

/** Valeurs d'options d'une variante : champ optionValues, sinon nom découpé (« Noir / 41 ») avec titres déduits (Taille, Couleur). */
function variantOptions(v: ProductVariant): { optionName: string; value: string }[] {
  if (v.optionValues && v.optionValues.length > 0) return v.optionValues;
  const label = (v.title || v.name || "").trim();
  const parts = label.split(/\s+\/\s+|\s+-\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    return parts.map((value, i) => ({
      optionName: isSize(value) ? "Taille" : parts.some((p, j) => j !== i && isSize(p)) ? "Couleur" : `Option ${i + 1}`,
      value,
    }));
  }
  const pref = label.match(/^(taille|couleur|pointure|size|color)\s+(.+)$/i);
  if (pref) {
    const n = pref[1].toLowerCase();
    const name = n === "size" ? "Taille" : n === "color" ? "Couleur" : n[0].toUpperCase() + n.slice(1);
    return [{ optionName: name, value: pref[2].trim() }];
  }
  return [{ optionName: isSize(label) ? "Taille" : "Variante", value: label || "Standard" }];
}

export function getVariantOptionGroups(variants: ProductVariant[]): VariantOptionGroup[] {
  const groups = new Map<string, string[]>();
  for (const v of variants) {
    for (const o of variantOptions(v)) {
      const list = groups.get(o.optionName) || [];
      if (!list.includes(o.value)) list.push(o.value);
      groups.set(o.optionName, list);
    }
  }
  return Array.from(groups, ([name, values]) => ({ name, values }));
}

/** Photo d'une valeur d'option (ex. « Orange ») : celle de la première variante qui la porte et a une photo. */
function imageForValue(variants: ProductVariant[], groupName: string, value: string): string | undefined {
  const match = variants.find(
    (v) => v.image && variantOptions(v).some((o) => o.optionName === groupName && o.value === value),
  );
  return match?.image;
}

/**
 * Sélecteur de variantes façon Shopify : un groupe par option (Couleur, Taille…).
 * Si les valeurs d'une option ont des photos (ex. couleurs), elles s'affichent en vignettes avec leur nom ;
 * sinon, boutons texte. Un produit = une seule page ; la combinaison choisie désigne la variante commandée.
 */
export function VariantPicker({
  variants,
  selectedVariantId,
  onChange,
}: {
  variants: ProductVariant[];
  selectedVariantId: string;
  onChange: (variantId: string) => void;
}) {
  const groups = useMemo(() => getVariantOptionGroups(variants), [variants]);
  const selected = variants.find((v) => v.id === selectedVariantId) || variants[0];
  const selectedMap = new Map(variantOptions(selected).map((o) => [o.optionName, o.value]));

  // Un seul groupe « Variante » avec une seule valeur : rien à choisir
  if (groups.length === 0 || (groups.length === 1 && groups[0].values.length < 2)) return null;

  const choose = (groupName: string, value: string) => {
    const wanted = new Map(selectedMap);
    wanted.set(groupName, value);
    const exact = variants.find((v) =>
      variantOptions(v).every((o) => wanted.get(o.optionName) === o.value),
    );
    const fallback = variants.find((v) => variantOptions(v).some((o) => o.optionName === groupName && o.value === value));
    const next = exact || fallback;
    if (next) onChange(next.id);
  };

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const withImages = g.values.some((val) => imageForValue(variants, g.name, val));
        const active = (val: string) => selectedMap.get(g.name) === val;

        if (withImages) {
          return (
            <div key={g.name} className="space-y-2">
              <p className="text-sm font-semibold text-[var(--sf-ink,#0A1F10)]">
                {g.name === "Variante" ? "Choisir" : g.name} :{" "}
                <span className="font-normal">{selectedMap.get(g.name) || ""}</span>
              </p>
              <div className="flex flex-wrap gap-3">
                {g.values.map((val) => {
                  const img = imageForValue(variants, g.name, val);
                  const isActive = active(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => choose(g.name, val)}
                      className="flex w-[84px] cursor-pointer flex-col items-center gap-1.5 sm:w-[96px]"
                    >
                      <span
                        className={cn(
                          "block aspect-square w-full overflow-hidden rounded-xl border-2 bg-white transition-colors",
                          isActive
                            ? "border-[var(--sf-primary,#0B4A14)]"
                            : "border-[var(--sf-line,#B9D6BE)] hover:border-[var(--sf-primary,#0B4A14)]",
                        )}
                      >
                        {img ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={img} alt={val} loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-xs text-[var(--sf-ink,#12301A)]">
                            {val}
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "text-sm text-[var(--sf-ink,#12301A)]",
                          isActive ? "font-bold" : "font-medium",
                        )}
                      >
                        {val}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        }

        return (
          <div key={g.name} className="space-y-2">
            <p className="text-sm font-semibold text-[var(--sf-ink,#0A1F10)]">{g.name === "Variante" ? "Choisir" : g.name}</p>
            <div className="flex flex-wrap gap-2">
              {g.values.map((val) => {
                const isActive = active(val);
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => choose(g.name, val)}
                    className={cn(
                      "min-h-[44px] min-w-[48px] cursor-pointer rounded-xl border px-4 text-base transition-colors",
                      isActive
                        ? "border-[var(--sf-primary,#0B4A14)] bg-[var(--sf-soft,#E9F4EC)] text-[var(--sf-ink,#0A1F10)]"
                        : "border-[var(--sf-line,#B9D6BE)] bg-white text-[var(--sf-ink,#12301A)] hover:border-[var(--sf-primary,#0B4A14)]",
                    )}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
