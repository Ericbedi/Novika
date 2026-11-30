import { z } from "zod";

/**
 * REGISTRE DES OUTILS CLAUDE (MCP).
 * ─────────────────────────────────
 * Une seule source de vérité : le serveur MCP, la page « Connecter à Claude » et les tests lisent ce fichier.
 * Pour donner une nouvelle capacité à Claude (nouvelle fonctionnalité Novika), il suffit d'ajouter UNE entrée ici :
 *   - `rpc`  : la fonction Supabase `*_server` à appeler (le secret et la boutique sont ajoutés automatiquement),
 *   - `input`: les paramètres acceptés (validés avec zod, le schéma JSON est généré tout seul),
 *   - `write`: true si l'outil modifie des données (il n'est alors proposé qu'aux boutiques en mode « modifications »,
 *              et Claude demande une validation avant chaque appel).
 * Aucune suppression définitive n'est proposée.
 */

export type McpToolDef = {
  name: string;
  title: string;
  description: string;
  /** Famille affichée dans l'admin. */
  area: "Commandes" | "Produits & stock" | "Ventes & finances" | "Clients" | "Livraison" | "Boutique en ligne";
  write: boolean;
  rpc: string;
  /** Nom du paramètre « boutique » de la fonction Supabase. */
  slugParam: "p_slug" | "p_shop_slug";
  input: z.ZodObject<any>;
  /** Transforme les paramètres validés en paramètres de la fonction (sans secret ni boutique). */
  params?: (input: any) => Record<string, unknown>;
  /** Réduit/filtre la réponse (listes longues). */
  shape?: (data: any, input: any) => unknown;
};

const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const range = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Date de début AAAA-MM-JJ (défaut : il y a 30 jours)"),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Date de fin AAAA-MM-JJ (défaut : aujourd'hui)"),
});
const rangeParams = (i: any) => ({ p_from: i.from || day(-30), p_to: i.to || day(0) });
const paging = { limit: z.number().int().min(1).max(200).optional().describe("Nombre maximum de lignes (défaut 50)"), search: z.string().max(80).optional().describe("Texte à chercher (nom, téléphone, ville, numéro…)") };

/** Garde `limit` lignes d'une liste, filtre par texte, et indique le total. */
function listShape(key: string, filter?: (row: any, input: any) => boolean) {
  return (data: any, input: any) => {
    let rows: any[] = Array.isArray(data?.[key]) ? data[key] : [];
    const q = (input.search || "").toString().trim().toLowerCase();
    if (q) rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
    if (filter) rows = rows.filter((r) => filter(r, input));
    const total = rows.length;
    const limit = input.limit || 50;
    return { total, returned: Math.min(total, limit), [key]: rows.slice(0, limit) };
  };
}

export const ORDER_STATUSES = [
  "pending", "confirmed", "scheduled", "prepared", "shipped", "delivered", "failed", "cancelled",
  "returned", "unreachable", "postponed", "rejected", "rejected_invalid_number", "lost_unreachable", "pending_stock",
  "no_answer", "duplicate", "variant_unavailable",
] as const;

export const MCP_TOOLS: McpToolDef[] = [
  // ───── Lecture ─────
  {
    name: "list_orders", title: "Lister les commandes", area: "Commandes", write: false,
    description: "Commandes de la boutique (les plus récentes d'abord) avec client, ville, statut, montants, livreur et articles. Filtrable par statut, période ou texte.",
    rpc: "orders_list_server", slugParam: "p_shop_slug",
    input: z.object({
      status: z.enum(ORDER_STATUSES).optional().describe("Ne garder que ce statut"),
      since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Seulement depuis cette date AAAA-MM-JJ"),
      ...paging,
    }),
    shape: listShape("orders", (r, i) => (!i.status || r.status === i.status) && (!i.since || String(r.created_at).slice(0, 10) >= i.since)),
  },
  {
    name: "dashboard_stats", title: "Statistiques de la période", area: "Ventes & finances", write: false,
    description: "Chiffres clés de la période : commandes, chiffre d'affaires, taux de livraison, etc.",
    rpc: "dashboard_stats_server", slugParam: "p_slug", input: range, params: rangeParams,
  },
  {
    name: "finance_summary", title: "Résumé financier", area: "Ventes & finances", write: false,
    description: "Revenus, dépenses et bénéfice de la période.",
    rpc: "finance_summary_server", slugParam: "p_slug", input: range, params: rangeParams,
  },
  {
    name: "list_expenses", title: "Lister les dépenses", area: "Ventes & finances", write: false,
    description: "Dépenses enregistrées sur la période (pub, stock, salaire, loyer, transport, autre).",
    rpc: "expenses_list_server", slugParam: "p_slug", input: range, params: rangeParams,
  },
  {
    name: "live_metrics", title: "Activité en direct", area: "Ventes & finances", write: false,
    description: "Visiteurs et commandes du moment.",
    rpc: "live_metrics_server", slugParam: "p_slug", input: z.object({}),
  },
  {
    name: "visitor_stats", title: "Statistiques de visites", area: "Boutique en ligne", write: false,
    description: "Visiteurs de la vitrine sur la période.",
    rpc: "visitor_stats_server", slugParam: "p_slug", input: range, params: rangeParams,
  },
  {
    name: "list_products", title: "Lister les produits", area: "Produits & stock", write: false,
    description: "Produits de la boutique avec prix, variantes et statut de publication.",
    rpc: "admin_products_list_server", slugParam: "p_shop_slug", input: z.object({ ...paging }),
    shape: listShape("products", (r) => !r?.__deleted),
  },
  {
    name: "list_stock", title: "Voir le stock", area: "Produits & stock", write: false,
    description: "Niveaux de stock par produit.",
    rpc: "stock_list_server", slugParam: "p_slug", input: z.object({ ...paging }),
    shape: listShape("products"),
  },
  {
    name: "list_customers", title: "Lister les clients", area: "Clients", write: false,
    description: "Clients avec leur nombre de commandes.",
    rpc: "customers_list_server", slugParam: "p_slug", input: z.object({ ...paging }),
    shape: listShape("customers"),
  },
  {
    name: "list_abandoned_carts", title: "Paniers abandonnés", area: "Clients", write: false,
    description: "Paniers abandonnés à relancer.",
    rpc: "carts_list_server", slugParam: "p_slug", input: z.object({ ...paging }),
    shape: listShape("carts"),
  },
  {
    name: "list_riders", title: "Lister les livreurs", area: "Livraison", write: false,
    description: "Livreurs de la boutique.", rpc: "riders_list_server", slugParam: "p_slug", input: z.object({}),
  },
  {
    name: "list_delivery_rates", title: "Tarifs de livraison", area: "Livraison", write: false,
    description: "Frais de livraison par ville.", rpc: "rates_list_server", slugParam: "p_slug", input: z.object({}),
  },
  {
    name: "list_closers", title: "Lister les closers", area: "Commandes", write: false,
    description: "Closers (confirmation des commandes) et leurs résultats sur la période.",
    rpc: "closers_list_server", slugParam: "p_slug", input: range, params: rangeParams,
  },
  {
    name: "list_pages", title: "Pages de la boutique", area: "Boutique en ligne", write: false,
    description: "Pages personnalisées de la vitrine.", rpc: "shop_pages_list_server", slugParam: "p_slug", input: z.object({}),
  },
  {
    name: "list_domains", title: "Noms de domaine", area: "Boutique en ligne", write: false,
    description: "Domaines connectés à la boutique et leur statut.", rpc: "shop_domains_list_server", slugParam: "p_slug", input: z.object({}),
  },

  // ───── Modifications (jamais de suppression) ─────
  {
    name: "set_order_status", title: "Changer le statut d'une commande", area: "Commandes", write: true,
    description: "Change le statut d'une commande (ex. confirmed, shipped, delivered, cancelled). L'action est inscrite dans l'historique de la commande.",
    rpc: "order_set_status_server", slugParam: "p_shop_slug",
    input: z.object({
      order_number: z.string().min(1).max(60).describe("Numéro de commande tel qu'affiché"),
      status: z.enum(ORDER_STATUSES),
      note: z.string().max(300).optional().describe("Motif ou commentaire (conseillé pour un échec ou une annulation)"),
    }),
    params: (i) => ({ p_order_number: i.order_number, p_status: i.status, p_note: i.note ?? null, p_actor: "Claude (connecteur)" }),
  },
  {
    name: "assign_rider", title: "Affecter un livreur", area: "Livraison", write: true,
    description: "Affecte un livreur à une commande (utiliser list_riders pour trouver l'identifiant).",
    rpc: "order_assign_rider_server", slugParam: "p_slug",
    input: z.object({ order_number: z.string().min(1).max(60), rider_id: z.string().uuid() }),
    params: (i) => ({ p_order_number: i.order_number, p_rider_id: i.rider_id }),
  },
  {
    name: "assign_closer", title: "Affecter un closer", area: "Commandes", write: true,
    description: "Affecte un closer à une commande (utiliser list_closers pour trouver l'identifiant).",
    rpc: "order_assign_closer_server", slugParam: "p_slug",
    input: z.object({ order_number: z.string().min(1).max(60), closer_id: z.string().uuid() }),
    params: (i) => ({ p_order_number: i.order_number, p_closer_id: i.closer_id }),
  },
  {
    name: "adjust_stock", title: "Ajuster le stock d'un produit", area: "Produits & stock", write: true,
    description: "Fixe (set), ajoute (add) ou retire (remove) une quantité de stock pour un produit. Le mouvement est enregistré dans l'historique du stock.",
    rpc: "stock_adjust_server", slugParam: "p_slug",
    input: z.object({
      product_id: z.string().uuid().describe("Identifiant du produit (voir list_products)"),
      mode: z.enum(["set", "add", "remove"]),
      quantity: z.number().int().min(0).max(1000000),
      reason: z.enum(["inventory_adjustment", "purchase_receipt", "loss_damage"]).optional(),
      note: z.string().max(200).optional(),
    }),
    params: (i) => ({ p_product_id: i.product_id, p_mode: i.mode, p_qty: i.quantity, p_reason: i.reason ?? "inventory_adjustment", p_note: i.note ?? null, p_author: "Claude (connecteur)" }),
  },
  {
    name: "add_expense", title: "Ajouter une dépense", area: "Ventes & finances", write: true,
    description: "Enregistre une dépense (montant en unité de la boutique, entier).",
    rpc: "expense_add_server", slugParam: "p_slug",
    input: z.object({
      amount: z.number().int().min(1).max(1000000000),
      category: z.enum(["pub", "stock", "salaire", "loyer", "transport", "autre"]),
      spent_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Date AAAA-MM-JJ (défaut : aujourd'hui)"),
      note: z.string().max(200).optional(),
    }),
    params: (i) => ({ p_expense: { amount: i.amount, category: i.category, spent_on: i.spent_on, note: i.note } }),
  },
  {
    name: "set_delivery_rate", title: "Définir un tarif de livraison", area: "Livraison", write: true,
    description: "Crée ou modifie le frais de livraison d'une ville.",
    rpc: "rate_save_server", slugParam: "p_slug",
    input: z.object({ city: z.string().min(1).max(60), fee: z.number().int().min(0).max(10000000) }),
    params: (i) => ({ p_city: i.city, p_fee: i.fee }),
  },
];

export function toolsForMode(mode: "read" | "write"): McpToolDef[] {
  return MCP_TOOLS.filter((t) => mode === "write" || !t.write);
}

export function toolJsonSchema(t: McpToolDef) {
  const s = z.toJSONSchema(t.input) as Record<string, unknown>;
  delete s.$schema;
  return s;
}
