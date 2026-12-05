import { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ProductTour, type TourSlide } from "@/components/landing/product-tour";
import { Reveal } from "@/components/landing/reveal";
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

const tourSlides: TourSlide[] = [
  {
    id: "creation",
    tab: "Créer sa boutique",
    title: "Une boutique prête en trois étapes.",
    text: "Un nom, la description du produit, une photo : la page d'accueil est rédigée à partir de ce que vous avez écrit.",
    mobile: {
      src: "/landing/creation.webp",
      alt: "Le formulaire de création d'une boutique sur téléphone : nom de la boutique, description du produit et photo à importer.",
      width: 560,
      height: 1212,
    },
    fit: "tall",
    main: {
      src: "/landing/creation.webp",
      alt: "Le formulaire de création d'une boutique sur téléphone : nom de la boutique, description du produit et photo à importer.",
      width: 560,
      height: 1212,
    },
  },
  {
    id: "studio",
    tab: "La personnaliser",
    title: "Votre page d'accueil, à votre façon.",
    text: "Textes, images, ordre des sections et couleurs se modifient dans le Studio. Le bouton Enregistrer reste visible.",
    mobile: {
      src: "/landing/editeur-mobile.webp",
      alt: "Le Studio sur téléphone : la liste des sections de la page d'accueil et le bouton Enregistrer en haut à droite.",
      width: 560,
      height: 1212,
    },
    fit: "wide",
    main: {
      src: "/landing/editeur.webp",
      alt: "Le Studio : la liste des sections à gauche, l'aperçu de la page d'accueil au centre, le bouton Enregistrer en haut à droite.",
      width: 1600,
      height: 1000,
    },
  },
  {
    id: "commandes",
    tab: "Recevoir les commandes",
    title: "Chaque commande arrive, triée par statut.",
    text: "Vous confirmez, vous assignez un livreur, vous suivez. L'écran est le même sur ordinateur et sur mobile.",
    mobile: {
      src: "/landing/commandes-mobile.webp",
      alt: "La liste des commandes sur un téléphone.",
      width: 560,
      height: 1212,
    },
    fit: "wide",
    main: {
      src: "/landing/commandes.webp",
      alt: "La liste des commandes avec le client, la ville, le produit, le montant, le statut et l'équipe de chaque commande.",
      width: 1600,
      height: 1000,
    },
    extra: {
      src: "/landing/commandes-mobile.webp",
      alt: "La même liste de commandes sur un téléphone.",
      width: 560,
      height: 1212,
    },
  },
  {
    id: "livreurs",
    tab: "Livrer",
    title: "Chaque livreur a ses courses et son stock.",
    text: "Son chiffre d'affaires se calcule par client réellement livré, et le stock qui lui est confié se suit à part.",
    mobile: {
      src: "/landing/livreurs-mobile.webp",
      alt: "La page des livreurs sur téléphone : le chiffre d'affaires des livreurs, le stock chez eux, puis une fiche par livreur.",
      width: 560,
      height: 1212,
    },
    fit: "wide",
    main: {
      src: "/landing/livreurs.webp",
      alt: "La page des livreurs : le chiffre d'affaires des livreurs, le stock chez les livreurs, puis une fiche par livreur avec ses courses en cours, livrées et en échec.",
      width: 1600,
      height: 1000,
    },
  },
  {
    id: "tableau",
    tab: "Encaisser",
    title: "Voir ce qui est vraiment encaissé.",
    text: "Les ventes passées et les ventes livrées sont séparées, jour après jour.",
    mobile: {
      src: "/landing/tableau-mobile.webp",
      alt: "Le tableau de bord sur téléphone : visiteurs, ventes totales, ventes livrées, commandes reçues et taux de conversion.",
      width: 560,
      height: 1212,
    },
    fit: "wide",
    main: {
      src: "/landing/tableau.webp",
      alt: "Le tableau de bord : ventes totales, ventes livrées, commandes reçues, puis la courbe des ventes et des ventes livrées par jour.",
      width: 1600,
      height: 1000,
    },
  },
];

const primaryBtn =
  "inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full bg-[#0B0B0F] px-7 text-[15px] font-semibold text-white transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98]";
const quietBtn =
  "inline-flex h-12 items-center justify-center rounded-full border border-[#0B0B0F]/20 bg-white px-7 text-[15px] font-semibold text-[#0B0B0F] transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98]";

export default function RootPage() {
  return (
    <div className="min-h-screen bg-white text-[#0B0B0F]">
      <header className="mx-auto flex h-20 w-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <Logo variant="full" tone="light" size={32} className="-ml-1" />
        <nav aria-label="Accès" className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/connexion"
            className="inline-flex h-11 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-semibold text-[#0B0B0F] underline-offset-4 hover:underline"
          >
            Se connecter
          </Link>
          <Link href="/acces" className={`${primaryBtn} !h-11 !px-4 !text-sm sm:!text-[15px]`}>
            Demander l&apos;accès
          </Link>
        </nav>
      </header>

      <main>
        {/* Ouverture : la promesse, et l'écran réel des commandes */}
        <section className="mx-auto grid w-full max-w-[1200px] items-center gap-12 px-5 pb-20 pt-10 sm:px-8 md:pb-28 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14 lg:pt-12">
          <div className="nv-settle min-w-0">
            <h1 className="nv-rise min-w-0 break-words text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.035em] [text-wrap:balance]">
              Vendez en paiement à la livraison.
            </h1>
            <p className="nv-rise mt-6 max-w-[34rem] text-lg leading-relaxed text-[#55555F]" style={{ "--d": "120ms" } as React.CSSProperties}>
              Boutique, closeuses, livreurs et caisse réunis dans un seul outil.
            </p>
            <div className="nv-rise mt-9 flex flex-wrap gap-3" style={{ "--d": "240ms" } as React.CSSProperties}>
              <Link href="/acces" className={primaryBtn}>
                Demander l&apos;accès
              </Link>
              <Link href="/connexion" className={quietBtn}>
                Se connecter
              </Link>
            </div>
          </div>

          <div className="nv-hero min-w-0" aria-hidden="false">
            <div className="nv-stage nv-hero-stage relative aspect-[5/4] w-full overflow-hidden rounded-3xl">
              <div
                className="nv-hero-screen absolute overflow-hidden rounded-l-xl bg-white shadow-[0_30px_60px_-24px_rgba(0,0,0,0.6)] ring-1 ring-white/15"
                style={{ left: "6%", top: "9%", width: "118%" }}
              >
                <Image
                  src="/landing/commandes.webp"
                  alt="La liste des commandes de Kelio : le client, la ville, le produit, le montant, le statut et l'équipe de chaque commande."
                  width={1600}
                  height={1000}
                  sizes="(min-width: 1200px) 720px, (min-width: 1024px) 55vw, 110vw"
                  priority
                  className="block h-auto w-full"
                />
              </div>
              <div
                className="nv-hero-phone absolute overflow-hidden rounded-t-2xl bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] ring-1 ring-white/20"
                style={{ right: "7%", bottom: "-14%", width: "31%" }}
              >
                <Image
                  src="/landing/commandes-mobile.webp"
                  alt="La même liste de commandes sur un téléphone."
                  width={560}
                  height={1212}
                  sizes="(min-width: 1024px) 160px, 28vw"
                  priority
                  className="block h-auto w-full"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Le parcours, écran par écran */}
        <section className="bg-[#0B0B0F] text-white">
          <div className="mx-auto w-full max-w-[1200px] px-5 py-20 sm:px-8 md:py-28">
            <Reveal>
              <h2 className="max-w-2xl text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                Le parcours, écran par écran.
              </h2>
            </Reveal>
            <div className="mt-10 md:mt-14">
              <ProductTour slides={tourSlides} />
            </div>
          </div>
        </section>

        {/* Le trajet d'une commande */}
        <section>
          <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-5 py-20 sm:px-8 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
            <div className="min-w-0">
              <h2 className="text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                Le trajet d&apos;une commande.
              </h2>
              <Reveal delay={120}><p className="mt-6 max-w-lg text-[17px] leading-relaxed text-[#55555F]">
                Client injoignable, sans réponse, livraison reportée ou refusée : chaque cas a son statut, et rien ne se perd.
              </p></Reveal>
            </div>
            <Reveal className="nv-journey min-w-0">
              <ol>
                {journey.map((step, i) => (
                  <li key={step.status} className="nv-step relative pb-8 pl-8 last:pb-0" style={{ "--i": i } as React.CSSProperties}>
                    {i < journey.length - 1 && <span aria-hidden="true" className="nv-seg" />}
                    <span
                      aria-hidden="true"
                      className={`nv-dot absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 bg-white ${
                        i === journey.length - 1 ? "nv-dot--last" : "border-[#0B0B0F]/40"
                      }`}
                    />
                    <div className="nv-step-text">
                      <p className="text-lg font-semibold">{step.status}</p>
                      <p className="mt-0.5 text-[15px] leading-snug text-[#55555F]">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Reveal>
          </div>
        </section>

        {/* Les rôles */}
        <section className="border-t border-[#0B0B0F]/10">
          <div className="mx-auto w-full max-w-[1200px] px-5 py-20 sm:px-8 md:py-28">
            <Reveal><h2 className="max-w-2xl text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
              Chacun voit ce qui le concerne.
            </h2></Reveal>
            <dl className="mt-12 divide-y divide-[#0B0B0F]/10 border-y border-[#0B0B0F]/10">
              {roles.map((r, i) => (
                <Reveal key={r.who} delay={i * 90}>
                  <div className="grid gap-2 py-6 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-10 md:py-8">
                    <dt className="text-xl font-bold tracking-[-0.01em]">{r.who}</dt>
                    <dd className="max-w-xl text-[17px] leading-relaxed text-[#55555F]">{r.sees}</dd>
                  </div>
                </Reveal>
              ))}
            </dl>
          </div>
        </section>

        {/* La boutique */}
        <section className="bg-[#0B0B0F] text-white">
          <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-5 py-20 sm:px-8 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
            <Reveal><h2 className="min-w-0 text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
              Une boutique qui prend la commande.
            </h2></Reveal>
            <ul className="min-w-0 space-y-6 text-[17px] leading-relaxed text-white/80">
              <li>
                <Reveal>Une fiche produit avec variantes et formules, aux couleurs de votre marque.</Reveal>
              </li>
              <li>
                <Reveal delay={100}>Un formulaire court : nom, téléphone, ville. Le client ne paie rien d&apos;avance.</Reveal>
              </li>
              <li>
                <Reveal delay={200}>
                  À la fin, il confirme sur WhatsApp avec <span className="font-semibold text-[#FFB8D2]">la closeuse de son pays</span>.
                </Reveal>
              </li>
            </ul>
          </div>
        </section>

        {/* Boutiques et pays */}
        <section>
          <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-5 py-20 sm:px-8 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
            <div className="min-w-0">
              <Reveal><h2 className="text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                Plusieurs boutiques, plusieurs pays.
              </h2></Reveal>
              <Reveal delay={120}><p className="mt-6 max-w-lg text-[17px] leading-relaxed text-[#55555F]">
                Chaque boutique a ses produits, son équipe, sa devise et ses chiffres. Rien n&apos;est mélangé.
              </p></Reveal>
            </div>
            <div className="min-w-0">
              <Reveal><h2 className="text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                Savoir ce qui est vraiment encaissé.
              </h2></Reveal>
              <Reveal delay={120}><p className="mt-6 max-w-lg text-[17px] leading-relaxed text-[#55555F]">
                Le tableau de bord sépare les ventes passées des ventes livrées. Le stock, les dépenses et le bénéfice net suivent.
              </p></Reveal>
            </div>
          </div>
        </section>

        {/* Accès */}
        <section className="border-t border-[#0B0B0F]/10">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-center md:justify-between md:py-24">
            <div className="min-w-0">
              <Reveal><h2 className="text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">
                L&apos;accès se fait sur invitation.
              </h2></Reveal>
              <Reveal delay={120}><p className="mt-4 max-w-md text-[17px] leading-relaxed text-[#55555F]">
                Dites-nous ce que vous vendez, nous vous répondons.
              </p></Reveal>
            </div>
            <Link href="/acces" className={`${primaryBtn} shrink-0`}>
              Demander l&apos;accès
            </Link>
          </div>
        </section>
        {/* Appel à l'action rose, comme sur les pages de référence */}
        <section className="mx-auto w-full max-w-[1200px] px-5 pb-20 sm:px-8 md:pb-28">
          <div className="flex flex-col gap-8 rounded-[2rem] bg-[#FFB8D2] px-8 py-12 text-[#0B0B0F] md:flex-row md:items-center md:justify-between md:px-14 md:py-16">
            <Reveal><h2 className="text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.02] tracking-[-0.035em] [text-wrap:balance]">
              Commencez en quelques minutes.
            </h2></Reveal>
            <Link href="/acces" className="inline-flex h-14 shrink-0 items-center justify-center rounded-full bg-[#0B0B0F] px-8 text-[16px] font-semibold text-white transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98]">
              Demander l&apos;accès
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#0B0B0F]/10">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-5 py-8 text-[15px] text-[#55555F] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="font-semibold text-[#0B0B0F]">{brandConfig.name}</span>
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
