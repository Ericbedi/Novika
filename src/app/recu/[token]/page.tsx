import React from "react";

export default function PublicReceiptPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-black/[0.08] space-y-3">
        <h1 className="text-xl font-bold text-[#10261A]">Reçu introuvable</h1>
        <p className="text-sm text-[#4A5A4F] leading-relaxed">
          Ce lien n'est plus valide. Pour un justificatif de votre commande, contactez la boutique.
        </p>
      </div>
    </div>
  );
}
