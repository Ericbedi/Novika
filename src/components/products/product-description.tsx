"use client";

import React, { useMemo } from "react";
import { cn } from "@/lib/utils";
import { sanitizeProductDescription } from "@/lib/server-html-sanitizer";

interface ProductDescriptionProps {
  html: string;
  productTitle?: string;
  className?: string;
  themePrimaryColor?: string;
  isStorefront?: boolean;
}

/**
 * Typographie de la description : texte plus grand et titres de niveau 1 à 6, identiques dans l'éditeur,
 * l'aperçu et la vitrine (mobile et ordinateur).
 */
export const DESCRIPTION_TYPOGRAPHY = [
  "text-[17px] sm:text-[19px] leading-[1.8] text-[#111111] break-words",
  "[&_p]:mb-5 [&_p:last-child]:mb-0",
  // Texte courant aligné à gauche, comme Shopify : pas de justification (mots étirés) ni de centrage forcé par un ancien réglage
  "[&_p]:!text-left [&_li]:!text-left [&_blockquote]:!text-left",
  // Titre 1 à Titre 6 (le niveau 1 est rendu en <h2 data-title-level='1'> sur la vitrine : un seul <h1> par page pour le référencement)
  "[&_h1]:text-[2rem] sm:[&_h1]:text-[2.6rem] [&_h1]:leading-[1.15] [&_h1]:font-black [&_h1]:tracking-tight [&_h1]:mt-8 [&_h1]:mb-4",
  "[&_h2[data-title-level='1']]:text-[2rem] sm:[&_h2[data-title-level='1']]:text-[2.6rem] [&_h2[data-title-level='1']]:leading-[1.15] [&_h2[data-title-level='1']]:font-black",
  "[&_h2]:text-[1.6rem] sm:[&_h2]:text-[2.1rem] [&_h2]:leading-[1.2] [&_h2]:font-extrabold [&_h2]:tracking-tight [&_h2]:mt-7 [&_h2]:mb-3.5",
  "[&_h3]:text-[1.35rem] sm:[&_h3]:text-[1.7rem] [&_h3]:leading-[1.25] [&_h3]:font-bold [&_h3]:mt-6 [&_h3]:mb-3",
  "[&_h4]:text-[1.15rem] sm:[&_h4]:text-[1.4rem] [&_h4]:leading-[1.3] [&_h4]:font-bold [&_h4]:mt-5 [&_h4]:mb-2.5",
  "[&_h5]:text-[1.05rem] sm:[&_h5]:text-[1.2rem] [&_h5]:leading-[1.35] [&_h5]:font-bold [&_h5]:mt-4 [&_h5]:mb-2",
  "[&_h6]:text-[0.95rem] sm:[&_h6]:text-[1.05rem] [&_h6]:leading-[1.4] [&_h6]:font-bold [&_h6]:mt-4 [&_h6]:mb-2",
  "[&_h1:first-child]:mt-0 [&_h2:first-child]:mt-0 [&_h3:first-child]:mt-0",
  "[&_h1]:text-[#111111] [&_h2]:text-[#111111] [&_h3]:text-[#111111] [&_h4]:text-[#111111] [&_h5]:text-[#111111] [&_h6]:text-[#111111]",
].join(" ");

/**
 * Composant unique de rendu de la description produit Kelio (Prompt 17-F, 2).
 * Assure un affichage identique, responsive, élégant et sécurisé sur :
 * - La vitrine client publique
 * - L'aperçu en direct dans l'éditeur de fiche produit
 * - Mobile (iPhone 13 / 390px) et Desktop
 */
export function ProductDescription({
  html,
  productTitle = "Produit",
  className,
  isStorefront = true,
}: ProductDescriptionProps) {
  // Assainissement strict pour garantir qu'aucun code malveillant ne s'affiche
  const sanitizedHtml = useMemo(() => {
    if (!html) return "";
    const report = sanitizeProductDescription(html, { productTitle });
    return report.cleanedHtml
      .replace(/<h1(\s[^>]*)?>/gi, "<h2 data-title-level=\"1\"$1>")
      .replace(/<\/h1>/gi, "</h2>");
  }, [html, productTitle]);

  if (!sanitizedHtml) {
    return (
      <div className={cn("text-sm text-[#7A7A7A] italic py-4", className)}>
        Aucune description détaillée disponible pour ce produit.
      </div>
    );
  }

  return (
    <div
      data-testid="novika-product-description"
      className={cn(
        "novika-product-description selection:bg-amber-100 selection:text-black",
        DESCRIPTION_TYPOGRAPHY,
        // Listes à puces et numérotées margées
        "[&>ul]:list-disc [&>ul]:pl-5 [&>ul]:space-y-2 [&>ul]:my-4 [&>ul>li]:leading-[1.7]",
        "[&>ol]:list-decimal [&>ol]:pl-5 [&>ol]:space-y-2 [&>ol]:my-4 [&>ol>li]:leading-[1.7]",
        // Gras, italique et souligné
        "[&_strong]:font-bold [&_strong]:text-[#111111]",
        "[&_em]:italic",
        "[&_u]:underline [&_u]:decoration-1 [&_u]:underline-offset-2",
        // Centrage de blocs sûrs
        "[&_[data-align=center]]:text-center [&_[data-align=center]]:mx-auto",
        // Images centrées, largeur max 100 %, coins arrondis
        "[&_img]:max-w-full [&_img]:h-auto [&_img]:mx-auto [&_img]:block [&_img]:rounded-2xl [&_img]:my-5 [&_img]:shadow-xs",
        // Images de la description affichées entières : pas de recadrage, pas d'arrondi qui masque les bords
        "[&_img]:!aspect-auto [&_img]:!object-contain [&_img]:!rounded-none",
        // Sur téléphone : pleine largeur (tailles du bureau ignorées)
        "max-sm:[&_img]:!w-full max-sm:[&_img]:!max-w-none max-sm:[&_img]:!my-3",
        // Rognage non destructif des images (data-ratio / data-pos / data-size) — identique sur mobile et ordinateur
        "[&_img[data-ratio]]:w-full [&_img[data-ratio]]:object-cover",
        "[&_img[data-ratio='1-1']]:aspect-square [&_img[data-ratio='4-3']]:aspect-[4/3] [&_img[data-ratio='3-4']]:aspect-[3/4] [&_img[data-ratio='16-9']]:aspect-video",
        "[&_img[data-pos='top']]:object-top [&_img[data-pos='bottom']]:object-bottom",
        "[&_img[data-size='small']]:max-w-[260px] [&_img[data-size='medium']]:max-w-[420px]",
        "[&_img[data-size='w25']]:w-1/4 [&_img[data-size='w50']]:w-1/2 [&_img[data-size='w75']]:w-3/4 [&_img[data-size^='w']]:h-auto",
        // Alignement d'une image seule (gauche, centre, droite)
        "[&_img[data-align='left']]:mr-auto [&_img[data-align='left']]:ml-0 [&_img[data-align='right']]:ml-auto [&_img[data-align='right']]:mr-0 [&_img[data-align='center']]:mx-auto",
        // Rognage par la poignée du bas (hauteur en % de la largeur)
        "[&_img[data-crop]]:w-full [&_img[data-crop]]:object-cover",
        "[&_img[data-crop='50']]:aspect-[2/1] [&_img[data-crop='75']]:aspect-[4/3] [&_img[data-crop='100']]:aspect-square [&_img[data-crop='125']]:aspect-[4/5] [&_img[data-crop='150']]:aspect-[2/3]",
        // Liens sécurisés
        "[&_a]:text-blue-600 hover:[&_a]:text-blue-700 [&_a]:underline [&_a]:underline-offset-2 [&_a]:font-medium [&_a]:transition-colors",
        // Tableaux responsives avec défilement horizontal automatique sur mobile
        "[&_table]:w-full [&_table]:border-collapse [&_table]:my-5 [&_table]:text-left [&_table]:text-xs sm:[&_table]:text-sm",
        "[&_thead]:bg-[#F9F7F2] [&_thead]:border-b-2 [&_thead]:border-[#E6E0D4]",
        "[&_th]:py-3 [&_th]:px-3.5 [&_th]:font-bold [&_th]:text-[#111111] [&_th]: [&_th]: [&_th]:text-xs",
        "[&_td]:py-2.5 [&_td]:px-3.5 [&_td]:border-b [&_td]:border-[#E6E0D4]/70",
        "[&_tr:last-child>td]:border-b-0",
        "[&_tbody>tr:hover]:bg-[#FAF8F5]/60",
        // Citations stylées
        "[&>blockquote]:border-l-4 [&>blockquote]:border-amber-500 [&>blockquote]:bg-amber-50/40 [&>blockquote]:py-2.5 [&>blockquote]:px-4 [&>blockquote]:my-4 [&>blockquote]:rounded-r-xl [&>blockquote]:italic [&>blockquote]:text-[#4A4A4A]",
        // Séparateurs discrets
        "[&>hr]:border-0 [&>hr]:border-t [&>hr]:border-[#E6E0D4] [&>hr]:my-6",
        // Iframes vidéo 16:9 responsives
        "[&_iframe]:w-full [&_iframe]:max-w-2xl [&_iframe]:aspect-video [&_iframe]:rounded-2xl [&_iframe]:mx-auto [&_iframe]:block [&_iframe]:my-5 [&_iframe]:shadow-sm",
        className
      )}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
}
