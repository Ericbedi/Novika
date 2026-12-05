import { redirect } from "next/navigation";

// Ancien lien : le livre des comptes est désormais à /finances/livre-des-comptes.
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  redirect(`/app/${store}/finances/livre-des-comptes`);
}
