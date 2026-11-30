import { redirect } from "next/navigation";

// Cet écran n'avait pas de base de données derrière lui : tout se gère sur l'écran Finances, qui l'est.
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  redirect(`/app/${store}/finances`);
}
