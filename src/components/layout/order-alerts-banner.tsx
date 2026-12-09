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

let lastSubscribeError = "";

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
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      lastSubscribeError = `${data?.error || "Erreur serveur"}${data?.detail ? " (" + data.detail + ")" : ""}`;
      return false;
    }
    return true;
  } catch (e: unknown) {
    lastSubscribeError = String((e as Error)?.message || e).slice(0, 120);
    return false;
  }
}

const FLAG = "novika_alerts_on";
const DISMISS = "novika_alerts_blocked_hint_closed";

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignoré */
  }
};

/** Envoie une vraie notification de test à cet appareil et rend le résultat exact du serveur. */
export async function sendTestAlert(store: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store }),
    });
    const d = await res.json().catch(() => null);
    return { ok: Boolean(d?.success), message: String(d?.message || d?.error || "Test impossible.") };
  } catch {
    return { ok: false, message: "Test impossible : connexion au serveur interrompue." };
  }
}

/** Débloque le son, demande l'autorisation des notifications et abonne l'appareil. */
/** Active les alertes : « subscribed » ne vaut vrai que si l'appareil est bien enregistré côté serveur. */
async function enableAlerts(store: string): Promise<{ granted: boolean; blocked: boolean; subscribed: boolean }> {
  await notificationSound.unlockAudio();
  void notificationSound.testOrderSound();
  if (typeof Notification === "undefined" || !VAPID) return { granted: true, blocked: false, subscribed: false };
  let perm = Notification.permission;
  if (perm === "default") perm = await Notification.requestPermission();
  if (perm === "granted") {
    const subscribed = await subscribePush(store);
    return { granted: true, blocked: false, subscribed };
  }
  return { granted: false, blocked: perm === "denied", subscribed: false };
}

/**
 * Bandeau « Activer le son et les alertes » : le navigateur exige un geste pour jouer le son
 * et une autorisation pour les notifications du téléphone.
 * Une fois activé, il ne revient plus : l'état est gardé sur l'appareil et le son se débloque seul au premier toucher.
 */
export function OrderAlertsBanner({ store }: { store: string }) {
  const [ready, setReady] = useState(false);
  const [on, setOn] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hasApi = typeof Notification !== "undefined";
    const perm = hasApi ? Notification.permission : "unsupported";
    const flagged = read(FLAG) === "1";

    if (perm === "granted") {
      // Ne marque l'appareil comme activé que si l'enregistrement a réussi ; sinon le bandeau reste visible pour réessayer
      void subscribePush(store).then((ok) => {
        if (ok) {
          write(FLAG, "1");
          setOn(true);
        } else {
          setOn(false);
        }
      });
    } else if (perm === "denied") {
      setBlocked(read(DISMISS) !== "1");
      setOn(true);
    } else if (perm === "unsupported" && flagged) {
      setOn(true);
    }
    setReady(true);

    // Appareil déjà activé : le premier toucher débloque le son sans rien afficher
    const unlock = () => void notificationSound.unlockAudio();
    if (flagged || perm === "granted") {
      window.addEventListener("pointerdown", unlock, { once: true });
      window.addEventListener("keydown", unlock, { once: true });
    }
    // Première visite sur cet appareil : le premier toucher demande tout seul l'autorisation, sans chercher le bouton
    const auto = async () => {
      const r = await enableAlerts(store);
      if (r.blocked) setBlocked(read(DISMISS) !== "1");
      if (r.granted && r.subscribed) {
        write(FLAG, "1");
        setOn(true);
        const t = await sendTestAlert(store);
        setNotice(t);
        if (t.ok) window.setTimeout(() => setNotice(null), 8000);
      } else if (r.granted) {
        setNotice({ ok: false, message: `Les alertes n'ont pas pu être enregistrées sur cet appareil. ${lastSubscribeError ? "Détail : " + lastSubscribeError : "Appuyez sur « Activer » pour réessayer."}` });
      }
    };
    const needsAuto = perm === "default" || (perm === "unsupported" && !flagged);
    if (needsAuto) {
      // « click » compte comme geste de l'utilisateur sur téléphone comme sur ordinateur (pas « pointerdown »)
      window.addEventListener("click", auto, { once: true });
      window.addEventListener("keydown", auto, { once: true });
    }
    // L'application ouverte joue le son de commande quand une alerte arrive
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "ORDER_PUSH") void notificationSound.playOrderSound();
    };
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("click", auto);
      window.removeEventListener("keydown", auto);
      if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, [store]);

  const activate = async () => {
    setBusy(true);
    const r = await enableAlerts(store);
    setBusy(false);
    if (r.blocked) setBlocked(true);
    if (r.granted && r.subscribed) {
      write(FLAG, "1");
      setOn(true);
      const t = await sendTestAlert(store);
      setNotice(t);
      if (t.ok) window.setTimeout(() => setNotice(null), 8000);
    } else if (r.granted) {
      setNotice({ ok: false, message: `Les alertes n'ont pas pu être enregistrées sur cet appareil. ${lastSubscribeError ? "Détail : " + lastSubscribeError : "Vérifiez votre connexion puis réessayez."}` });
    }
  };

  if (!ready) return null;

  if (notice) {
    const good = notice.ok;
    return (
      <div
        role="status"
        className={`flex items-center justify-between gap-3 px-4 py-2 border-b text-xs ${
          good ? "bg-emerald-50 border-emerald-200 text-emerald-950" : "bg-red-50 border-red-200 text-red-950"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <BellRing className={`h-4 w-4 shrink-0 ${good ? "text-emerald-700" : "text-red-700"}`} />
          <span>{good ? `Alertes activées. ${notice.message}` : notice.message}</span>
        </span>
        <button
          type="button"
          onClick={() => setNotice(null)}
          className="shrink-0 px-3 py-1.5 rounded-md border border-current/30 font-bold cursor-pointer"
        >
          Fermer
        </button>
      </div>
    );
  }

  if (on && blocked) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-950">
        <span className="flex items-center gap-2 min-w-0">
          <BellRing className="h-4 w-4 shrink-0 text-amber-700" />
          <span>Les alertes sont bloquées pour ce site. Autorisez les notifications dans les réglages du navigateur pour les recevoir.</span>
        </span>
        <button
          type="button"
          onClick={() => {
            write(DISMISS, "1");
            setBlocked(false);
          }}
          className="shrink-0 px-3 py-1.5 rounded-md border border-amber-300 font-bold hover:bg-amber-100 cursor-pointer"
        >
          Fermer
        </button>
      </div>
    );
  }

  if (on) return null;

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
