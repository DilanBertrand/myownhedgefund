/** CSV and PNG export helpers. Everything happens locally in the browser. */
import { toPng } from 'html-to-image';

function download(name: string, href: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const esc = (v: unknown) => {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'number' ? String(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  if (!rows.length) return '';
  const cols = columns ?? Object.keys(rows[0]);
  return [cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

export function downloadCsv(name: string, rows: Record<string, unknown>[], columns?: string[]) {
  const blob = new Blob([toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  download(name.endsWith('.csv') ? name : `${name}.csv`, url);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadPng(name: string, el: HTMLElement | null) {
  if (!el) return;
  const url = await toPng(el, { backgroundColor: '#0b0f14', pixelRatio: 2, cacheBust: true, filter: (n) => !(n instanceof HTMLElement && n.dataset.noExport === 'true') });
  download(name.endsWith('.png') ? name : `${name}.png`, url);
}

export function stamp() {
  return new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
}

export function downloadText(name: string, text: string, type = 'text/markdown;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  download(name, url);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
