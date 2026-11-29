"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Décalage en ms (pour échelonner plusieurs blocs côte à côte) */
  delay?: number;
}

/**
 * Apparition douce (fondu + légère montée) quand le bloc entre à l'écran.
 * Sans IntersectionObserver, ou si l'animation est réduite par l'utilisateur,
 * le contenu s'affiche directement : aucune information n'est jamais cachée.
 */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    setArmed(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ ["--sf-delay" as string]: `${delay}ms` }}
      className={cn(armed && "sf-reveal", armed && visible && "is-visible", className)}
    >
      {children}
    </div>
  );
}
