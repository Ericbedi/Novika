/* Blocs de la fiche produit (enregistrés par la boutique dans l'éditeur).
 * Seules les données saisies par la boutique sont affichées : aucun chiffre, avis ou allégation n'est ajouté ici. */

export type ProductBlock =
  | { type: "text"; title?: string; body: string }
  | { type: "bullets"; title?: string; items: string[] }
  | { type: "image_text"; image?: string; title?: string; body: string; side?: "left" | "right" }
  | { type: "benefits"; title?: string; items: { title: string; text?: string }[] }
  | { type: "accordion"; title?: string; items: { question: string; answer: string }[] }
  | { type: "banner"; title: string; text?: string };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const safeImage = (v: unknown) => (typeof v === "string" && /^https:\/\//i.test(v) ? v : "");

/** Nettoie la liste reçue : un bloc inconnu ou mal formé est simplement ignoré. */
export function normalizeBlocks(raw: unknown): ProductBlock[] {
  if (!Array.isArray(raw)) return [];
  const out: ProductBlock[] = [];
  for (const b of raw as Record<string, unknown>[]) {
    if (!b || typeof b !== "object") continue;
    switch (b.type) {
      case "text":
        if (str(b.body)) out.push({ type: "text", title: str(b.title), body: str(b.body) });
        break;
      case "bullets": {
        const items = (Array.isArray(b.items) ? b.items : []).map(str).filter(Boolean);
        if (items.length) out.push({ type: "bullets", title: str(b.title), items });
        break;
      }
      case "image_text":
        if (str(b.body) || safeImage(b.image))
          out.push({ type: "image_text", image: safeImage(b.image), title: str(b.title), body: str(b.body), side: b.side === "right" ? "right" : "left" });
        break;
      case "benefits": {
        const items = (Array.isArray(b.items) ? b.items : [])
          .map((i) => ({ title: str((i as any)?.title), text: str((i as any)?.text) }))
          .filter((i) => i.title);
        if (items.length) out.push({ type: "benefits", title: str(b.title), items });
        break;
      }
      case "accordion": {
        const items = (Array.isArray(b.items) ? b.items : [])
          .map((i) => ({ question: str((i as any)?.question), answer: str((i as any)?.answer) }))
          .filter((i) => i.question && i.answer);
        if (items.length) out.push({ type: "accordion", title: str(b.title), items });
        break;
      }
      case "banner":
        if (str(b.title)) out.push({ type: "banner", title: str(b.title), text: str(b.text) });
        break;
    }
  }
  return out;
}

export function ProductBlocks({ blocks }: { blocks: ProductBlock[] }) {
  if (!blocks.length) return null;
  return (
    <div className="mt-10 space-y-10 border-t border-black/[0.08] pt-10">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "text":
            return (
              <section key={i} className="space-y-3">
                {b.title && <h2 className="text-lg font-semibold text-[var(--sf-ink,#0A0A0A)]">{b.title}</h2>}
                {b.body.split(/\n{2,}/).map((p, j) => (
                  <p key={j} className="text-sm leading-relaxed text-[var(--sf-ink,#0A0A0A)]">{p}</p>
                ))}
              </section>
            );
          case "bullets":
            return (
              <section key={i} className="space-y-3">
                {b.title && <h2 className="text-lg font-semibold text-[var(--sf-ink,#0A0A0A)]">{b.title}</h2>}
                <ul className="space-y-2">
                  {b.items.map((t, j) => (
                    <li key={j} className="flex items-start gap-2 text-sm leading-relaxed text-[var(--sf-ink,#0A0A0A)]">
                      <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: "var(--sf-primary, #0B4A14)" }} />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          case "image_text":
            return (
              <section key={i} className={`grid grid-cols-1 gap-6 md:grid-cols-2 md:items-center ${b.side === "right" ? "md:[&>*:first-child]:order-2" : ""}`}>
                {b.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.image} alt="" loading="lazy" className="w-full rounded-2xl object-cover" />
                ) : <div />}
                <div className="space-y-3">
                  {b.title && <h2 className="text-lg font-semibold text-[var(--sf-ink,#0A0A0A)]">{b.title}</h2>}
                  {b.body && <p className="text-sm leading-relaxed text-[var(--sf-ink,#0A0A0A)]">{b.body}</p>}
                </div>
              </section>
            );
          case "benefits":
            return (
              <section key={i} className="space-y-4">
                {b.title && <h2 className="text-lg font-semibold text-[var(--sf-ink,#0A0A0A)]">{b.title}</h2>}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {b.items.map((it, j) => (
                    <div key={j} className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-1">
                      <h3 className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">{it.title}</h3>
                      {it.text && <p className="text-[13px] leading-relaxed text-[var(--sf-ink,#0A0A0A)]">{it.text}</p>}
                    </div>
                  ))}
                </div>
              </section>
            );
          case "accordion":
            return (
              <section key={i} className="space-y-3">
                {b.title && <h2 className="text-lg font-semibold text-[var(--sf-ink,#0A0A0A)]">{b.title}</h2>}
                <div className="space-y-2">
                  {b.items.map((it, j) => (
                    <details key={j} className="group rounded-xl border border-black/[0.08] bg-white p-4">
                      <summary className="cursor-pointer list-none text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">{it.question}</summary>
                      <p className="mt-2 text-[13px] leading-relaxed text-[var(--sf-ink,#0A0A0A)]">{it.answer}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          case "banner":
            return (
              <section key={i} className="rounded-2xl p-6 text-center" style={{ backgroundColor: "var(--sf-soft2, #FAFAF9)" }}>
                <h2 className="text-lg font-semibold text-[var(--sf-ink,#0A0A0A)]">{b.title}</h2>
                {b.text && <p className="mt-2 text-sm text-[var(--sf-ink,#0A0A0A)]">{b.text}</p>}
              </section>
            );
        }
      })}
    </div>
  );
}
