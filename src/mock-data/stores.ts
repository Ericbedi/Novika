import { Store } from "@/server/data/types";

export const MOCK_STORES: Store[] = [];

/** Valeur neutre affichée le temps de lire la session : aucune identité réelle n'est embarquée dans l'application. */
export const CURRENT_USER = {
  id: "",
  name: "Mon compte",
  email: "",
  avatar: "",
  initials: "M",
  defaultRole: "owner" as const,
};
