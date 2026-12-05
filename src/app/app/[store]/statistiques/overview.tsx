"use client";

import React, { useEffect, useId, useMemo, useState, type CSSProperties } from "react";
import { ORDER_STATUS_LABELS, type Order, type OrderStatus } from "@/server/data/types";
import { formatNumber } from "@/lib/money";
import { sourceLabel } from "@/lib/visit-source";
import { cn } from "@/lib/utils";
import { useMoney } from "@/lib/store-currency";

/* ------------------------------------------------------------------ */
/* Périodes                                                            */
/* ------------------------------------------------------------------ */

type PeriodKey = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "today", label: "Aujourd'hui" },
  { key: "yesterday", label: "Hier" },
  { key: "7d", label: "7 jours" },
  { key: "30d", label: "30 jours" },
  { key: "month", label: "Ce mois" },
  { key: "custom", label: "Dates" },
];

const DAY = 24 * 3600 * 1000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const toInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromInput = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

/** Début inclus, fin exclue ; la période d'avant a la même durée et la précède juste avant. */
function computeRange(key: PeriodKey, customFrom: string, customTo: string) {
  const now = new Date();
  const today = startOfDay(now);
  let from = today;
  let to = new Date(today.getTime() + DAY);
  if (key === "yesterday") {
    from = new Date(today.getTime() - DAY);
    to = today;
  } else if (key === "7d") {
    from = new Date(today.getTime() - 6 * DAY);
  } else if (key === "30d") {
    from = new Date(today.getTime() - 29 * DAY);
  } else if (key === "month") {
    from = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (key === "custom") {
    const a = customFrom ? fromInput(customFrom) : today;
    const b = customTo ? fromInput(customTo) : a;
    from = a <= b ? a : b;
    to = new Date((a <= b ? b : a).getTime() + DAY);
  }
  const span = to.getTime() - from.getTime();
  return { from, to, prevFrom: new Date(from.getTime() - span), prevTo: from, span };
}

/* ------------------------------------------------------------------ */
/* Calculs sur les commandes                                           */
/* ------------------------------------------------------------------ */

const CONFIRMED: OrderStatus[] = ["confirmed", "prepared", "scheduled", "postponed", "delivered"];
const LOST: OrderStatus[] = ["rejected", "rejected_invalid_number", "lost_unreachable", "cancelled", "duplicate"];

function summarize(orders: Order[]) {
  const total = orders.reduce((a, o) => a + o.totalAmount, 0);
  const delivered = orders.filter((o) => o.status === "delivered");
  const collected = delivered.reduce((a, o) => a + o.totalAmount, 0);
  const lost = orders.filter((o) => LOST.includes(o.status)).reduce((a, o) => a + o.totalAmount, 0);
  return {
    count: orders.length,
    total,
    avg: orders.length ? Math.round(total / orders.length) : 0,
    confirmed: orders.filter((o) => CONFIRMED.includes(o.status)).length,
    delivered: delivered.length,
    collected,
    lost,
    inProgress: Math.max(0, total - collected - lost),
  };
}

function bucketKey(d: Date, hourly: boolean) {
  const base = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return hourly ? `${base}T${String(d.getHours()).padStart(2, "0")}:00` : base;
}

function buildBuckets(from: Date, to: Date, hourly: boolean): Date[] {
  const out: Date[] = [];
  const step = hourly ? 3600 * 1000 : DAY;
  for (let t = from.getTime(); t < to.getTime(); t += step) out.push(new Date(t));
  return out;
}

/* ------------------------------------------------------------------ */
/* Visiteurs (route serveur)                                           */
/* ------------------------------------------------------------------ */

interface VisitorData {
  total: number;
  catalog: number;
  product: number;
  checkout: number;
  series: { t: string; n: number }[];
  sources: { source: string; n: number }[];
  countries: { country: string; n: number }[];
  pages: { path: string; views: number }[];
}

function countryName(code: string) {
  try {
    return new Intl.DisplayNames(["fr"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}
const flag = (cc: string) => (cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : "🌍");

function pageLabel(path: string): string {
  const p = path.replace(/^\/boutique\/[^/]+/, "") || "/";
  if (p === "/" || p === "") return "Page d'accueil";
  if (/^\/(produits|products|catalogue)$/.test(p)) return "Catalogue";
  const prod = p.match(/^\/(?:produits|products|produit)\/([^/]+)/);
  if (prod) {
    const name = decodeURIComponent(prod[1]).replace(/[-_]+/g, " ").trim();
    return `Produit : ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  }
  if (/commande|checkout/.test(p)) return "Formulaire de commande";
  return p;
}

/* ------------------------------------------------------------------ */
/* Petits composants                                                   */
/* ------------------------------------------------------------------ */

const INK = "#0B0B0F";
const num = "tabular-nums font-[family-name:var(--font-jakarta),system-ui,sans-serif] tracking-tight";

/** Évolution par rapport à la période d'avant ; rien n'est affiché si la période d'avant est vide. */
function Delta({ cur, prev, dark }: { cur: number; prev: number | null; dark?: boolean }) {
  const muted = dark ? "text-white/60" : "text-[#7A7A72]";
  if (prev === null) return null;
  if (prev === 0) return <span className={cn("text-[11px]", muted)}>Rien sur la période d&apos;avant</span>;
  const pct = Math.round(((cur - prev) / prev) * 100);
  const up = pct >= 0;
  const tone = up ? (dark ? "text-[#8FE0AE]" : "text-[#1D6B3F]") : dark ? "text-[#FFA79B]" : "text-[#B4372A]";
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-bold", tone)}>
      <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden className={up ? "" : "rotate-180"}>
        <path d="M5 1 L9 8 H1 Z" fill="currentColor" />
      </svg>
      {up ? "+" : "−"}
      {Math.abs(pct)} % <span className={cn("font-medium", muted)}>sur la période d&apos;avant</span>
    </span>
  );
}

function Card({ title, hint, right, children, className }: { title: string; hint?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("ov-rise rounded-[26px] border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(11,11,15,0.04),0_24px_48px_-32px_rgba(11,11,15,0.25)] sm:p-6", className)}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-extrabold text-[#111111]">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-[#6B6B64]">{hint}</p>}
        </div>
        {right && <div className="shrink-0 text-xs font-bold text-[#6B6B64]">{right}</div>}
      </header>
      {children}
    </section>
  );
}

function Empty({ text = "Rien à afficher sur cette période." }: { text?: string }) {
  return <p className="py-8 text-center text-sm text-[#7A7A72]">{text}</p>;
}

const clampY = (v: number) => Math.min(220, Math.max(0, v));

/** Courbe lissée (Catmull-Rom converti en Bézier) : pas de pointes entre deux points. */
function smoothPath(pts: [number, number][]): string {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${clampY(c1y).toFixed(1)} ${c2x.toFixed(1)} ${clampY(c2y).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** Classement horizontal : chaque barre se remplit à son tour. */
function BarList({ rows, fmt, replayKey }: { rows: { label: string; value: number; sub?: string }[]; fmt?: (n: number) => string; replayKey?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const sum = rows.reduce((a, r) => a + r.value, 0) || 1;
  if (!rows.length) return <Empty />;
  return (
    <ul key={replayKey} className="space-y-4">
      {rows.map((r, i) => (
        <li key={r.label} className="ov-rise" style={{ "--d": `${i * 70}ms` } as CSSProperties}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold text-[#111111]">
              <span className="mr-2 text-[11px] font-bold text-[#9A9A92]">{String(i + 1).padStart(2, "0")}</span>
              {r.label}
            </span>
            <span className="shrink-0 text-xs text-[#6B6B64]">
              <span className={cn("font-extrabold text-[#111111]", num)}>{fmt ? fmt(r.value) : formatNumber(r.value)}</span>
              {r.sub ? ` ${r.sub}` : ` · ${Math.round((r.value / sum) * 100)} %`}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#F0EEE8]">
            <div
              className="ov-grow h-full rounded-full"
              style={{ width: `${Math.max(3, (r.value / max) * 100)}%`, background: `linear-gradient(90deg, ${INK}, #3B3B47)`, "--d": `${120 + i * 70}ms` } as CSSProperties}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Aire lissée avec dégradé, tracé animé et survol : date, valeur et période d'avant. */
function LineChart({ labels, cur, prev, fmt, ariaLabel, replayKey }: { labels: string[]; cur: number[]; prev?: number[]; fmt: (n: number) => string; ariaLabel: string; replayKey?: string }) {
  const uid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const W = 800;
  const H = 220;
  const max = Math.max(1, ...cur, ...(prev || []));
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / nice) * nice;
  const n = Math.max(cur.length, 2);
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => clampY(H - (v / top) * (H - 8) - 4);
  const curPts = cur.map((v, i) => [x(i), y(v)] as [number, number]);
  const linePath = smoothPath(curPts);
  const area = `${linePath} L${x(cur.length - 1).toFixed(1)} ${H} L0 ${H} Z`;
  const prevPath = prev && prev.length > 1 ? smoothPath(prev.map((v, i) => [x(i), y(v)] as [number, number])) : "";
  const ticks = [0, 0.5, 1].map((f) => f * top);
  const every = Math.max(1, Math.ceil(labels.length / 6));
  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (cur.length - 1));
    setHover(Math.min(cur.length - 1, Math.max(0, i)));
  };
  const hoverLeft = hover !== null ? `${(hover / (n - 1)) * 100}%` : "0%";
  return (
    <figure aria-label={ariaLabel} className="m-0">
      <div className="relative pl-12">
        {ticks.map((t) => (
          <span key={t} className={cn("absolute left-0 -translate-y-1/2 text-[10px] text-[#7A7A72]", num)} style={{ top: `${(y(t) / H) * 100}%` }}>
            {fmt(t)}
          </span>
        ))}
        <div key={replayKey} className="relative" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[200px] w-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-area`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={INK} stopOpacity="0.18" />
                <stop offset="1" stopColor={INK} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="#ECEBE4" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={area} fill={`url(#${uid}-area)`} className="ov-fade" style={{ "--d": "250ms" } as CSSProperties} />
            {prevPath && (
              <path d={prevPath} fill="none" stroke="#9AA39B" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" className="ov-fade" style={{ "--d": "400ms" } as CSSProperties} />
            )}
            <path d={linePath} pathLength={1} fill="none" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="ov-draw" />
          </svg>
          {hover !== null && (
            <>
              <span className="pointer-events-none absolute top-0 bottom-0 w-px bg-black/25" style={{ left: hoverLeft }} />
              <span
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0B0B0F] bg-white"
                style={{ left: hoverLeft, top: `${(y(cur[hover]) / H) * 100}%` }}
              />
              <div
                className="pointer-events-none absolute top-0 z-10 min-w-[120px] -translate-x-1/2 rounded-xl bg-[#0B0B0F] px-3 py-2 text-white shadow-xl"
                style={{ left: hoverLeft }}
              >
                <p className="text-[10px] text-white/60">{labels[hover]}</p>
                <p className={cn("text-sm font-extrabold", num)}>{fmt(cur[hover])}</p>
                {prev && prev[hover] !== undefined && <p className="text-[10px] text-white/50">Avant : {fmt(prev[hover])}</p>}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="mt-2 flex justify-between pl-12 text-[10px] text-[#7A7A72]">
        {labels.map((l, i) => (
          <span key={i} className={i % every === 0 ? "" : "invisible"}>
            {l}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 flex items-center gap-4 pl-12 text-[11px] text-[#6B6B64]">
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-0.5 w-5" style={{ background: INK }} /> Cette période
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-0 w-5 border-t-2 border-dashed border-[#9AA39B]" /> La période d&apos;avant
        </span>
      </figcaption>
    </figure>
  );
}

/** Entonnoir : chaque étape est une bande centrée, plus étroite que la précédente, avec le taux de passage. */
function FunnelBands({ steps, replayKey }: { steps: { label: string; value: number; green?: boolean }[]; replayKey?: string }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol key={replayKey} className="flex flex-col gap-2">
      {steps.map((s, i) => {
        const before = i > 0 ? steps[i - 1].value : null;
        const rate = before !== null && before > 0 ? Math.round((s.value / before) * 100) : null;
        const w = Math.max(44, (s.value / max) * 100);
        return (
          <li key={s.label} className="ov-rise" style={{ "--d": `${i * 90}ms` } as CSSProperties}>
            {rate !== null && (
              <p className="mb-1.5 text-center text-[11px] font-semibold text-[#6B6B64]">
                ↓ {rate} % passent à l&apos;étape suivante
              </p>
            )}
            <div className="ov-grow mx-auto" style={{ width: `${w}%`, "--d": `${i * 90 + 150}ms` } as CSSProperties}>
              <div className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white" style={{ background: s.green ? "#1D6B3F" : INK }}>
                <span className="truncate text-sm font-semibold">{s.label}</span>
                <span className={cn("shrink-0 text-sm font-extrabold", num)}>{formatNumber(s.value)}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const STATUS_COLOR: Record<string, string> = {
  pending: "#3B6FD4",
  confirmed: "#1D8A6B",
  prepared: "#5B8E7D",
  unreachable: "#D9822B",
  scheduled: "#7C5CC4",
  postponed: "#C9A227",
  delivered: "#1D6B3F",
  rejected: "#B4372A",
  rejected_invalid_number: "#9C2F5A",
  lost_unreachable: "#6B6B64",
  cancelled: "#8F8F87",
  pending_stock: "#B07A3A",
  no_answer: "#C8691F",
  duplicate: "#8F8F87",
  variant_unavailable: "#B07A3A",
};

/* ------------------------------------------------------------------ */
/* Vue d'ensemble                                                      */
/* ------------------------------------------------------------------ */


/* Mouvement : transform et opacité seulement, désactivé si l'utilisateur réduit les animations. */
const MOTION_CSS = `
@keyframes ov-rise{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes ov-grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes ov-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes ov-fade{from{opacity:0}to{opacity:1}}
@keyframes ov-aura{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(-3%,4%,0) scale(1.08)}}
.ov-rise{animation:ov-rise .7s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0ms)}
.ov-grow{transform-origin:left center;animation:ov-grow .9s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0ms)}
.ov-draw{stroke-dasharray:1;animation:ov-draw 1.3s cubic-bezier(.4,0,.2,1) both}
.ov-fade{animation:ov-fade .9s ease-out both;animation-delay:var(--d,0ms)}
.ov-aura{animation:ov-aura 16s ease-in-out infinite}
.ov-card{transition:transform .35s cubic-bezier(.2,.7,.2,1),box-shadow .35s ease}
.ov-card:hover{transform:translate3d(0,-2px,0);box-shadow:0 1px 2px rgba(11,11,15,.04),0 22px 44px -28px rgba(11,11,15,.3)}
@media (prefers-reduced-motion:reduce){.ov-rise,.ov-grow,.ov-draw,.ov-fade,.ov-aura{animation:none}.ov-card,.ov-card:hover{transition:none;transform:none}}
`;

export function StatsOverview({ storeSlug, orders, canSeeVisitors }: { storeSlug: string; orders: Order[]; canSeeVisitors: boolean }) {
  const money = useMoney();
  const [period, setPeriod] = useState<PeriodKey>("today");
  const [customFrom, setCustomFrom] = useState(() => toInput(new Date()));
  const [customTo, setCustomTo] = useState(() => toInput(new Date()));
  const [visitors, setVisitors] = useState<{ cur: VisitorData | null; prev: VisitorData | null } | null>(null);
  const [visitorsError, setVisitorsError] = useState(false);

  const range = useMemo(() => computeRange(period, customFrom, customTo), [period, customFrom, customTo]);
  const hourly = range.span <= 2 * DAY;

  useEffect(() => {
    if (!canSeeVisitors) return;
    let alive = true;
    setVisitors(null);
    setVisitorsError(false);
    const q = new URLSearchParams({
      store: storeSlug,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      prevFrom: range.prevFrom.toISOString(),
      prevTo: range.prevTo.toISOString(),
      offset: String(-new Date().getTimezoneOffset()),
    });
    fetch(`/api/stats/overview?${q.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d?.success) setVisitors({ cur: d.current, prev: d.previous });
        else setVisitorsError(true);
      })
      .catch(() => alive && setVisitorsError(true));
    return () => {
      alive = false;
    };
  }, [storeSlug, range, canSeeVisitors]);

  const inRange = (o: Order, a: Date, b: Date) => {
    const t = new Date(o.createdAt).getTime();
    return Number.isFinite(t) && t >= a.getTime() && t < b.getTime();
  };
  const curOrders = useMemo(() => orders.filter((o) => inRange(o, range.from, range.to)), [orders, range]);
  const prevOrders = useMemo(() => orders.filter((o) => inRange(o, range.prevFrom, range.prevTo)), [orders, range]);
  const cur = useMemo(() => summarize(curOrders), [curOrders]);
  const prev = useMemo(() => summarize(prevOrders), [prevOrders]);

  // Courbes : valeur des commandes par heure (ou par jour au-delà de 2 jours), comparée à la période d'avant
  const chart = useMemo(() => {
    const buckets = buildBuckets(range.from, range.to, hourly);
    const prevBuckets = buildBuckets(range.prevFrom, range.prevTo, hourly);
    const sumBy = (list: Order[]) => {
      const m = new Map<string, { amount: number; count: number }>();
      list.forEach((o) => {
        const k = bucketKey(new Date(o.createdAt), hourly);
        const e = m.get(k) || { amount: 0, count: 0 };
        e.amount += o.totalAmount;
        e.count += 1;
        m.set(k, e);
      });
      return m;
    };
    const c = sumBy(curOrders);
    const p = sumBy(prevOrders);
    const vis = new Map<string, number>();
    (visitors?.cur?.series || []).forEach((s) => {
      const k = hourly ? s.t : s.t.slice(0, 10);
      vis.set(k, (vis.get(k) || 0) + s.n);
    });
    return {
      labels: buckets.map((b) => (hourly ? `${String(b.getHours()).padStart(2, "0")}h` : `${b.getDate()}/${b.getMonth() + 1}`)),
      amount: buckets.map((b) => c.get(bucketKey(b, hourly))?.amount || 0),
      prevAmount: prevBuckets.map((b) => p.get(bucketKey(b, hourly))?.amount || 0),
      count: buckets.map((b) => c.get(bucketKey(b, hourly))?.count || 0),
      visits: buckets.map((b) => vis.get(bucketKey(b, hourly)) || 0),
    };
  }, [range, hourly, curOrders, prevOrders, visitors]);

  const byStatus = useMemo(() => {
    const m = new Map<string, number>();
    curOrders.forEach((o) => m.set(o.status, (m.get(o.status) || 0) + 1));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [curOrders]);

  const topProducts = useMemo(() => {
    const m = new Map<string, { qty: number; revenue: number }>();
    curOrders.forEach((o) =>
      o.items.forEach((it) => {
        const k = it.productName || "Produit";
        const e = m.get(k) || { qty: 0, revenue: 0 };
        e.qty += it.quantity;
        e.revenue += it.totalPrice;
        m.set(k, e);
      })
    );
    return Array.from(m.entries()).sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 6);
  }, [curOrders]);

  // Commandes par pays et par ville (pays + ville, pour ne pas confondre deux villes homonymes)
  const topCountries = useMemo(() => {
    const m = new Map<string, number>();
    curOrders.forEach((o) => {
      const c = (o.country || "").trim().toUpperCase();
      if (c) m.set(c, (m.get(c) || 0) + 1);
    });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [curOrders]);

  const topCities = useMemo(() => {
    const m = new Map<string, { city: string; country: string; n: number }>();
    curOrders.forEach((o) => {
      const city = (o.city || "").trim();
      if (!city) return;
      const country = (o.country || "").trim().toUpperCase();
      const key = `${country}|${city.toLowerCase()}`;
      const e = m.get(key) || { city, country, n: 0 };
      e.n += 1;
      m.set(key, e);
    });
    return Array.from(m.values()).sort((a, b) => b.n - a.n).slice(0, 8);
  }, [curOrders]);

  const v = visitors?.cur || null;
  const replay = `${period}|${range.from.getTime()}`;
  const webSteps = v && v.total > 0
    ? [
        { label: "Ouvrent la boutique", value: v.total },
        { label: "Voient le catalogue", value: v.catalog },
        { label: "Ouvrent une fiche produit", value: v.product },
        { label: "Arrivent au formulaire", value: v.checkout },
      ]
    : [];
  const pv = visitors?.prev || null;
  const rate = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : null);
  const periodLabel = period === "today" ? "aujourd'hui" : period === "yesterday" ? "hier" : "sur la période";

  return (
    <div className="relative space-y-5">
      <style>{MOTION_CSS}</style>
      {/* Bandeau : valeur des commandes + choix de la période */}
      <section className="relative overflow-hidden rounded-[30px] p-5 text-white sm:p-7" style={{ background: INK }}>
        <span aria-hidden="true" className="ov-aura pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/[0.07] blur-3xl" />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm text-white/70">Valeur des commandes reçues {periodLabel}</p>
            <p className={cn("mt-1 text-[40px] font-extrabold leading-none sm:text-[56px]", num)}>{money(cur.total)}</p>
            <div className="mt-3 min-h-[16px]">
              <Delta dark cur={cur.total} prev={prev.count || cur.count ? prev.total : null} />
            </div>
          </div>
          <div className="min-w-0">
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Période">
              {PERIODS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  role="tab"
                  aria-selected={period === p.key}
                  onClick={() => setPeriod(p.key)}
                  className={cn(
                    "min-h-[40px] shrink-0 rounded-full px-4 text-[13px] font-bold transition-colors",
                    period === p.key ? "bg-white text-[#0B0B0F]" : "bg-white/10 text-white/85 hover:bg-white/20"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {period === "custom" && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <input type="date" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} className="min-h-[40px] rounded-xl bg-white px-3 text-base text-[#111111] sm:text-sm" aria-label="Du" />
                <span className="text-white/70">au</span>
                <input type="date" value={customTo} min={customFrom} onChange={(e) => setCustomTo(e.target.value)} className="min-h-[40px] rounded-xl bg-white px-3 text-base text-[#111111] sm:text-sm" aria-label="Au" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Chiffres clés */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Commandes", value: formatNumber(cur.count), c: cur.count, p: prev.count },
          { label: "Panier moyen", value: money(cur.avg), c: cur.avg, p: prev.avg, note: "Ce que rapporte une commande, en moyenne." },
          { label: "Visites", value: v ? formatNumber(v.total) : canSeeVisitors && !visitorsError ? "…" : "—", c: v?.total ?? 0, p: pv ? pv.total : null, hidden: !canSeeVisitors },
          {
            label: "Commandes pour 100 visites",
            value: v && v.total > 0 ? `${Math.round((cur.count / v.total) * 1000) / 10} %` : "—",
            c: 0, p: null,
            note: v && v.total > 0 ? undefined : "Calculé dès les premières visites.",
            hidden: !canSeeVisitors,
          },
        ]
          .filter((k) => !k.hidden)
          .map((k, i) => (
            <div key={k.label} className="ov-card ov-rise rounded-[22px] border border-black/[0.07] bg-white p-4 sm:p-5" style={{ "--d": `${i * 70}ms` } as CSSProperties}>
              <p className="text-[13px] font-semibold text-[#4B4B45]">{k.label}</p>
              <p className={cn("mt-1.5 text-[26px] font-extrabold leading-tight text-[#111111] sm:text-3xl", num)}>{k.value}</p>
              <div className="mt-1.5 min-h-[16px]">
                {k.note ? <span className="text-[11px] text-[#7A7A72]">{k.note}</span> : <Delta cur={k.c} prev={k.p} />}
              </div>
            </div>
          ))}
      </div>

      {/* Du visiteur à la livraison */}
      <Card title="Du visiteur à la livraison" hint="Où vos clients décrochent, étape par étape." right={periodLabel}>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div>
            <p className="mb-4 text-sm font-bold text-[#111111]">Parcours sur la boutique</p>
            {webSteps.length ? (
              <FunnelBands steps={webSteps} replayKey={replay} />
            ) : (
              <Empty text={visitorsError ? "Indisponible pour le moment." : canSeeVisitors ? "Chargement…" : "Réservé à la direction."} />
            )}
          </div>
          <div>
            <p className="mb-4 text-sm font-bold text-[#111111]">De la commande à la livraison</p>
            {cur.count === 0 ? (
              <Empty text="Pas encore de commandes sur cette période." />
            ) : (
              <FunnelBands
                steps={[
                  { label: "Commandes", value: cur.count },
                  { label: "Confirmées", value: cur.confirmed },
                  { label: "Livrées", value: cur.delivered, green: true },
                ]}
                replayKey={replay}
              />
            )}
          </div>
        </div>
      </Card>

      {/* Courbe de la valeur des commandes */}
      <Card title="Valeur des commandes dans le temps" hint={hourly ? "Heure par heure" : "Jour par jour"} right={periodLabel}>
        {cur.count === 0 && prev.count === 0 ? (
          <Empty />
        ) : (
          <LineChart replayKey={replay} labels={chart.labels} cur={chart.amount} prev={chart.prevAmount} fmt={(n) => (n >= 1000 ? `${Math.round(n / 1000)} k` : String(Math.round(n)))} ariaLabel="Valeur des commandes dans le temps" />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Commandes reçues" hint={hourly ? "Heure par heure" : "Jour par jour"}>
          {cur.count === 0 ? <Empty /> : <LineChart replayKey={replay} labels={chart.labels} cur={chart.count} fmt={(n) => String(Math.round(n))} ariaLabel="Commandes reçues dans le temps" />}
        </Card>
        <Card title="Où en sont vos commandes" hint="Les commandes de la période, par statut.">
          {byStatus.length === 0 ? (
            <Empty />
          ) : (
            <>
              <div className="flex h-3 overflow-hidden rounded-full bg-[#EEF1EA]" role="img" aria-label="Répartition des commandes par statut">
                {byStatus.map(([s, n]) => (
                  <div key={s} style={{ width: `${(n / cur.count) * 100}%`, background: STATUS_COLOR[s] || "#888" }} title={`${ORDER_STATUS_LABELS[s as OrderStatus] || s} : ${n}`} />
                ))}
              </div>
              <ul className="mt-4 space-y-2">
                {byStatus.map(([s, n]) => (
                  <li key={s} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <i className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATUS_COLOR[s] || "#888" }} />
                      <span className="truncate font-medium text-[#111111]">{ORDER_STATUS_LABELS[s as OrderStatus] || s}</span>
                    </span>
                    <span className={cn("font-extrabold text-[#111111]", num)}>{n}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      {/* Le détail de l'argent */}
      <Card title="Le détail de l'argent" hint="Ce qui a été commandé, et ce qui est déjà rentré." right={periodLabel}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#F2F4EE] p-4">
            <p className="text-sm font-bold text-[#111111]">Commandé</p>
            <p className={cn("mt-1 text-2xl font-extrabold text-[#111111]", num)}>{money(cur.total)}</p>
            <p className="mt-1 text-xs text-[#4B4B45]">La valeur de toutes les commandes reçues.</p>
          </div>
          <div className="rounded-2xl bg-[#E3F1E7] p-4">
            <p className="text-sm font-bold text-[#0F4A28]">Encaissé</p>
            <p className={cn("mt-1 text-2xl font-extrabold text-[#0F4A28]", num)}>{money(cur.collected)}</p>
            <p className="mt-1 text-xs text-[#2F5B40]">Les commandes livrées : l&apos;argent est rentré.</p>
          </div>
          <div className="rounded-2xl bg-[#F6EFE0] p-4">
            <p className="text-sm font-bold text-[#111111]">Pas encore encaissé</p>
            <p className={cn("mt-1 text-2xl font-extrabold text-[#111111]", num)}>{money(cur.inProgress + cur.lost)}</p>
            <p className="mt-1 text-xs text-[#4B4B45]">
              {money(cur.inProgress)} en cours de traitement ou de livraison · {money(cur.lost)} refusé ou annulé.
            </p>
          </div>
        </div>
      </Card>

      {/* Visiteurs */}
      {canSeeVisitors && (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card title="D'où viennent vos visiteurs" hint="Le site ou l'application qui les a amenés.">
              {v ? <BarList replayKey={replay} rows={v.sources.map((s) => ({ label: sourceLabel(s.source), value: s.n }))} fmt={(n) => `${n} visite${n > 1 ? "s" : ""}`} /> : <Empty text={visitorsError ? "Indisponible pour le moment." : "Chargement…"} />}
            </Card>
            <Card title="Pages les plus vues" hint="Ce que vos visiteurs regardent.">
              {v ? <BarList replayKey={replay} rows={v.pages.map((p) => ({ label: pageLabel(p.path), value: p.views }))} fmt={(n) => String(n)} /> : <Empty text={visitorsError ? "Indisponible pour le moment." : "Chargement…"} />}
            </Card>
            <Card title="Pays" hint="D'où vos visiteurs se connectent.">
              {v ? <BarList replayKey={replay} rows={v.countries.map((c) => ({ label: `${flag(c.country)} ${countryName(c.country)}`, value: c.n }))} fmt={(n) => String(n)} /> : <Empty text={visitorsError ? "Indisponible pour le moment." : "Chargement…"} />}
            </Card>
          </div>
          <Card title="Visites dans le temps" hint={hourly ? "Heure par heure" : "Jour par jour"}>
            {v && v.total > 0 ? <LineChart replayKey={replay} labels={chart.labels} cur={chart.visits} fmt={(n) => String(Math.round(n))} ariaLabel="Visites dans le temps" /> : <Empty />}
          </Card>
        </>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Ce qui se vend le mieux" hint="Vos produits, classés par valeur commandée.">
          <BarList replayKey={replay} rows={topProducts.map(([name, e]) => ({ label: name, value: e.revenue, sub: `· ${e.qty} vendu${e.qty > 1 ? "s" : ""}` }))} fmt={(n) => money(n)} />
        </Card>
        <Card title="Pays d'où viennent vos commandes" hint="Les pays, classés par nombre de commandes.">
          <BarList replayKey={replay} rows={topCountries.map(([c, n]) => ({ label: `${flag(c)} ${countryName(c)}`, value: n }))} fmt={(n) => `${n} commande${n > 1 ? "s" : ""}`} />
        </Card>
        <Card title="Villes qui commandent le plus" hint="Ville et pays, classés par nombre de commandes.">
          <BarList replayKey={replay} rows={topCities.map((x) => ({ label: `${x.city}`, value: x.n, sub: `· ${flag(x.country)} ${countryName(x.country)}` }))} fmt={(n) => `${n} commande${n > 1 ? "s" : ""}`} />
        </Card>
      </div>
    </div>
  );
}
