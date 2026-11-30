import { Metadata } from "next";
import { Suspense } from "react";
import { LoginClient } from "./login-client";

export const metadata: Metadata = {
  title: "Connexion | Kelio",
  description: "Connectez-vous à votre espace vendeur Kelio.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5]" aria-busy="true" />}>
      <LoginClient />
    </Suspense>
  );
}
