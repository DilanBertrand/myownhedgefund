/** Sortable, dense data table with CSV export. Registers itself for the panel's CSV button. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { downloadCsv, stamp } from '../lib/export';
import { Info } from './learn';
import { usePanelMaybe } from './PanelContext';

export interface Column<R> {
  key: string;
  label: ReactNode;
  /** glossary id for a "?" */
  info?: string;
  /** value used for sorting and CSV */
  value: (r: R) => number | string | undefined | null;
  render?: (r: R) => ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: number | string;
  /** cell background (e.g. heatmap) */
  bg?: (r: R) => string | undefined;
  className?: string;
  sticky?: boolean;
}

export function DataTable<R>({ rows, columns, rowKey, onRowClick, csvName, initialSort, initialDir = 'desc', maxHeight, dense = true, rowClass, toolbar, empty }: {
  rows: R[]; columns: Column<R>[]; rowKey: (r: R, i: number) => string; onRowClick?: (r: R) => void; csvName?: string;
  initialSort?: string; initialDir?: 'asc' | 'desc'; maxHeight?: number | string; dense?: boolean; rowClass?: (r: R) => string | undefined; toolbar?: ReactNode; empty?: ReactNode;
}) {
  const [sort, setSort] = useState<string | undefined>(initialSort);
  const [dir, setDir] = useState<'asc' | 'desc'>(initialDir);
  const panel = usePanelMaybe();

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort);
    if (!col) return rows;
    return [...rows].sort((a, b) => {
      const va = col.value(a), vb = col.value(b);
      const na = va === undefined || va === null || (typeof va === 'number' && !Number.isFinite(va));
      const nb = vb === undefined || vb === null || (typeof vb === 'number' && !Number.isFinite(vb));
      if (na && nb) return 0;
      if (na) return 1;
      if (nb) return -1;
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return dir === 'asc' ? c : -c;
    });
  }, [rows, columns, sort, dir]);

  const csvRows = () => sorted.map((r) => Object.fromEntries(columns.map((c) => [typeof c.label === 'string' ? c.label : c.key, c.value(r)])));
  const name = csvName ?? 'table';
  useEffect(() => {
    if (!panel) return;
    panel.registerCsv(name, { name, rows: csvRows });
    return () => panel.registerCsv(name, null);
  });

  const clickSort = (k: string) => {
    if (sort === k) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setSort(k); setDir('desc'); }
  };

  return (
    <div className="flex flex-col min-h-0">
      {(toolbar || csvName) && (
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-1.5 flex-wrap">{toolbar}</div>
          {csvName && <button data-no-export="true" className="text-[10px] text-muted hover:text-accent shrink-0" onClick={() => downloadCsv(`${name}-${stamp()}`, csvRows())} title="Export this table as CSV">⭳ CSV</button>}
        </div>
      )}
      <div className="overflow-auto min-h-0" style={{ maxHeight }}>
        <table className="w-full border-collapse text-[11px]">
          <thead className="sticky top-0 z-10 bg-panel">
            <tr>
              {columns.map((c) => (
                <th key={c.key} style={{ width: c.width }} onClick={() => clickSort(c.key)} aria-sort={sort === c.key ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={clsx('px-1.5 py-1 font-normal text-[10px] uppercase tracking-wide text-muted border-b border-line cursor-pointer select-none whitespace-nowrap hover:text-zinc-200',
                    c.align === 'left' || (!c.align && c.key === columns[0].key) ? 'text-left' : c.align === 'center' ? 'text-center' : 'text-right',
                    c.sticky && 'sticky left-0 bg-panel z-20')}>
                  <span className="inline-flex items-center gap-1">{c.label}{c.info && <Info id={c.info} />}{sort === c.key && <span className="text-accent">{dir === 'asc' ? '▲' : '▼'}</span>}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => (
              <tr key={rowKey(r, i)} onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={clsx('border-b border-line/40 hover:bg-panel2/80', onRowClick && 'cursor-pointer', rowClass?.(r))}>
                {columns.map((c) => (
                  <td key={c.key} style={{ background: c.bg?.(r) }}
                    className={clsx(dense ? 'px-1.5 py-[3px]' : 'px-2 py-1.5', 'whitespace-nowrap',
                      c.align === 'left' || (!c.align && c.key === columns[0].key) ? 'text-left' : c.align === 'center' ? 'text-center' : 'text-right num',
                      c.sticky && 'sticky left-0 bg-panel', c.className)}>
                    {c.render ? c.render(r) : (c.value(r) ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!sorted.length && (empty ?? <div className="text-muted text-center p-3">No rows.</div>)}
      </div>
    </div>
  );
}
