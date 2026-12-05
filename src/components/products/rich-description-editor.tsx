"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Bold,
  Italic,
  Underline,
  ChevronDown,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  IndentIncrease,
  IndentDecrease,
  Link as LinkIcon,
  Image as ImageIcon,
  Video,
  Table,
  Code,
  Sparkles,
  RemoveFormatting,
  Eye,
  Plus,
  Minus,
  CheckCircle,
  AlertTriangle,
  Wand2,
  Undo2,
  Redo2,
} from "lucide-react";
import {
  sanitizeProductDescription,
  formatAiStructuredDescription,
  HtmlSanitizeReport,
} from "@/lib/server-html-sanitizer";
import { ProductDescription, DESCRIPTION_TYPOGRAPHY } from "./product-description";
import { ImagePicker, SelectedImageData } from "@/components/media/ImagePicker";
import { VideoEmbedModal } from "@/components/media/VideoEmbedModal";
import { cn } from "@/lib/utils";

interface RichDescriptionEditorProps {
  value: string;
  onChange: (value: string) => void;
  productTitle?: string;
  storeSlug?: string;
  onOpenAiGenerator?: () => void;
}

type BlockTag = "p" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "blockquote";

/** Boutons de la barre d'outils (style Shopify) : icône seule, rond gris quand l'option est active. */
const TB = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg text-[#303030] hover:bg-[#EAEAE6] disabled:opacity-30 disabled:cursor-not-allowed transition-colors";
const TB_ON = "bg-[#DEDED9] hover:bg-[#DEDED9]";

/** Couleurs de texte proposées (hexadécimal : conservées à l'enregistrement par le nettoyeur de sécurité). */
const TEXT_COLORS: [string, string][] = [
    ["#111111", "Noir"],
    ["#6B7280", "Gris"],
    ["#DC2626", "Rouge"],
    ["#EA580C", "Orange"],
    ["#CA8A04", "Jaune foncé"],
    ["#16A34A", "Vert"],
    ["#0D9488", "Turquoise"],
    ["#2563EB", "Bleu"],
    ["#7C3AED", "Violet"],
    ["#DB2777", "Rose"],
    ["#92400E", "Marron"],
    ["#FFFFFF", "Blanc"],
  ];

/** Styles de bloc proposés dans le menu : Paragraphe, Titre 1 à 6, Bloc de citation. */
const BLOCK_OPTIONS: { tag: BlockTag; label: string; preview: string }[] = [
  { tag: "p", label: "Paragraphe", preview: "text-sm font-medium" },
  { tag: "h1", label: "Titre 1", preview: "text-3xl font-black" },
  { tag: "h2", label: "Titre 2", preview: "text-2xl font-extrabold" },
  { tag: "h3", label: "Titre 3", preview: "text-xl font-bold" },
  { tag: "h4", label: "Titre 4", preview: "text-base font-bold" },
  { tag: "h5", label: "Titre 5", preview: "text-sm font-bold" },
  { tag: "h6", label: "Titre 6", preview: "text-[11px] font-bold" },
  { tag: "blockquote", label: "Bloc de citation", preview: "text-sm font-medium border-l-4 border-stone-400 pl-3" },
];

export function RichDescriptionEditor({
  value,
  onChange,
  productTitle = "Nouveau produit",
  storeSlug = "kelio",
  onOpenAiGenerator,
}: RichDescriptionEditorProps) {
  const [mode, setMode] = useState<"visual" | "html" | "preview">("visual");
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [alignMenuOpen, setAlignMenuOpen] = useState(false);
  const [lastColor, setLastColor] = useState("#111111");
  const [fmt, setFmt] = useState({ bold: false, italic: false, underline: false, ul: false, ol: false, align: "left" as "left" | "center" | "right" | "justify" });
  const [currentBlock, setCurrentBlock] = useState<BlockTag>("p");
  const [cleanFeedback, setCleanFeedback] = useState<string | null>(null);
  const [isImagePickerOpen, setIsImagePickerOpen] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const [selectedImg, setSelectedImg] = useState<HTMLImageElement | null>(null);
  const [, setImgTick] = useState(0);
  const isInternalUpdateRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const histRef = useRef<string[]>([]);
  const histIdxRef = useRef(-1);
  const lastPushRef = useRef(0);

  // Synchronisation du contenu dans l'éditeur visuel UNIQUEMENT lors des changements externes (Prompt 17-J)
  // Ne JAMAIS réécraser innerHTML pendant que l'utilisateur est en train de taper !
  useEffect(() => {
    if (editorRef.current && mode === "visual") {
      if (isInternalUpdateRef.current) {
        isInternalUpdateRef.current = false;
        return;
      }
      if (editorRef.current.innerHTML !== (value || "")) {
        editorRef.current.innerHTML = value || "";
        if (histRef.current.length === 0) {
          histRef.current = [value || ""];
          histIdxRef.current = 0;
        } else {
          // Changement venu de l'extérieur (trame, import) : reste annulable
          histRef.current.length = histIdxRef.current + 1;
          histRef.current.push(value || "");
          histIdxRef.current = histRef.current.length - 1;
        }
      } else if (histRef.current.length === 0) {
        histRef.current = [value || ""];
        histIdxRef.current = 0;
      }
    }
  }, [value, mode]);


  // Rognage non destructif d'une image (cadrage, position, taille) — enregistré en attributs sûrs
  const RATIO_STYLE: Record<string, string> = { "1-1": "1 / 1", "4-3": "4 / 3", "3-4": "3 / 4", "16-9": "16 / 9" };
  const applyImgProps = (changes: { ratio?: string | null; pos?: string | null; size?: string | null }) => {
    const img = selectedImg;
    if (!img) return;
    const setOrClear = (attr: string, v: string | null | undefined) => {
      if (v === undefined) return;
      if (v === null) img.removeAttribute(attr);
      else img.setAttribute(attr, v);
    };
    setOrClear("data-ratio", changes.ratio);
    setOrClear("data-pos", changes.pos);
    setOrClear("data-size", changes.size);
    // Aperçu dans l'éditeur (le style est retiré à l'affichage public, les attributs restent)
    const ratio = img.getAttribute("data-ratio");
    const pos = img.getAttribute("data-pos");
    const size = img.getAttribute("data-size");
    img.style.aspectRatio = ratio ? RATIO_STYLE[ratio] : "";
    const pct = size && /^w(25|50|75)$/.test(size) ? size.slice(1) : null;
    img.style.width = pct ? `${pct}%` : ratio ? "100%" : "";
    img.style.objectFit = ratio ? "cover" : "";
    img.style.objectPosition = pos === "top" ? "top" : pos === "bottom" ? "bottom" : "center";
    img.style.maxWidth = pct ? "100%" : size === "small" ? "260px" : size === "medium" ? "420px" : "100%";
    img.style.height = "auto";
    handleInput(true);
    setImgTick((n) => n + 1);
  };

  // Poignée d'étirement : la largeur s'accroche à 25 %, 50 %, 75 % ou 100 % de la zone de texte (souris et tactile)
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const img = selectedImg;
    const ed = editorRef.current;
    if (!img || !ed) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = img.getBoundingClientRect().width;
    const full = Math.max(1, ed.clientWidth - 32);
    const move = (ev: PointerEvent) => {
      const w = Math.min(full, Math.max(full * 0.2, startW + (ev.clientX - startX)));
      const ratio = w / full;
      const next = ratio > 0.88 ? null : ratio > 0.62 ? "w75" : ratio > 0.37 ? "w50" : "w25";
      if ((img.getAttribute("data-size") || null) !== next) applyImgProps({ size: next });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // Rognage par la poignée du bas : la hauteur passe à 50, 75, 100, 125 ou 150 % de la largeur
  const CROP_STEPS = [50, 75, 100, 125, 150];
  const CROP_ASPECT: Record<number, string> = { 50: "2 / 1", 75: "4 / 3", 100: "1 / 1", 125: "4 / 5", 150: "2 / 3" };
  const applyCrop = (pct: number) => {
    const img = selectedImg;
    if (!img) return;
    img.setAttribute("data-crop", String(pct));
    img.style.aspectRatio = CROP_ASPECT[pct];
    img.style.objectFit = "cover";
    handleInput(true);
    setImgTick((n) => n + 1);
  };
  const startCrop = (e: React.PointerEvent<HTMLDivElement>) => {
    const img = selectedImg;
    if (!img) return;
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const rect = img.getBoundingClientRect();
    const startH = rect.height;
    const w = Math.max(1, rect.width);
    const move = (ev: PointerEvent) => {
      const h = Math.max(w * 0.4, startH + (ev.clientY - startY));
      const pct = (h / w) * 100;
      const nearest = CROP_STEPS.reduce((a, b) => (Math.abs(b - pct) < Math.abs(a - pct) ? b : a));
      if (Number(img.getAttribute("data-crop")) !== nearest) applyCrop(nearest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // Alignement d'une image seule (gauche, centre, droite) : enregistré dans data-align
  const setImgAlign = (img: HTMLImageElement, align: "left" | "center" | "right") => {
    img.setAttribute("data-align", align);
    img.style.display = "block";
    img.style.marginLeft = align === "right" || align === "center" ? "auto" : "0";
    img.style.marginRight = align === "left" || align === "center" ? "auto" : "0";
    handleInput(true);
    setImgTick((n) => n + 1);
  };

  const removeSelectedImage = () => {
    if (!selectedImg) return;
    const figure = selectedImg.closest("figure");
    (figure || selectedImg).remove();
    setSelectedImg(null);
    handleInput(true);
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (selectedImg) selectedImg.style.outline = "";
    if (target.tagName === "IMG") {
      const img = target as HTMLImageElement;
      img.style.outline = "3px solid #C2410C";
      img.style.outlineOffset = "2px";
      setSelectedImg(img);
      const a = img.getAttribute("data-align");
      if (a === "left" || a === "center" || a === "right") setFmt((prev) => ({ ...prev, align: a }));
    } else {
      setSelectedImg(null);
    }
  };

  const handleInput = (force = false) => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML.replace(/outline:\s*[^;"]*;?\s*outline-offset:\s*[^;"]*;?/g, "");
      isInternalUpdateRef.current = true;
      // Historique « annuler / rétablir » : la frappe rapprochée est regroupée, les actions (image, suppression) forment une étape
      const h = histRef.current;
      if (h[histIdxRef.current] !== html) {
        const now = Date.now();
        const merge = !force && now - lastPushRef.current < 800 && histIdxRef.current === h.length - 1 && h.length > 1;
        h.length = histIdxRef.current + 1;
        if (merge) h[h.length - 1] = html;
        else h.push(html);
        if (h.length > 60) h.shift();
        histIdxRef.current = h.length - 1;
        lastPushRef.current = now;
        setImgTick((n) => n + 1);
      }
      // Nettoyage HTML : UNIQUEMENT à l'enregistrement et à l'affichage, JAMAIS à chaque frappe ! (Prompt 17-J)
      onChange(html);
    }
  };

  const restoreHistory = (idx: number) => {
    const h = histRef.current;
    if (!editorRef.current || idx < 0 || idx >= h.length) return;
    histIdxRef.current = idx;
    editorRef.current.innerHTML = h[idx];
    isInternalUpdateRef.current = true;
    setSelectedImg(null);
    onChange(h[idx]);
    setImgTick((n) => n + 1);
  };
  const undo = () => restoreHistory(histIdxRef.current - 1);
  const redo = () => restoreHistory(histIdxRef.current + 1);
  const canUndo = histIdxRef.current > 0;
  const canRedo = histIdxRef.current < histRef.current.length - 1;

  const execCmd = (command: string, arg: string | undefined = undefined) => {
    if (mode !== "visual") return;
    document.execCommand(command, false, arg);
    handleInput();
  };

  // Raccourcis clavier usuels (Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Z, Ctrl+Y, Ctrl+K)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mode !== "visual") return;
    if (selectedImg && (e.key === "Delete" || e.key === "Backspace")) {
      e.preventDefault();
      removeSelectedImage();
      return;
    }
    const isMod = e.ctrlKey || e.metaKey;

    if (isMod) {
      const key = e.key.toLowerCase();
      if (key === "b") {
        e.preventDefault();
        execCmd("bold");
      } else if (key === "i") {
        e.preventDefault();
        execCmd("italic");
      } else if (key === "u") {
        e.preventDefault();
        execCmd("underline");
      } else if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      } else if (key === "k") {
        e.preventDefault();
        handleInsertLink();
      }
    }
  };

  // Style du bloc où se trouve le curseur (affiché dans le menu de styles)
  useEffect(() => {
    const onSel = () => {
      const root = editorRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.rangeCount === 0 || !root.contains(sel.anchorNode)) return;
      try {
        const q = (c: string) => document.queryCommandState(c);
        const align = q("justifyCenter") ? "center" : q("justifyRight") ? "right" : q("justifyFull") ? "justify" : "left";
        const next = { bold: q("bold"), italic: q("italic"), underline: q("underline"), ul: q("insertUnorderedList"), ol: q("insertOrderedList"), align } as const;
        setFmt((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : { ...next }));
      } catch {
        /* état non disponible : les boutons restent neutres */
      }
      let n: Node | null = sel.anchorNode;
      while (n && n !== root) {
        if (n.nodeType === 1) {
          const t = (n as HTMLElement).tagName.toLowerCase();
          if (["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote"].includes(t)) {
            setCurrentBlock(t as BlockTag);
            return;
          }
        }
        n = n.parentNode;
      }
      setCurrentBlock("p");
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  // Ferme les menus (style, couleur, alignement, tableau) au clic en dehors
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest("[data-tb-menu]")) return;
      setBlockMenuOpen(false);
      setColorMenuOpen(false);
      setAlignMenuOpen(false);
      setTableMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const applyColor = (color: string) => {
    if (mode !== "visual") return;
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand("foreColor", false, color);
    document.execCommand("styleWithCSS", false, "false");
    setLastColor(color);
    setColorMenuOpen(false);
    handleInput();
  };

  const applyAlign = (command: "justifyLeft" | "justifyCenter" | "justifyRight" | "justifyFull") => {
    const img = selectedImg;
    if (img) {
      const v = command === "justifyLeft" ? "left" : command === "justifyCenter" ? "center" : command === "justifyRight" ? "right" : null;
      if (v) setImgAlign(img, v);
      setFmt((prev) => ({ ...prev, align: v ?? "justify" }));
    } else {
      execCmd(command);
    }
    setAlignMenuOpen(false);
  };

  // Retrait : s'applique aux listes (sous-liste) ; un paragraphe n'a pas de retrait dans la fiche
  const applyIndent = (direction: "indent" | "outdent") => {
    if (mode !== "visual") return;
    if (fmt.ul || fmt.ol) {
      execCmd(direction);
    } else {
      setCleanFeedback("Le retrait s'applique aux listes à puces ou numérotées.");
      setTimeout(() => setCleanFeedback(null), 2500);
    }
  };

  const handleInsertHeading = (tag: BlockTag) => {
    if (mode !== "visual") return;
    document.execCommand("formatBlock", false, `<${tag}>`);
    setCurrentBlock(tag);
    setBlockMenuOpen(false);
    handleInput();
  };

  const handleInsertLink = () => {
    const url = prompt("Entrez l'URL du lien (ex: https://...) :");
    if (url && url.trim()) {
      const targetAttr = ' target="_blank" rel="noopener noreferrer nofollow"';
      if (mode === "visual") {
        const selection = window.getSelection();
        const selectedText = selection?.toString()?.trim() || url.trim();
        const linkHtml = `<a href="${url.trim()}"${targetAttr}>${selectedText}</a>`;
        document.execCommand("insertHTML", false, linkHtml);
        handleInput();
      } else {
        onChange(value + ` <a href="${url.trim()}"${targetAttr}>${url.trim()}</a>`);
      }
    }
  };

  // Remplacement de tout prompt() par le sélecteur d'image unifié (Prompt 17-G)
  const handleInsertImage = () => {
    setIsImagePickerOpen(true);
  };

  const handleSelectImage = (imageData: SelectedImageData) => {
    const { url, altText = productTitle, align = "center", width = "medium" } = imageData;
    const widthClass = width === "small" ? "max-w-xs" : width === "medium" ? "max-w-md" : "w-full";
    const alignClass = align === "left" ? "mr-auto text-left" : align === "right" ? "ml-auto text-right" : "mx-auto text-center";

    const imageHtml = `<figure class="my-4 ${alignClass}"><img src="${url}" alt="${altText.replace(/"/g, "&quot;")}" class="${widthClass} rounded-xl shadow-xs inline-block" loading="lazy" /><figcaption class="text-xs text-stone-500 mt-1">${altText.replace(/</g, "&lt;")}</figcaption></figure><p><br></p>`;

    if (mode === "visual") {
      editorRef.current?.focus();
      document.execCommand("insertHTML", false, imageHtml);
      handleInput();
    } else {
      onChange(value + "\n" + imageHtml);
    }
    setIsImagePickerOpen(false);
  };

  // Remplacement de tout prompt() par la modale vidéo YouTube/Vimeo sécurisée (Prompt 17-G)
  const handleInsertVideo = () => {
    setIsVideoModalOpen(true);
  };

  const handleSelectVideo = (embedUrl: string) => {
    const iframeHtml = `<div class="aspect-video w-full my-4 rounded-xl overflow-hidden shadow-xs"><iframe src="${embedUrl}" width="100%" height="315" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div><p><br></p>`;
    if (mode === "visual") {
      editorRef.current?.focus();
      document.execCommand("insertHTML", false, iframeHtml);
      handleInput();
    } else {
      onChange(value + "\n" + iframeHtml);
    }
    setIsVideoModalOpen(false);
  };

  // Support direct du glisser-déposer et du collage d'image dans l'éditeur (Prompt 17-G & 17-J)
  const handleDirectFileUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const isGif = file.type === "image/gif" || /\.gif$/i.test(file.name);
    const maxSize = isGif ? 8 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxSize) {
      alert(
        isGif
          ? "L'animation GIF dépasse la taille maximale autorisée de 8 Mo."
          : "L'image dépasse la taille maximale autorisée de 5 Mo."
      );
      return;
    }
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("storeSlug", storeSlug);
      formData.append("contextType", "description");
      formData.append("altText", productTitle);

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.success && (data.media?.url || data.url)) {
        handleSelectImage({
          url: data.media?.url || data.url,
          altText: productTitle,
          align: "center",
          width: "medium",
        });
      }
    } catch (e) {
      console.error("Échec de l'upload direct :", e);
    }
  };

  const handleEditorPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) handleDirectFileUpload(file);
        return;
      }
    }
  };

  const handleEditorDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith("image/")) {
        handleDirectFileUpload(file);
      }
    }
  };

  const handleInsertTable = () => {
    const tableHtml = `
      <table class="w-full my-4 border border-[#E6E0D4] text-xs text-left">
        <thead>
          <tr class="bg-[#FAF8F5] border-b border-[#E6E0D4] font-bold">
            <th class="p-2.5 border-r border-[#E6E0D4]">Caractéristique</th>
            <th class="p-2.5">Détails</th>
          </tr>
        </thead>
        <tbody>
          <tr class="border-b border-[#E6E0D4]/70">
            <td class="p-2.5 border-r border-[#E6E0D4]/70 font-medium">Origine</td>
            <td class="p-2.5">Naturelle / Biologique</td>
          </tr>
          <tr>
            <td class="p-2.5 border-r border-[#E6E0D4]/70 font-medium">Contenance</td>
            <td class="p-2.5">Flacon 100 ml</td>
          </tr>
        </tbody>
      </table>
      <p><br></p>
    `;
    if (mode === "visual") {
      document.execCommand("insertHTML", false, tableHtml);
      handleInput();
    } else {
      onChange(value + "\n" + tableHtml);
    }
    setTableMenuOpen(false);
  };

  const handleAddTableRow = () => {
    if (mode !== "visual" || !editorRef.current) return;
    const table = editorRef.current.querySelector("table");
    if (!table) {
      handleInsertTable();
      return;
    }
    const tbody = table.querySelector("tbody") || table;
    const row = document.createElement("tr");
    row.className = "border-b border-[#E6E0D4]/70";
    const colCount = table.querySelector("tr")?.children.length || 2;
    for (let i = 0; i < colCount; i++) {
      const cell = document.createElement("td");
      cell.className = "p-2.5 border-r border-[#E6E0D4]/70 text-xs";
      cell.innerHTML = "Nouvelle cellule";
      row.appendChild(cell);
    }
    tbody.appendChild(row);
    handleInput();
    setTableMenuOpen(false);
  };

  const handleDeleteTableRow = () => {
    if (mode !== "visual" || !editorRef.current) return;
    const table = editorRef.current.querySelector("table");
    if (!table) return;
    const rows = table.querySelectorAll("tbody tr");
    if (rows.length > 1) {
      rows[rows.length - 1].remove();
      handleInput();
    }
    setTableMenuOpen(false);
  };

  const handleAddTableColumn = () => {
    if (mode !== "visual" || !editorRef.current) return;
    const table = editorRef.current.querySelector("table");
    if (!table) {
      handleInsertTable();
      return;
    }
    const theadRow = table.querySelector("thead tr");
    if (theadRow) {
      const th = document.createElement("th");
      th.className = "p-2.5 border-r border-[#E6E0D4] font-bold text-xs";
      th.innerHTML = "Colonne";
      theadRow.appendChild(th);
    }
    const bodyRows = table.querySelectorAll("tbody tr");
    bodyRows.forEach((r) => {
      const td = document.createElement("td");
      td.className = "p-2.5 border-r border-[#E6E0D4]/70 text-xs";
      td.innerHTML = "-";
      r.appendChild(td);
    });
    handleInput();
    setTableMenuOpen(false);
  };

  const handleDeleteTableColumn = () => {
    if (mode !== "visual" || !editorRef.current) return;
    const table = editorRef.current.querySelector("table");
    if (!table) return;
    const rows = table.querySelectorAll("tr");
    if (rows.length > 0 && rows[0].children.length > 1) {
      rows.forEach((r) => {
        if (r.lastElementChild) r.lastElementChild.remove();
      });
      handleInput();
    }
    setTableMenuOpen(false);
  };

  // Bouton "Nettoyer la mise en forme" (Prompt 17-F, 5)
  const handleCleanFormatting = () => {
    const report: HtmlSanitizeReport = sanitizeProductDescription(value, {
      productTitle,
    });
    onChange(report.cleanedHtml);

    if (report.hasChanges) {
      setCleanFeedback(
        report.status === "sanitized"
          ? "Éléments non conformes ou scripts neutralisés avec succès."
          : "Styles superflus retirés et mise en forme Kelio appliquée."
      );
    } else {
      setCleanFeedback("Description déjà parfaitement conforme.");
    }
    setTimeout(() => setCleanFeedback(null), 3500);
  };

  // Bouton "Améliorer avec l'IA" (Prompt 17-F, 5)
  const handleAiImprove = () => {
    const formatted = formatAiStructuredDescription({
      title: productTitle,
      rawTextOrHtml: value,
    });
    onChange(formatted);
    setCleanFeedback("Fiche restructurée par l'IA en sections clés (Accroche, Bénéfices, Mode d'emploi).");
    setTimeout(() => setCleanFeedback(null), 4000);
  };

  return (
    <div ref={rootRef} className="relative border border-[#E6E0D4] rounded-2xl bg-white shadow-2xs">
      {/* Barre de notification / Feedback rapide */}
      {cleanFeedback && (
        <div className="px-3.5 py-1.5 bg-emerald-50 border-b border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2 animate-in fade-in duration-150">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{cleanFeedback}</span>
        </div>
      )}

      {/* Barre d'outils façon Shopify : icônes compactes, menus déroulants, boutons actifs en gris */}
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 bg-[#F7F7F5] border-b border-[#E6E0D4] rounded-t-2xl text-xs">
        {/* IA */}
        {onOpenAiGenerator && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onOpenAiGenerator}
            className={TB}
            title="Rédiger avec l'IA"
            aria-label="Rédiger avec l'IA"
          >
            <Sparkles className="w-4 h-4" />
          </button>
        )}

        {/* Style de bloc : Paragraphe, Titre 1 à 6, Bloc de citation */}
        <div className="relative" data-tb-menu>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setBlockMenuOpen((v) => !v);
              setColorMenuOpen(false);
              setAlignMenuOpen(false);
              setTableMenuOpen(false);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#303030] hover:bg-[#EFECE6] min-w-[104px] justify-between"
            title="Style du texte"
            aria-haspopup="listbox"
            aria-expanded={blockMenuOpen}
          >
            <span>{BLOCK_OPTIONS.find((o) => o.tag === currentBlock)?.label || "Paragraphe"}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#666660]" />
          </button>
          {blockMenuOpen && (
            <div className="absolute left-0 top-full mt-1 z-40 w-60 max-h-[70vh] overflow-y-auto rounded-2xl border border-[#E6E0D4] bg-white p-1.5 shadow-xl" role="listbox">
              {BLOCK_OPTIONS.map((o) => (
                <button
                  key={o.tag}
                  type="button"
                  role="option"
                  aria-selected={currentBlock === o.tag}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertHeading(o.tag)}
                  className={cn(
                    "w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left text-[#111111] hover:bg-[#F3EFE6]",
                    currentBlock === o.tag && "bg-[#F3EFE6]"
                  )}
                >
                  <span className="w-4 shrink-0 text-[#0B0B0F]">{currentBlock === o.tag ? "✓" : ""}</span>
                  <span className={o.preview}>{o.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Gras, italique, souligné */}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd("bold")} className={cn(TB, fmt.bold && TB_ON)} title="Gras (Ctrl+B)" aria-pressed={fmt.bold}>
          <Bold className="w-4 h-4" />
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd("italic")} className={cn(TB, fmt.italic && TB_ON)} title="Italique (Ctrl+I)" aria-pressed={fmt.italic}>
          <Italic className="w-4 h-4" />
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd("underline")} className={cn(TB, fmt.underline && TB_ON)} title="Souligné (Ctrl+U)" aria-pressed={fmt.underline}>
          <Underline className="w-4 h-4" />
        </button>

        {/* Couleur du texte */}
        <div className="relative" data-tb-menu>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setColorMenuOpen((v) => !v);
              setBlockMenuOpen(false);
              setAlignMenuOpen(false);
              setTableMenuOpen(false);
            }}
            className={cn(TB, "w-auto gap-0.5 px-1.5", colorMenuOpen && TB_ON)}
            title="Couleur du texte"
            aria-haspopup="menu"
            aria-expanded={colorMenuOpen}
          >
            <span className="flex flex-col items-center leading-none">
              <span className="text-[15px] font-bold text-[#303030]">A</span>
              <span className="mt-0.5 h-[3px] w-4 rounded-full border border-black/10" style={{ backgroundColor: lastColor }} />
            </span>
            <ChevronDown className="w-3 h-3 text-[#666660]" />
          </button>
          {colorMenuOpen && (
            <div className="absolute left-0 top-full mt-1 z-40 w-44 rounded-2xl border border-[#E6E0D4] bg-white p-2.5 shadow-xl" role="menu">
              <div className="grid grid-cols-4 gap-2">
                {TEXT_COLORS.map(([hex, label]) => (
                  <button
                    key={hex}
                    type="button"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyColor(hex)}
                    title={label}
                    aria-label={label}
                    className={cn("h-8 w-8 rounded-full border border-black/15 hover:scale-110 transition-transform", lastColor === hex && "ring-2 ring-offset-1 ring-[#0B0B0F]")}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Alignement */}
        <div className="relative" data-tb-menu>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setAlignMenuOpen((v) => !v);
              setBlockMenuOpen(false);
              setColorMenuOpen(false);
              setTableMenuOpen(false);
            }}
            className={cn(TB, "w-auto gap-0.5 px-1.5", alignMenuOpen && TB_ON)}
            title="Alignement"
            aria-haspopup="menu"
            aria-expanded={alignMenuOpen}
          >
            {fmt.align === "center" ? <AlignCenter className="w-4 h-4" /> : fmt.align === "right" ? <AlignRight className="w-4 h-4" /> : fmt.align === "justify" ? <AlignJustify className="w-4 h-4" /> : <AlignLeft className="w-4 h-4" />}
            <ChevronDown className="w-3 h-3 text-[#666660]" />
          </button>
          {alignMenuOpen && (
            <div className="absolute left-0 top-full mt-1 z-40 flex gap-1 rounded-2xl border border-[#E6E0D4] bg-white p-1.5 shadow-xl" role="menu">
              {([
                ["justifyLeft", "left", "Aligner à gauche", AlignLeft],
                ["justifyCenter", "center", "Centrer", AlignCenter],
                ["justifyRight", "right", "Aligner à droite", AlignRight],
                ["justifyFull", "justify", "Justifier", AlignJustify],
              ] as const).map(([cmd, key, label, Icon]) => (
                <button
                  key={cmd}
                  type="button"
                  role="menuitem"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyAlign(cmd)}
                  title={label}
                  aria-label={label}
                  className={cn(TB, fmt.align === key && TB_ON)}
                >
                  <Icon className="w-4 h-4" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Lien, image, vidéo, tableau */}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={handleInsertLink} className={TB} title="Insérer un lien sécurisé">
          <LinkIcon className="w-4 h-4" />
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={handleInsertImage} className={TB} title="Insérer une image">
          <ImageIcon className="w-4 h-4" />
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={handleInsertVideo} className={TB} title="Insérer une vidéo (YouTube / Vimeo)">
          <Video className="w-4 h-4" />
        </button>
          {/* Menu Tableau */}
          <div className="relative" data-tb-menu>
            <button
              type="button"
              onClick={() => setTableMenuOpen(!tableMenuOpen)}
              className={cn(TB, tableMenuOpen && TB_ON)}
              onMouseDown={(e) => e.preventDefault()}
              title="Tableau (Insérer / Lignes / Colonnes)"
            >
              <Table className="w-4 h-4" /><ChevronDown className="w-3 h-3 -ml-0.5 text-[#666660]" />
            </button>
            {tableMenuOpen && (
              <div className="absolute left-0 mt-1 p-2 rounded-xl bg-white border border-[#E6E0D4] shadow-xl z-20 w-48 space-y-1">
                <button
                  type="button"
                  onClick={handleInsertTable}
                  className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-[#FAF8F5] text-xs font-semibold text-[#111111]"
                >
                  Insérer tableau (2x2)
                </button>
                <div className="border-t border-[#F0EBE0] my-1" />
                <button
                  type="button"
                  onClick={handleAddTableRow}
                  className="w-full text-left px-2 py-1 rounded-lg hover:bg-[#FAF8F5] text-[11px] text-[#4A4A4A] flex items-center justify-between"
                >
                  <span>Ajouter une ligne</span>
                  <Plus className="w-3 h-3 text-emerald-600" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteTableRow}
                  className="w-full text-left px-2 py-1 rounded-lg hover:bg-[#FAF8F5] text-[11px] text-[#4A4A4A] flex items-center justify-between"
                >
                  <span>Supprimer dernière ligne</span>
                  <Minus className="w-3 h-3 text-rose-500" />
                </button>
                <button
                  type="button"
                  onClick={handleAddTableColumn}
                  className="w-full text-left px-2 py-1 rounded-lg hover:bg-[#FAF8F5] text-[11px] text-[#4A4A4A] flex items-center justify-between"
                >
                  <span>Ajouter une colonne</span>
                  <Plus className="w-3 h-3 text-emerald-600" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteTableColumn}
                  className="w-full text-left px-2 py-1 rounded-lg hover:bg-[#FAF8F5] text-[11px] text-[#4A4A4A] flex items-center justify-between"
                >
                  <span>Supprimer dernière colonne</span>
                  <Minus className="w-3 h-3 text-rose-500" />
                </button>
              </div>
            )}
          </div>

        {/* Listes et retrait */}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd("insertUnorderedList")} className={cn(TB, fmt.ul && TB_ON)} title="Liste à puces" aria-pressed={fmt.ul}>
          <List className="w-4 h-4" />
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd("insertOrderedList")} className={cn(TB, fmt.ol && TB_ON)} title="Liste numérotée" aria-pressed={fmt.ol}>
          <ListOrdered className="w-4 h-4" />
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => applyIndent("outdent")} className={TB} title="Réduire le retrait (listes)">
          <IndentDecrease className="w-4 h-4" />
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => applyIndent("indent")} className={TB} title="Augmenter le retrait (listes)">
          <IndentIncrease className="w-4 h-4" />
        </button>

        {/* Effacer la mise en forme */}
        <button
          type="button"
          id="btn-clean-formatting"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleCleanFormatting}
          className={TB}
          title="Effacer la mise en forme (retire les styles superflus)"
          aria-label="Effacer la mise en forme"
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>

        {/* À droite : annuler / rétablir, code HTML, aperçu vitrine */}
        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" id="btn-editor-undo" onMouseDown={(e) => e.preventDefault()} onClick={undo} disabled={!canUndo} title="Annuler (Ctrl+Z)" className={TB}>
            <Undo2 className="w-4 h-4" />
          </button>
          <button type="button" id="btn-editor-redo" onMouseDown={(e) => e.preventDefault()} onClick={redo} disabled={!canRedo} title="Rétablir (Ctrl+Y)" className={TB}>
            <Redo2 className="w-4 h-4" />
          </button>
          <span className="mx-1 h-5 w-px bg-[#E6E0D4]" aria-hidden />
          <button
            type="button"
            id="btn-mode-html"
            onClick={() => setMode(mode === "html" ? "visual" : "html")}
            className={cn(TB, mode === "html" && TB_ON)}
            title={mode === "html" ? "Retour à l'éditeur visuel" : "Modifier le code HTML"}
            aria-pressed={mode === "html"}
          >
            <Code className="w-4 h-4" />
          </button>
          <button
            type="button"
            id="btn-mode-preview"
            onClick={() => setMode(mode === "preview" ? "visual" : "preview")}
            className={cn(TB, mode === "preview" && TB_ON)}
            title={mode === "preview" ? "Retour à l'éditeur visuel" : "Aperçu sur la vitrine"}
            aria-pressed={mode === "preview"}
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </div>


      {mode === "visual" && selectedImg && editorRef.current && rootRef.current && (() => {
        const r = selectedImg.getBoundingClientRect();
        const root = rootRef.current.getBoundingClientRect();
        const ed = editorRef.current.getBoundingClientRect();
        if (r.bottom < ed.top + 20 || r.top > ed.bottom - 20) return null;
        const hx = Math.min(r.right, ed.right) - root.left - 22;
        const hy = Math.min(r.bottom, ed.bottom) - root.top - 22;
        const cx = Math.max(r.left, ed.left) + Math.min(r.width, ed.width) / 2 - root.left - 10;
        const cy = Math.min(r.bottom, ed.bottom) - root.top - 10;
        return (
          <>
          <div
            data-testid="image-crop-handle"
            onPointerDown={startCrop}
            title="Glisser vers le haut ou le bas pour rogner"
            style={{ left: cx, top: cy, touchAction: "none" }}
            className="absolute z-20 h-5 w-5 cursor-ns-resize rounded-md border-2 border-white bg-[#C2410C] shadow-lg"
          />
          <div
            data-testid="image-resize-handle"
            onPointerDown={startResize}
            title="Glisser pour agrandir ou réduire"
            style={{ left: hx, top: hy, touchAction: "none" }}
            className="absolute z-20 h-5 w-5 cursor-nwse-resize rounded-md border-2 border-white bg-[#C2410C] shadow-lg"
          />
          </>
        );
      })()}

      {/* Zone de contenu selon le mode */}
      {mode === "visual" && (
        <div
          ref={editorRef}
          contentEditable
          onInput={() => handleInput()}
          onScroll={() => setImgTick((n) => n + 1)}
          onClick={handleEditorClick}
          onBlur={() => handleInput()}
          onKeyDown={handleKeyDown}
          onPaste={handleEditorPaste}
          onDrop={handleEditorDrop}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          className={cn(
            "p-4 min-h-[220px] max-h-[500px] overflow-y-auto focus:outline-none transition-all [&_blockquote]:border-l-4 [&_blockquote]:border-amber-500 [&_blockquote]:pl-4 [&_blockquote]:my-4 [&_blockquote]:italic",
            DESCRIPTION_TYPOGRAPHY,
            isDraggingOver && "bg-amber-50/50 ring-2 ring-dashed ring-amber-400"
          )}
          data-testid="rich-description-content-editable"
        />
      )}

      {mode === "html" && (
        <div className="p-3 bg-stone-900 text-emerald-400 font-mono text-xs">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-800 text-[11px] text-stone-400">
            <span>Mode Code HTML strict (seules les balises autorisées sont conservées)</span>
            <span className="text-emerald-500 font-semibold">Nettoyage automatique</span>
          </div>
          <textarea
            rows={10}
            value={value}
            onChange={(e) => {
              const report = sanitizeProductDescription(e.target.value, { productTitle });
              onChange(report.cleanedHtml);
            }}
            className="w-full bg-transparent text-emerald-300 focus:outline-none font-mono text-xs leading-relaxed"
            placeholder="<p>Écrivez votre code HTML ici...</p>"
            data-testid="rich-description-html-textarea"
          />
        </div>
      )}

      {mode === "preview" && (
        <div className="p-6 bg-white min-h-[220px] max-h-[500px] overflow-y-auto">
          <div className="pb-3 mb-4 border-b border-[#E6E0D4] flex items-center justify-between text-xs text-[#7A7A7A]">
            <span>Rendu exact tel qu'affiché sur la boutique client</span>
            <span className="font-bold text-emerald-700">Composant ProductDescription actif</span>
          </div>
          <ProductDescription html={value} productTitle={productTitle} isStorefront={true} />
        </div>
      )}

      {/* Modale unifiée d'import d'image (Prompt 17-G) */}
      <ImagePicker
        isOpen={isImagePickerOpen}
        onClose={() => setIsImagePickerOpen(false)}
        onSelectImage={handleSelectImage}
        storeSlug={storeSlug}
        context="description"
        defaultAlt={productTitle}
        showFormatOptions={true}
      />

      {/* Modale vidéo YouTube / Vimeo sécurisée (Prompt 17-G) */}
      <VideoEmbedModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
        onInsertVideo={handleSelectVideo}
      />
    </div>
  );
}
