"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { REVIEW_MAX_PHOTOS } from "@/lib/review-links";

interface LinkInfo {
  store: string;
  order_number: string;
  first_name: string;
  items: { product_id: string | null; name: string }[];
  used: boolean;
  expired: boolean;
}

/** Page d'avis du client : une note, un commentaire, jusqu'à 3 photos et un vocal. */
export default function ReviewPage() {
  const params = useParams<{ token: string }>();
  const token = String(params?.token || "");
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [productId, setProductId] = useState<string>("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [audio, setAudio] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    fetch(`/api/reviews/public?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!d.success) setLoadError(d.error || "Lien d'avis invalide.");
        else setInfo(d);
      })
      .catch(() => setLoadError("Impossible de charger cette page. Réessayez."));
  }, [token]);

  useEffect(() => {
    if (info && info.items.length === 1 && info.items[0].product_id) setProductId(info.items[0].product_id);
  }, [info]);

  const upload = async (file: File, kind: "photo" | "audio"): Promise<string> => {
    const fd = new FormData();
    fd.append("token", token);
    fd.append("file", file);
    const r = await fetch("/api/reviews/upload", { method: "POST", body: fd });
    const d = await r.json();
    if (!r.ok || !d.success) throw new Error(d.error || "Envoi impossible.");
    if (kind === "photo" && d.kind !== "photo") throw new Error("Ce fichier n'est pas une photo.");
    return d.url as string;
  };

  const onPhotos = async (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const room = REVIEW_MAX_PHOTOS - photos.length;
    for (const f of Array.from(files).slice(0, Math.max(0, room))) {
      try {
        const url = await upload(f, "photo");
        setPhotos((p) => [...p, url]);
      } catch (e) {
        setError((e as Error).message);
      }
    }
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => { if (ev.data.size) chunksRef.current.push(ev.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        try {
          const file = new File([blob], "vocal", { type: type.split(";")[0] });
          setAudio(await upload(file, "audio"));
        } catch (e) {
          setError((e as Error).message);
        }
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch {
      setError("Le micro n'est pas accessible. Autorisez-le dans votre navigateur, ou envoyez une photo.");
    }
  };

  const stopRecording = () => {
    recRef.current?.stop();
    setRecording(false);
  };

  const submit = async () => {
    if (rating < 1) { setError("Choisissez une note de 1 à 5."); return; }
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/reviews/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, rating, comment, photos, audio, productId: productId || null }),
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || "Envoi impossible.");
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <main className="min-h-screen bg-[#F8F7F4] px-4 py-8">
      <div className="mx-auto w-full max-w-md rounded-2xl bg-white p-6 shadow-sm">{children}</div>
    </main>
  );

  if (loadError) return shell(<p className="text-sm text-[#111]">{loadError}</p>);
  if (!info) return shell(<p className="text-sm text-[#555]">Chargement…</p>);
  if (done) return shell(<p className="text-base font-semibold text-[#111]">Merci pour votre avis ! Il sera publié après vérification.</p>);
  if (info.used) return shell(<p className="text-sm text-[#111]">Un avis a déjà été déposé avec ce lien. Merci !</p>);
  if (info.expired) return shell(<p className="text-sm text-[#111]">Ce lien d'avis a expiré.</p>);

  return shell(
    <div className="space-y-5">
      <div>
        <p className="text-xs text-[#666]">{info.store}</p>
        <h1 className="mt-1 text-xl font-semibold text-[#111]">{info.first_name ? `Bonjour ${info.first_name}, ` : ""}donnez votre avis</h1>
        <p className="mt-1 text-sm text-[#555]">Commande {info.order_number}</p>
      </div>

      {info.items.length > 1 && (
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-[#111]">Quel produit ?</span>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm">
            <option value="">Choisissez</option>
            {info.items.filter((i) => i.product_id).map((i) => (
              <option key={i.product_id!} value={i.product_id!}>{i.name}</option>
            ))}
          </select>
        </label>
      )}

      <div className="space-y-1.5">
        <span className="text-sm font-semibold text-[#111]">Votre note</span>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} sur 5`}
              className={`h-11 w-11 rounded-full border-2 text-lg ${n <= rating ? "border-[#111] bg-[#111] text-white" : "border-black/15 text-[#111]"}`}>
              ★
            </button>
          ))}
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="text-sm font-semibold text-[#111]">Votre commentaire (facultatif)</span>
        <textarea value={comment} onChange={(e) => setComment(e.target.value.slice(0, 1000))} rows={4}
          className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm" placeholder="Ce que vous en pensez" />
      </label>

      <div className="space-y-1.5">
        <span className="text-sm font-semibold text-[#111]">Photos (jusqu'à {REVIEW_MAX_PHOTOS})</span>
        <input type="file" accept="image/*" multiple disabled={photos.length >= REVIEW_MAX_PHOTOS}
          onChange={(e) => onPhotos(e.target.files)} className="block w-full text-sm" />
        {photos.length > 0 && <p className="text-xs text-[#555]">{photos.length} photo(s) ajoutée(s)</p>}
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-semibold text-[#111]">Vocal (facultatif)</span>
        {audio ? (
          <p className="text-sm text-[#111]">Vocal enregistré.</p>
        ) : recording ? (
          <button type="button" onClick={stopRecording} className="rounded-lg bg-[#111] px-4 py-2.5 text-sm font-semibold text-white">Arrêter l'enregistrement</button>
        ) : (
          <button type="button" onClick={startRecording} className="rounded-lg border border-black/15 px-4 py-2.5 text-sm font-semibold text-[#111]">Enregistrer un vocal</button>
        )}
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <button type="button" onClick={submit} disabled={busy || rating < 1}
        className="w-full rounded-lg bg-[#111] px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">
        {busy ? "Envoi…" : "Envoyer mon avis"}
      </button>
    </div>
  );
}
