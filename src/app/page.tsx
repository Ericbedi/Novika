import { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { brandConfig } from "@/config/brand";

export const metadata: Metadata = {
  title: `${brandConfig.name}, vendre en paiement à la livraison`,
  description: brandConfig.description,
  openGraph: {
    title: `${brandConfig.name}, vendre en paiement à la livraison`,
    description: brandConfig.description,
    type: "website",
  },
  robots: { index: true, follow: true },
};

const journey = [
  { status: "À traiter", text: "La commande arrive depuis votre boutique." },
  { status: "Confirmée", text: "Une closeuse appelle le client." },
  { status: "Préparée", text: "Le colis est prêt à partir." },
  { status: "Livrée", text: "Le livreur remet le colis et encaisse." },
];

const roles = [
  { who: "Vous", sees: "Tout : commandes, produits, stock, finances et équipe." },
  { who: "Les closeuses", sees: "Les commandes à confirmer. Elles assignent un livreur." },
  { who: "Les livreurs", sees: "Leurs livraisons, et rien d'autre. Une commande livrée ne se modifie plus." },
];

const primaryBtn =
  "inline-flex h-12 items-center justify-center whitespace-nowrap rounded-xl bg-[#1F3A26] px-6 text-[15px] font-semibold text-[#FAF8F5] transition-colors hover:bg-[#17301F] active:translate-y-px";
const quietBtn =
  "inline-flex h-12 items-center justify-center rounded-xl border border-[#1F3A26]/25 bg-white px-6 text-[15px] font-semibold text-[#10261A] transition-colors hover:border-[#1F3A26]/60 active:translate-y-px";

export default function RootPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#10261A]">
      <header className="mx-auto flex h-20 w-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <Logo variant="full" tone="light" size={32} className="-ml-1" />
        <nav aria-label="Accès" className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/connexion"
            className="inline-flex h-11 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-semibold text-[#10261A] underline-offset-4 hover:underline"
          >
            Se connecter
          </Link>
          <Link href="/acces" className={`${primaryBtn} !h-11 !px-4 !text-sm sm:!text-[15px]`}>
            Demander l&apos;accès
          </Link>
        </nav>
      </header>

      <main>
        {/* Ouverture : la promesse et le trajet réel d'une commande */}
        <section className="mx-auto grid w-full max-w-[1200px] items-center gap-12 px-5 pb-20 pt-10 sm:px-8 md:pb-28 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16 lg:pt-16">
          <div className="nv-settle min-w-0">
            <h1 className="min-w-0 break-words text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.035em] [text-wrap:balance]">
              Vendez en paiement à la livraison.
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-[#4A5A4F]">
              Boutique, closeuses, livreurs et caisse réunis dans un seul outil.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/acces" className={primaryBtn}>
                Demander l&apos;accès
              </Link>
              <Link href="/connexion" className={quietBtn}>
                Se connecter
              </Link>
            </div>
          </div>

          <div className="nv-settle min-w-0" style={{ animationDelay: "80ms" }}>
            <h2 className="text-xl font-bold tracking-[-0.01em]">Le trajet d&apos;une commande</h2>
            <ol className="mt-5 border-l-2 border-[#1F3A26]/15">
              {journey.map((step, i) => (
                <li key={step.status} className="relative pb-7 pl-7 last:pb-0">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[7px] top-1.5 h-3 w-3 rounded-full ${
                      i === journey.length - 1 ? "bg-[#1F3A26]" : "border-2 border-[#1F3A26]/40 bg-[#FAF8F5]"
                    }`}
                  />
                  <p className="text-lg font-semibold">{step.status}</p>
                  <p className="mt-0.5 text-[15px] leading-snug text-[#4A5A4F]">{step.text}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 max-w-[30rem] text-[15px] leading-snug text-[#4A5A4F]">
              Client injoignable, sans réponse, livraison reportée ou refusée : chaque cas a son statut, et rien ne se perd.
            </p>
          </div>
        </section>

        {/* Les rôles */}
        <section className="border-t border-[#1F3A26]/10">
          <div className="mx-auto w-full max-w-[1200px] px-5 py-20 sm:px-8 md:py-28">
            <h2 className="max-w-2xl text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
              Chacun voit ce qui le concerne.
            </h2>
            <dl className="mt-12 divide-y divide-[#1F3A26]/10 border-y border-[#1F3A26]/10">
              {roles.map((r) => (
                <div key={r.who} className="grid gap-2 py-6 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-10 md:py-8">
                  <dt className="text-xl font-bold tracking-[-0.01em]">{r.who}</dt>
                  <dd className="max-w-xl text-[17px] leading-relaxed text-[#4A5A4F]">{r.sees}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* La boutique */}
        <section className="bg-[#1F3A26] text-[#FAF8F5]">
          <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-5 py-20 sm:px-8 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
            <h2 className="min-w-0 text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
              Une boutique qui prend la commande.
            </h2>
            <ul className="min-w-0 space-y-6 text-[17px] leading-relaxed text-[#FAF8F5]/85">
              <li>Une fiche produit avec variantes et formules, aux couleurs de votre marque.</li>
              <li>Un formulaire court : nom, téléphone, ville. Le client ne paie rien d&apos;avance.</li>
              <li>
                À la fin, il confirme sur WhatsApp avec <span className="font-semibold text-[#C8F26B]">la closeuse de son pays</span>.
              </li>
            </ul>
          </div>
        </section>

        {/* Boutiques et pays */}
        <section>
          <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-5 py-20 sm:px-8 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
            <div className="min-w-0">
              <h2 className="text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                Plusieurs boutiques, plusieurs pays.
              </h2>
              <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-[#4A5A4F]">
                Chaque boutique a ses produits, son équipe, sa devise et ses chiffres. Rien n&apos;est mélangé.
              </p>
            </div>
            <div className="min-w-0">
              <h2 className="text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                Savoir ce qui est vraiment encaissé.
              </h2>
              <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-[#4A5A4F]">
                Le tableau de bord sépare les ventes passées des ventes livrées. Le stock, les dépenses et le bénéfice net suivent.
              </p>
            </div>
          </div>
        </section>

        {/* Accès */}
        <section className="border-t border-[#1F3A26]/10">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-center md:justify-between md:py-24">
            <div className="min-w-0">
              <h2 className="text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                L&apos;accès se fait sur invitation.
              </h2>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-[#4A5A4F]">
                Dites-nous ce que vous vendez, nous vous répondons.
              </p>
            </div>
            <Link href="/acces" className={`${primaryBtn} shrink-0`}>
              Demander l&apos;accès
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1F3A26]/10">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-5 py-8 text-[15px] text-[#4A5A4F] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="font-semibold text-[#10261A]">{brandConfig.name}</span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/connexion" className="underline-offset-4 hover:underline">
              Se connecter
            </Link>
            <a href={`mailto:${brandConfig.contact.contactEmail}`} className="underline-offset-4 hover:underline">
              {brandConfig.contact.contactEmail}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
