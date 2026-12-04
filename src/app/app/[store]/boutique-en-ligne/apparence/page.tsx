import { redirect } from "next/navigation";

/** L'apparence (couleurs, police, bannières, avis) se règle maintenant dans l'éditeur. */
export default async function AppearancePage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  redirect(`/app/${store}/boutique-en-ligne/studio/home?section=appearance`);
}
