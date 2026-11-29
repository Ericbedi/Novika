"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { notificationSound } from "@/lib/notification-sound";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function subscribePush(store: string): Promise<boolean> {
  try {
    if (!VAPID || !("serviceWorker" in navigator) || !("PushManager" in window)) return false;
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID) }));
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store, subscription: sub.toJSON() }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Bandeau « Activer le son et les alertes » : le navigateur exige un geste pour jouer le son
 * et une autorisation pour les notifications du téléphone. Disparaît dès que c'est activé.
 */
export function OrderAlertsBanner({ store }: { store: string }) {
  const [soundOn, setSoundOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Déjà autorisé : on réabonne l'appareil sans rien demander
    if (typeof Notification !== "undefined" && Notification.permission === "granted") void subscribePush(store);
    // Un premier geste sur la page débloque le son
    const done = () => setSoundOn(true);
    window.addEventListener("pointerdown", done, { once: true });
    window.addEventListener("keydown", done, { once: true });
    return () => {
      window.removeEventListener("pointerdown", done);
      window.removeEventListener("keydown", done);
    };
  }, [store]);

  const needsPush =
    typeof Notification !== "undefined" && Boolean(VAPID) && Notification.permission === "default";
  if (soundOn && !needsPush) return null;

  const activate = async () => {
    setBusy(true);
    await notificationSound.unlockAudio();
    void notificationSound.testOrderSound();
    setSoundOn(true);
    if (typeof Notification !== "undefined" && VAPID && Notification.permission === "default") {
      const perm = await Notification.requestPermission();
      if (perm === "granted") await subscribePush(store);
    }
    setBusy(false);
  };

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-950">
      <span className="flex items-center gap-2 min-w-0">
        <BellRing className="h-4 w-4 shrink-0 text-amber-700" />
        <span className="truncate">Activez le son et les alertes pour être prévenu à chaque nouvelle commande.</span>
      </span>
      <button
        type="button"
        onClick={activate}
        disabled={busy}
        className="shrink-0 px-3 py-1.5 rounded-md bg-amber-700 text-white font-bold hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
      >
        Activer
      </button>
    </div>
  );
}
