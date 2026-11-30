import {
  OrderFormSettings,
  QuantityOffer,
  ProductPageSection,
  ProductThemePalette,
  ShopGuarantee,
  ProductReview,
} from "@/server/data/product-page-types";

export const MOCK_ORDER_FORM_SETTINGS: OrderFormSettings = {
  id: "ofs_lome_glow",
  storeId: "store_lome_glow",
  title: "Remplissez le formulaire pour confirmer votre commande",
  warningText: "Réservé aux personnes disponibles pour recevoir et payer leur commande à la livraison.",
  isWarningEnabled: true,
  offerBadgeText: "Offre Spéciale COD",
  requireCommitmentCheckbox: true,
  commitmentCheckboxText: "Je confirme être disponible et prêt à payer à la réception",
  reassuranceMicrotexts: [
    "Vous vérifiez votre colis avant de payer",
    "Notre équipe vous appelle sous 15 min pour valider",
    "Paiement 100% en espèces ou Mobile Money à la remise",
  ],
  showEmailField: false,
  showDistrictField: true,
  showDeliveryInstructions: true,
  servedCountries: ["TG", "CI", "BJ", "SN"],
  shippingFeesByCity: {
    "Lomé": 1000,
    "Lomé (Banlieue)": 1500,
    "Abidjan": 2000,
    "Abidjan (Périphérie)": 2500,
    "Cotonou": 1500,
    "Dakar": 2500,
  },
  abandonedCartCaptureEnabled: true,
  abandonedCartConsentNotice: "En renseignant votre numéro, vous acceptez d'être recontacté en cas d'interruption.",
};

export const MOCK_QUANTITY_OFFERS: QuantityOffer[] = [
  {
    id: "qo_coffee_1",
    productId: "prod_coffee",
    quantity: 1,
    label: "1 Boîte — Traitement d'essai (15 jours)",
    unitPrice: 14900,
    totalPrice: 14900,
    savingsAmount: 0,
    isDefault: false,
  },
  {
    id: "qo_coffee_2",
    productId: "prod_coffee",
    quantity: 2,
    label: "2 Boîtes — Cure Recommandée (1 mois)",
    badge: "Le plus populaire (-17%)",
    unitPrice: 12450,
    totalPrice: 24900,
    savingsAmount: 4900,
    isDefault: true,
  },
  {
    id: "qo_coffee_3",
    productId: "prod_coffee",
    quantity: 3,
    label: "3 Boîtes — Cure Complète Vitalité (2 mois)",
    badge: "Meilleure offre (-26%)",
    unitPrice: 10967,
    totalPrice: 32900,
    savingsAmount: 11800,
    isDefault: false,
  },
];

export const MOCK_PRODUCT_SECTIONS: ProductPageSection[] = [
  {
    id: "countdown_banner",
    title: "Bandeau d'offre avec compte à rebours",
    isEnabled: true,
    order: 1,
    content: {
      headline: "Offre Spéciale Fin de Stock : -30% sur le pack 2 boîtes aujourd'hui",
      endDate: "2026-11-20T23:59:59Z", // Vraie date de fin définie par le vendeur
    },
  },
  {
    id: "header_purchase",
    title: "En-tête & Colonne d'achat",
    isEnabled: true,
    order: 2,
    content: {
      shortPromise: "Énergie propre, concentration maximale et zéro coup de fatigue grâce aux champignons adaptogènes.",
      crossedPrice: 29800,
      realPrice: 24900,
    },
  },
  {
    id: "reassurance_banner",
    title: "Bandeau de réassurance (4 piliers)",
    isEnabled: true,
    order: 3,
    content: {
      items: [
        { icon: "Truck", title: "Paiement à la livraison", subtitle: "Espèces ou Mobile Money" },
        { icon: "ShieldCheck", title: "Vérifiez avant de payer", subtitle: "Ouvrez le colis devant le livreur" },
        { icon: "Clock", title: "Livraison 24h à 48h", subtitle: "Lomé, Abidjan, Cotonou" },
        { icon: "CheckCircle2", title: "100% Naturel & Bio", subtitle: "Sans effets secondaires" },
      ],
    },
  },
  {
    id: "use_cases",
    title: "Où avez-vous mal ? / Pour quels usages ?",
    isEnabled: true,
    order: 4,
    content: {
      question: "Ce café est spécialement formulé pour vous si :",
      cases: [
        { icon: "BatteryLow", label: "Coups de barre à 14h", text: "Vous manquez d'énergie après le déjeuner et avez du mal à vous concentrer." },
        { icon: "Brain", label: "Brouillard mental au travail", text: "Difficulté à mémoriser et à maintenir votre attention pendant les réunions." },
        { icon: "HeartPulse", label: "Palpitations avec le café ordinaire", text: "Le café traditionnel vous donne des aigreurs d'estomac ou des tremblements." },
        { icon: "ShieldAlert", label: "Stress et charge mentale", text: "Besoin de rester calme et lucide face aux imprévus quotidiens." },
      ],
    },
  },
  {
    id: "quick_proofs",
    title: "Preuves rapides & Chiffres réels",
    isEnabled: true,
    order: 5,
    content: {
      deliveredCount: 1420,
      averageRating: 4.8,
      featuredTestimonials: [
        { name: "Awa T.", city: "Abidjan (Cocody)", quote: "Fini la fatigue de 15h au bureau. Je me sens légère et concentrée toute la journée !" },
        { name: "Dr. Mensah", city: "Lomé", quote: "Excellente alternative au café noir acide. Très digeste et sans palpitations." },
        { name: "Mamadou D.", city: "Dakar", quote: "Livré en 24h à Mermoz. Le goût est doux et l'effet est immédiat." },
      ],
    },
  },
  {
    id: "product_promise",
    title: "Promesse du produit",
    isEnabled: true,
    order: 6,
    content: {
      headline: "La puissance ancestrale des champignons adaptogènes dans votre tasse matinale.",
      body: "Contrairement au café ordinaire qui provoque un pic d'excitation suivi d'un crash énergétique, le Café Bio Vitality combine du café arabica d'altitude avec du Reishi et du Cordyceps pour une énergie stable pendant 8 heures d'affilée.",
    },
  },
  {
    id: "problem_solution",
    title: "Le problème & La solution",
    isEnabled: true,
    order: 7,
    content: {
      problemPoints: [
        "Le café classique irrite l'estomac et épuise vos glandes surrénales.",
        "Les boissons énergisantes industrielles sont bourrées de sucres raffinés néfastes.",
        "Le stress chronique baisse votre système immunitaire et altère votre sommeil.",
      ],
      solutionBody: "Notre formule 100% naturelle associe le champignon Reishi (protecteur immunitaire) et le Cordyceps (oxygénation cellulaire) pour revitaliser votre corps sans aucun effet néfaste.",
    },
  },
  {
    id: "quantity_offers_repeat",
    title: "Offres de quantité (Rappel)",
    isEnabled: true,
    order: 8,
    content: {},
  },
  {
    id: "detailed_benefits",
    title: "Bénéfices détaillés (6 points clés)",
    isEnabled: true,
    order: 9,
    content: {
      benefits: [
        { icon: "Zap", title: "Énergie continue 8H", desc: "Aucun pic de stress ni de coup de fatigue brutal." },
        { icon: "Sparkles", title: "Concentration laser", desc: "Clarté mentale pour entrepreneurs, cadres et étudiants." },
        { icon: "Smile", title: "Zéro brûlure d'estomac", desc: "Acidité neutralisée par les extraits fongiques doux." },
        { icon: "Shield", title: "Défenses immunitaires", desc: "Riche en bêta-glucanes antioxydants puissants." },
        { icon: "Moon", title: "N'altère pas le sommeil", desc: "Peut être consommé l'après-midi sans insomnie." },
        { icon: "Check", title: "Préparation instantanée", desc: "1 sachet dans de l'eau chaude, prêt en 10 secondes." },
      ],
    },
  },
  {
    id: "how_to_use",
    title: "Mode d'emploi en 3 étapes",
    isEnabled: true,
    order: 10,
    content: {
      steps: [
        { step: 1, title: "Versez 1 sachet", desc: "Dans votre tasse ou mug préféré." },
        { step: 2, title: "Ajoutez 150ml d'eau chaude", desc: "Non bouillante (environ 80°C pour préserver les nutriments)." },
        { step: 3, title: "Mélangez et savourez", desc: "Buvez le matin ou 30 min avant votre session de travail." },
      ],
    },
  },
  {
    id: "warranties_delivery",
    title: "Garanties & Délais de livraison",
    isEnabled: true,
    order: 11,
    content: {
      cards: [
        { title: "Paiement à la livraison", desc: "Vous ne payez rien d'avance. Réglez au livreur après contrôle du colis." },
        { title: "Délais par ville", desc: "Lomé : 24h · Abidjan : 24h à 48h · Cotonou : 24h · Dakar : 48h." },
        { title: "Qualité & Authenticité", desc: "Produit scellé en usine, traçabilité des lots et date de péremption garantie." },
        { title: "Confirmation téléphonique", desc: "Notre service client vous appelle systématiquement avant tout départ de coursier." },
      ],
    },
  },
  {
    id: "faq",
    title: "Foire Aux Questions (FAQ)",
    isEnabled: true,
    order: 12,
    content: {
      questions: [
        { q: "Le goût ressemble-t-il à des champignons ?", a: "Non, absolument pas ! Il a le goût réconfortant d'un excellent café arabica gourmand, doux et crémeux." },
        { q: "Comment se passe le paiement ?", a: "Vous payez le livreur en espèces ou via Mobile Money (Wave, Orange, MTN, Moov) au moment où il vous remet le colis." },
        { q: "Puis-je ouvrir et vérifier le colis ?", a: "Oui, tout à fait ! Nous encourageons nos clients à vérifier le paquet avant d'effectuer le paiement." },
        { q: "Est-ce adapté aux femmes enceintes ?", a: "Comme pour toute boisson contenant de la caféine, demandez conseil à votre médecin avant consommation." },
      ],
    },
  },
  {
    id: "legal_disclaimer",
    title: "Avertissement légal & Mentions",
    isEnabled: true,
    order: 13,
    content: {
      text: "Ce produit est un complément nutritionnel naturel et ne constitue pas un médicament. Il ne remplace en aucun cas un traitement médical ni l'avis d'un professionnel de santé.",
    },
  },
  {
    id: "customer_reviews",
    title: "Avis clients vérifiés",
    isEnabled: true,
    order: 14,
    content: {},
  },
  {
    id: "order_form_repeat",
    title: "Formulaire de commande répété",
    isEnabled: true,
    order: 15,
    content: {},
  },
];

export const MOCK_SHOP_GUARANTEES: ShopGuarantee[] = [
  {
    id: "gua_cod",
    storeId: "store_lome_glow",
    type: "cod",
    title: "Paiement à la livraison",
    shortDescription: "Payez en espèces ou Mobile Money à la réception de votre colis.",
    fullTerms: "Réglez directement au livreur une fois le colis en main.",
    iconName: "Truck",
    isEnabled: true,
    displayOrder: 1,
  },
  {
    id: "gua_inspection",
    storeId: "store_lome_glow",
    type: "inspection",
    title: "Vérification avant paiement",
    shortDescription: "Contrôlez l'état de vos articles devant le coursier.",
    fullTerms: "Vous avez le droit d'ouvrir le carton et de vérifier le scellé avant de payer.",
    iconName: "ShieldCheck",
    isEnabled: true,
    displayOrder: 2,
  },
  {
    id: "gua_delivery",
    storeId: "store_lome_glow",
    type: "delivery_time",
    title: "Livraison express 24h/48h",
    shortDescription: "Expédition rapide à Lomé, Abidjan, Cotonou et Dakar.",
    fullTerms: "Livré en 24h ouvrées en centre-ville, 48h en périphérie.",
    iconName: "Clock",
    isEnabled: true,
    displayOrder: 3,
  },
  {
    id: "gua_call",
    storeId: "store_lome_glow",
    type: "phone_confirmation",
    title: "Confirmation par appel",
    shortDescription: "Une closeuse dédiée vous appelle pour valider le créneau.",
    fullTerms: "Aucun colis n'est expédié sans accord téléphonique préalable.",
    iconName: "PhoneCall",
    isEnabled: true,
    displayOrder: 4,
  },
];

export const MOCK_PRODUCT_REVIEWS: ProductReview[] = [];
