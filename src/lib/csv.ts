/** Une cellule CSV sûre : guillemets doublés, et neutralisation des formules (=, +, -, @) lues par Excel et Google Sheets. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Les numéros de téléphone (+228 90 12 34 56) et les montants négatifs restent lisibles tels quels.
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s().-]+$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Construit un CSV (UTF-8 avec BOM pour que Excel garde les accents) et le télécharge. */
export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const body = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
