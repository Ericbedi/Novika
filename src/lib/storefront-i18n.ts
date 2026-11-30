/** Langue de la vitrine : le propriétaire choisit « fr » ou « en » dans Réglages. Ses propres textes (produits, titres, étiquettes saisies) restent tels qu'il les a écrits. */
export type StoreLang = "fr" | "en";

export const STORE_LANGS: { value: StoreLang; label: string }[] = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
];

export function normalizeLang(v: unknown): StoreLang {
  return v === "en" ? "en" : "fr";
}

const EN: Record<string, string> = {
  "Ce code promo est invalide ou expiré.": "This promo code is invalid or has expired.",
  "Vérification impossible. Réessayez.": "Could not check the code. Please try again.",
  "Ce produit est actuellement en rupture de stock. Les commandes sont temporairement désactivées.": "This product is currently out of stock. Orders are temporarily disabled.",
  "Désolé, la livraison est actuellement indisponible dans cette ville.": "Sorry, delivery is currently unavailable in this city.",
  "Veuillez renseigner votre nom et prénom.": "Please enter your full name.",
  "Veuillez saisir un numéro de téléphone valide d'au moins 8 chiffres.": "Please enter a valid phone number of at least 8 digits.",
  "Veuillez indiquer votre adresse ou un point de repère précis.": "Please give your address or a precise landmark.",
  "Une commande similaire existe déjà.": "A similar order already exists.",
  "Une erreur est survenue lors de la validation.": "Something went wrong while validating your order.",
  "Votre commande n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez.": "Your order could not be saved. Check your connection and try again.",
  "Erreur réseau. Veuillez réessayer.": "Network error. Please try again.",
  "Nous vous appelons": "We call you",
  "Vous réglez avant l'envoi": "You pay before shipping",
  "Vous récupérez le colis": "You collect your parcel",
  "Il vous attend au point relais de votre ville.": "It waits for you at the pickup point in your city.",
  "Nous vous livrons": "We deliver to you",
  "Vous payez à la réception": "You pay on delivery",
  "Et maintenant ?": "What happens next?",
  "Économie sur la formule": "Savings on the offer",
  "Code promo": "Promo code",
  "Total à régler avant l'envoi": "Total to pay before shipping",
  "Total à payer à la livraison": "Total to pay on delivery",
  "Confirmer sur WhatsApp": "Confirm on WhatsApp",
  "Fermer, j'attends l'appel": "Close, I'll wait for the call",
  "Merci pour votre commande": "Thank you for your order",
  "Résumé de la commande": "Order summary",
  "Commande similaire déjà enregistrée aujourd'hui": "A similar order was already placed today",
  "Nom complet": "Full name",
  "Ex. : Awa Koné": "e.g. Ama Mensah",
  "Téléphone": "Phone",
  "Sélectionner le pays": "Select the country",
  "Ville de livraison": "Delivery city",
  "Votre ville de livraison": "Your delivery city",
  "Zone d'expédition interurbaine (3 à 5 jours)": "Inter-city shipping zone (3 to 5 days)",
  "Livraison indisponible dans cette ville": "Delivery unavailable in this city",
  "Nous ne desservons pas encore cette localité. Veuillez sélectionner une ville voisine ou nous contacter directement sur WhatsApp.": "We do not serve this area yet. Please choose a nearby city or contact us directly on WhatsApp.",
  "Adresse exacte ou point de repère": "Exact address or landmark",
  "Ex: Près de la Pharmacie de la Paix, maison clôturée...": "e.g. Near the Peace Pharmacy, fenced house...",
  "Informations complémentaires": "Additional information",
  "Précisions pour la livraison": "Delivery details",
  "Pour recevoir votre reçu par e-mail": "To receive your receipt by email",
  "Je confirme ma commande et je m'engage à payer sous 24h par Mobile Money pour que mon colis soit expédié.": "I confirm my order and agree to pay within 24 hours by Mobile Money so that my parcel is shipped.",
  "J'ai un code promo": "I have a promo code",
  "Appliquer": "Apply",
  "Vérification": "Checking",
  "Commander et payer avant expédition": "Order and pay before shipping",
  "Utilisées uniquement pour votre livraison.": "Used only for your delivery.",
  "Commander rapidement": "Order quickly",
  "Paiement à la livraison": "Cash on delivery",
  "Envoi de la commande": "Sending your order",
  "Vérifiez avant de payer": "Check before you pay",
  "Vous voyez le colis avant de régler": "You see the parcel before paying",
  "Nos engagements": "Our commitments",
  "Paiement à la livraison — vous ne payez qu'après réception": "Cash on delivery: you only pay once you receive your order",
  "Vérifiez votre colis devant le livreur avant de payer": "Check your parcel with the rider before paying",
  "Discuter sur WhatsApp": "Chat on WhatsApp",
  "Choisissez votre formule": "Choose your offer",
  "Pourquoi vous allez l'aimer": "Why you will love it",
  "Questions fréquentes": "Frequently asked questions",
  "Comment fonctionne le paiement à la livraison ?": "How does cash on delivery work?",
  "Vous passez commande via le formulaire sans payer d'avance. Notre livreur vous contacte avant son passage. Vous vérifiez le produit et vous payez en espèces ou par Mobile Money.": "You place your order through the form without paying in advance. Our rider contacts you before coming. You check the product and pay in cash or by Mobile Money.",
  "Puis-je changer d'avis ?": "Can I change my mind?",
  "Oui, notre équipe de suivi vous appelle pour valider vos disponibilités et votre adresse. Vous pouvez confirmer ou annuler sans aucun frais.": "Yes, our follow-up team calls you to confirm your availability and address. You can confirm or cancel at no cost.",
};

/** Retourne la fonction de traduction : texte français d'origine → texte de la langue choisie (français si absent). */
export function makeTr(lang: StoreLang) {
  return (fr: string): string => (lang === "en" ? EN[fr] ?? fr : fr);
}
