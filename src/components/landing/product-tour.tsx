"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export interface TourImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface TourSlide {
  id: string;
  /** Libellé court de l'étape. */
  tab: string;
  title: string;
  text: string;
  main: TourImage;
  /** « wide » : écran d'ordinateur ; « tall » : écran de téléphone, centré. */
  fit: "wide" | "tall";
  /** Capture mobile qui se pose par-dessus l'écran d'ordinateur. */
  extra?: TourImage;
  /** Capture de téléphone montrée seule, en grand, sur petit écran. */
  mobile?: TourImage;
}

const DURATION_MS = 7000;

/**
 * Parcours du produit en slides : chaque étape montre une vraie capture de l'interface.
 * Défilement automatique (en pause au survol, au focus, hors écran, et coupé si la personne préfère moins de mouvement),
 * touches fléchées, balayage au doigt. Sans JavaScript, la liste des captures reste lisible dans <noscript>.
 */
export function ProductTour({ slides }: { slides: TourSlide[] }) {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(false);
  const [inView, setInView] = useState(false);
  const [held, setHeld] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const n = slides.length;

  useEffect(() => {
    setAuto(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => setInView(e.some((x) => x.isIntersecting)), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const go = useCallback((i: number) => setActive(((i % n) + n) % n), [n]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    let to = -1;
    if (k === "ArrowDown" || k === "ArrowRight") to = active + 1;
    else if (k === "ArrowUp" || k === "ArrowLeft") to = active - 1;
    else if (k === "Home") to = 0;
    else if (k === "End") to = n - 1;
    if (to < 0 && k !== "Home") return;
    e.preventDefault();
    const next = ((to % n) + n) % n;
    go(next);
    tabRefs.current[next]?.focus();
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - d.y) * 1.4) go(active + (dx < 0 ? 1 : -1));
  };

  const running = auto && inView && !held;

  const cur = slides[active];

  return (
    <div
      ref={root}
      className="nv-tour"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div
        className="nv-stage relative aspect-[4/5] w-full overflow-hidden rounded-2xl sm:aspect-[4/3] md:aspect-[16/10]"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (drag.current = null)}
        style={{ touchAction: "pan-y" }}
      >
        {slides.map((s, i) => {
          const state = i === active ? "active" : i < active ? "before" : "after";
          const wide = s.fit === "wide";
          return (
            <div
              key={s.id}
              role="tabpanel"
              id={`tour-panel-${s.id}`}
              aria-labelledby={`tour-tab-${s.id}`}
              aria-hidden={i !== active}
              className="nv-slide"
              data-state={state}
            >
              <div
                className={`nv-slide-img absolute overflow-hidden rounded-xl bg-white shadow-[0_30px_60px_-24px_rgba(0,0,0,0.55)] ring-1 ring-white/15 ${s.mobile ? "hidden sm:block" : ""}`}
                style={
                  wide
                    ? { left: s.extra ? "3%" : "4%", top: "5%", width: s.extra ? "80%" : "92%" }
                    : { left: "50%", translate: "-50% 0", top: "6%", height: "88%", aspectRatio: `${s.main.width} / ${s.main.height}` }
                }
              >
                <Image
                  src={s.main.src}
                  alt={s.main.alt}
                  width={s.main.width}
                  height={s.main.height}
                  sizes={wide ? "(min-width: 1200px) 1000px, 100vw" : "320px"}
                  className="block h-full w-full object-cover object-top"
                  priority={i === 0}
                />
              </div>
              {s.mobile && (
                <div
                  className="nv-slide-img absolute overflow-hidden rounded-t-xl bg-white shadow-[0_30px_60px_-24px_rgba(0,0,0,0.55)] ring-1 ring-white/15 sm:hidden"
                  style={{ left: "7%", top: "6%", width: "86%" }}
                >
                  <Image
                    src={s.mobile.src}
                    alt={s.mobile.alt}
                    width={s.mobile.width}
                    height={s.mobile.height}
                    sizes="(max-width: 639px) 86vw, 1px"
                    className="block h-auto w-full"
                    priority={i === 0}
                  />
                </div>
              )}
              {s.extra && (
                <div
                  className="nv-slide-extra absolute hidden overflow-hidden sm:block rounded-xl bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)] ring-1 ring-white/20"
                  style={{ right: "3%", top: "10%", width: "20%" }}
                >
                  <Image src={s.extra.src} alt={s.extra.alt} width={s.extra.width} height={s.extra.height} sizes="240px" className="block h-auto w-full" />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-[14px] leading-snug text-[#FAF8F5]/60">
        Captures de la boutique Kelio. Les noms et numéros des clients sont masqués.
      </p>

      <div
        role="tablist"
        aria-label="Étapes du parcours"
        aria-orientation="horizontal"
        onKeyDown={onKey}
        className="nv-tabs mt-10 grid snap-x snap-mandatory auto-cols-[minmax(10.5rem,1fr)] grid-flow-col gap-x-5 overflow-x-auto md:grid-flow-row md:grid-cols-5 md:overflow-visible"
      >
        {slides.map((s, i) => {
          const on = i === active;
          return (
            <button
              key={s.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              role="tab"
              id={`tour-tab-${s.id}`}
              aria-selected={on}
              aria-controls={`tour-panel-${s.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => go(i)}
              className="group relative flex snap-start flex-col justify-start pb-1 text-left outline-offset-4 focus-visible:outline-[#C8F26B]"
            >
              <span aria-hidden="true" className="relative block h-[3px] w-full overflow-hidden rounded-full bg-[#FAF8F5]/15">
                {on && (
                  <span
                    key={`${active}-${auto}`}
                    className={`absolute inset-0 origin-left rounded-full bg-[#C8F26B] ${auto ? "nv-prog" : ""}`}
                    data-run={running ? "true" : "false"}
                    onAnimationEnd={() => go(active + 1)}
                    style={{ animationDuration: `${DURATION_MS}ms` }}
                  />
                )}
              </span>
              <span
                className={`mt-4 flex items-baseline gap-3 text-[16px] font-semibold transition-colors ${
                  on ? "text-[#FAF8F5]" : "text-[#FAF8F5]/55 group-hover:text-[#FAF8F5]/85"
                }`}
              >
                <span className="text-[14px] font-medium tabular-nums">{i + 1}</span>
                <span>{s.tab}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div key={cur.id} className="nv-tour-text mt-8 grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] md:gap-14">
        <p className="min-w-0 text-[clamp(1.6rem,3.2vw,2.5rem)] font-bold leading-[1.08] tracking-[-0.025em] text-[#FAF8F5] [text-wrap:balance]">
          {cur.title}
        </p>
        <div className="min-w-0">
          <p className="text-[17px] leading-relaxed text-[#FAF8F5]/75">{cur.text}</p>
          {auto && (
            <button
              type="button"
              onClick={() => setAuto(false)}
              className="mt-5 inline-flex h-11 items-center rounded-lg border border-[#FAF8F5]/25 px-4 text-[15px] font-semibold text-[#FAF8F5] transition-colors hover:border-[#FAF8F5]/60 focus-visible:outline-[#C8F26B]"
            >
              Arrêter le défilement
            </button>
          )}
        </div>
      </div>

      <noscript>
        <ul>
          {slides.map((s) => (
            <li key={s.id} className="mt-8">
              <p className="text-xl font-bold">{s.title}</p>
              <p className="mt-2 text-[#FAF8F5]/75">{s.text}</p>
              <Image src={s.main.src} alt={s.main.alt} width={s.main.width} height={s.main.height} className="mt-4 h-auto w-full max-w-3xl rounded-xl" />
            </li>
          ))}
        </ul>
      </noscript>
    </div>
  );
}
