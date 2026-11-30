import {
  MessageTemplate,
  StorefrontTheme,
  TrackingTokenInfo,
} from "@/server/data/vague1-types";

// Jetons de suivi
export const MOCK_TRACKING_TOKENS: TrackingTokenInfo[] = [];

// Modèles de messages prédéfinis pour WhatsApp
export const MOCK_MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: "tpl_tracking",
    storeId: "store_lome_01",
    title: "Lien de suivi client",
    category: "delivery_tracking",
    bodyTemplate:
      "Bonjour {client} ! 📦 Votre commande {produit} ({montant}) a bien été prise en compte par {boutique}. Vous pouvez suivre son statut en temps réel ici : {lien_suivi}. Merci pour votre confiance !",
    variables: ["client", "produit", "montant", "boutique", "lien_suivi"],
    isDefault: true,
    createdAt: "2026-11-01T00:00:00Z",
  },
  {
    id: "tpl_confirm",
    storeId: "store_lome_01",
    title: "Confirmation de rendez-vous livraison",
    category: "confirmation",
    bodyTemplate:
      "Bonjour {client}, nous confirmons votre livraison pour {produit} demain. Le montant à remettre au livreur est de {montant} (paiement à la livraison). Êtes-vous bien disponible à {ville} ?",
    variables: ["client", "produit", "montant", "ville"],
    isDefault: true,
    createdAt: "2026-11-01T00:00:00Z",
  },
  {
    id: "tpl_followup",
    storeId: "store_lome_01",
    title: "Relance injoignable",
    category: "followup",
    bodyTemplate:
      "Bonjour {client}, nous avons essayé de vous joindre au sujet de votre commande de {produit}. Pouvez-vous nous confirmer votre disponibilité ou un créneau qui vous arrange ? Merci !",
    variables: ["client", "produit"],
    isDefault: true,
    createdAt: "2026-11-01T00:00:00Z",
  },
  {
    id: "tpl_pricing",
    storeId: "store_lome_01",
    title: "Offre promotionnelle & Tarif",
    category: "pricing",
    bodyTemplate:
      "Bonjour {client} ! Le pack {produit} est actuellement au tarif promotionnel de {montant} avec livraison offerte. Paiement en espèces à la livraison. Voulez-vous qu'on vous l'expédie aujourd'hui ?",
    variables: ["client", "produit", "montant"],
    isDefault: false,
    createdAt: "2026-11-01T00:00:00Z",
  },
];

// Catalogue des 5 Thèmes validés pour la vitrine en ligne (K5)
export const MOCK_THEMES_CATALOG: StorefrontTheme[] = [
  {
    id: "banner_hero",
    name: "Bannière Hero Impact",
    tagline: "Présentation dynamique avec visuel plein écran immersif",
    description:
      "Parfait pour les lancements mono-produit et les offres phares avec une vidéo ou grande photo en arrière-plan.",
    badge: "Le plus immersif",
    previewThumbnail: "/themes/theme-banner-hero.png",
    primaryColor: "#111111",
    backgroundColor: "#F3EFE6",
    fontFamily: "Poppins",
    layoutStyle: "hero_banner",
    features: ["Hero vidéo/photo plein format", "Compte à rebours promotionnel", "Bandeau d'avantages réassurance"],
  },
  {
    id: "visual_gallery",
    name: "Galerie Visuelle",
    tagline: "Mise en avant visuelle façon boutique lifestyle",
    description:
      "Idéal pour la beauté, les cosmétiques et les vêtements avec carrousels photos et zooms produits instantanés.",
    badge: "Mode & Beauté",
    previewThumbnail: "/themes/theme-visual-gallery.png",
    primaryColor: "#059669",
    backgroundColor: "#FAF8F5",
    fontFamily: "Poppins",
    layoutStyle: "grid_masonry",
    features: ["Grille photo responsive", "Avis clients en carrousel", "Filtre par collection express"],
  },
  {
    id: "editorial",
    name: "Éditorial & Storytelling",
    tagline: "Racontez l'histoire et les bienfaits de vos produits",
    description:
      "Conçu pour valoriser les produits naturels, santé et bien-être avec typographie soignée et témoignages détaillés.",
    badge: "Santé & Bio",
    previewThumbnail: "/themes/theme-editorial.png",
    primaryColor: "#92400E",
    backgroundColor: "#FFFBEB",
    fontFamily: "Poppins",
    layoutStyle: "split_editorial",
    features: ["Sections avant/après", "Bloc ingrédients & certifications", "Guide d'utilisation interactif"],
  },
  {
    id: "express_cod",
    name: "Vitrine Express COD",
    tagline: "Tunnel ultra-rapide optimisé pour la commande mobile",
    description:
      "Optimisé pour maximiser le taux de conversion en Afrique francophone avec bouton WhatsApp persistant et formulaire COD 1 clic.",
    badge: "Conversion Maximale",
    previewThumbnail: "/themes/theme-express-cod.png",
    primaryColor: "#2563EB",
    backgroundColor: "#F8FAFC",
    fontFamily: "Poppins",
    layoutStyle: "sticky_conversion",
    features: ["Sticky CTA Commander en bas d'écran", "Formulaire COD 3 champs", "Badge livraison 24h garanti"],
  },
  {
    id: "minimal_modern",
    name: "Minimaliste Moderne",
    tagline: "Clarté, sobriété et fluidité extrême",
    description:
      "Un design épuré noir, blanc et beige qui charge instantanément même sur réseau mobile 3G.",
    badge: "Ultra Rapide",
    previewThumbnail: "/themes/theme-minimal-modern.png",
    primaryColor: "#18181B",
    backgroundColor: "#FFFFFF",
    fontFamily: "Poppins",
    layoutStyle: "zen_minimal",
    features: ["Temps de chargement < 500ms", "Mode données réduites natif", "Contraste élevé lisible en plein soleil"],
  },
];
