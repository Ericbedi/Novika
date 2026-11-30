import { redirect } from "next/navigation";

// Fournisseurs et achats n'avaient pas de base de données : les données restaient dans le navigateur. Le stock réel est ici.
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  redirect(`/app/${store}/produits/stock`);
}
