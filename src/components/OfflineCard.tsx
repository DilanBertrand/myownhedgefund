/** "Use it on a plane": offline status, one-tap save, and install instructions. */
import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { useOffline, saveEverything, promptInstall, storageUsed } from '../lib/offline/offline';
import { useSettings } from '../store/settings';
import { Btn, Toggle } from './ui';
import { Popover } from './Popover';

const when = (ms?: number) => (ms ? new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const dateOnly = (iso?: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '');

function Check({ ok, busy, title, children }: { ok: boolean; busy?: boolean; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className={clsx('mt-0.5 w-4 h-4 shrink-0 rounded-full border flex items-center justify-center text-[10px]', ok ? 'bg-blue-500/20 border-blue-400 text-blue-200' : 'border-zinc-600 text-zinc-500')}>
        {busy ? <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" /> : ok ? '✓' : ''}
      </span>
      <div className="min-w-0"><div className={clsx('text-[12px]', ok ? 'text-white' : 'text-zinc-300')}>{title}</div>{children && <div className="text-[11px] text-zinc-500">{children}</div>}</div>
    </li>
  );
}

function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }

export function OfflineCard({ compact }: { compact?: boolean }) {
  const o = useOffline();
  const autoOffline = useSettings((s) => s.autoOffline);
  const anyKey = useSettings((s) => Object.values(s.keys).some(Boolean));
  const [used, setUsed] = useState<number>();
  useEffect(() => { void storageUsed().then(setUsed); }, [o.status.snapSavedAt, o.status.personalSavedAt, o.saving]);
  const s = o.status, busy = !!o.saving && !o.saving.background;
  const snapOk = !!s.snapSavedAt;
  const ready = o.appReady && snapOk;
  const pct = o.saving ? Math.round((o.saving.done / Math.max(1, o.saving.total)) * 100) : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-[18px] shrink-0" aria-hidden="true">✈</div>
        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] text-white font-semibold">{ready ? 'Ready to use offline' : 'Use it on a plane (no wifi)'}</h2>
          <p className="text-[12px] text-zinc-400">
            {ready ? <>Everything below is stored on this device. With no internet, the app shows the saved copy and labels it <b className="text-zinc-200">SAVED</b> or <b className="text-zinc-200">END OF DAY</b> with its date.</>
              : <>Tap <b className="text-zinc-200">Save for offline</b> while you still have internet. It stores the app and real end-of-day market data on this device (about 4 MB to download).</>}
          </p>
        </div>
        {!o.online && <span className="text-[10px] px-2 py-0.5 rounded border border-zinc-600 text-zinc-300 shrink-0">OFFLINE NOW</span>}
      </div>

      <ul className="space-y-2">
        <Check ok={o.appReady} title="The app itself" busy={o.saving?.step === 'App files'}>{o.appReady ? 'All screens and tools open without internet.' : o.swSupported ? 'Not stored yet.' : 'This browser cannot store web apps offline. Try Chrome, Edge or Safari.'}</Check>
        <Check ok={snapOk} busy={o.saving?.step.startsWith('Market')} title={snapOk ? `Market data — closing prices of ${dateOnly(s.snapAsOf)}` : 'Market data'}>
          {snapOk ? `${s.snapCounts?.stocks ?? ''} big US stocks & ETFs, ${s.snapCounts?.coins ?? ''} coins, company financials, Treasury rates, currencies, the economy and headlines. Saved ${when(s.snapSavedAt)}.`
            : 'Real prices and financials of ~130 big US stocks & ETFs, 25 coins, rates, currencies, economy, headlines.'}
        </Check>
        <Check ok={!!s.personalSavedAt} busy={!!o.saving && !o.saving.step.startsWith('Market') && o.saving.step !== 'App files'} title="Your holdings & watchlist">
          {s.personalSavedAt ? `${s.personalCount} symbols refreshed ${when(s.personalSavedAt)}${anyKey ? ' with your keys' : ''}. Anything you open while online is also kept.`
            : anyKey ? 'Fetches the latest data for your own stocks through your keys.' : 'Anything you open while online is kept automatically.'}
        </Check>
      </ul>

      {o.saving && (
        <div aria-live="polite">
          <div className="flex justify-between text-[11px] text-zinc-400"><span>{o.saving.step}{o.saving.background ? ' (in the background)' : ''}…</span><span className="num">{o.saving.done}/{o.saving.total}</span></div>
          <div className="h-1.5 mt-1 rounded-sm bg-white/5 overflow-hidden"><div className="h-full bg-blue-500 transition-[width]" style={{ width: `${pct}%` }} /></div>
        </div>
      )}
      {o.error && <p className="text-[11px] text-slate-300">⚠ {o.error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <Btn variant="primary" disabled={busy || !o.online} onClick={() => void saveEverything()}>{busy ? 'Saving…' : ready ? 'Refresh offline copy' : 'Save for offline'}</Btn>
        {o.installEvt && !o.standalone && <Btn onClick={() => void promptInstall()}>Install as an app</Btn>}
        {o.needRefresh && <Btn onClick={o.applyUpdate}>New version — reload</Btn>}
        {used != null && <span className="text-[10px] text-zinc-500 num">Using {(used / 1e6).toFixed(1)} MB on this device</span>}
      </div>

      {!compact && !o.standalone && (
        <details className="text-[11px] text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">Before you fly: put it on your home screen</summary>
          <ol className="list-decimal pl-5 mt-1.5 space-y-1">
            {isIOS() ? <>
              <li>Open this page in <b>Safari</b>, tap the <b>Share</b> button, then <b>Add to Home Screen</b>.</li>
              <li>Open it once <i>from the new icon</i> while you still have internet, and tap <b>Save for offline</b> there (iPhone keeps the home-screen app's storage separate from Safari's).</li>
            </> : <>
              <li>In Chrome or Edge, click <b>Install</b> (the icon at the right of the address bar), or use the <b>Install as an app</b> button above when it appears.</li>
              <li>Tap <b>Save for offline</b> while you have internet.</li>
            </>}
            <li>On the plane, open it from the icon (or the same browser page). No wifi needed.</li>
            <li>Saved prices are the last market close before you saved; live prices return when you reconnect.</li>
          </ol>
        </details>
      )}
      {!compact && (
        <div className="flex items-center gap-2 text-[11px] text-zinc-500" title="Downloads the new day's market data in the background when you open the app online (skipped when your device is in data-saver mode).">
          <Toggle checked={autoOffline} onChange={(v) => useSettings.getState().set({ autoOffline: v })} label="Keep market data up to date automatically" />
        </div>
      )}
    </div>
  );
}

/** Thin strip under the top bar while there is no internet. */
export function OfflineBanner() {
  const online = useOffline((s) => s.online);
  const st = useOffline((s) => s.status);
  if (online) return null;
  return (
    <div role="status" className="px-3 py-1 text-[11px] bg-zinc-800/70 border-b border-zinc-700 text-zinc-200 flex items-center gap-2">
      <span aria-hidden="true">✈</span>
      <span><b>You're offline.</b> Showing data saved on this device{st.snapAsOf ? ` — market prices from the close of ${dateOnly(st.snapAsOf)}` : ''}. Calculators, the glossary and lessons work as normal.</span>
    </div>
  );
}

/** Small top-bar indicator: offline status, update available, and a shortcut to the card. */
export function OfflineButton() {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const online = useOffline((s) => s.online);
  const ready = useOffline((s) => s.appReady && !!s.status.snapSavedAt);
  const needRefresh = useOffline((s) => s.needRefresh);
  const saving = useOffline((s) => s.saving);
  return (
    <>
      <button ref={ref} onClick={() => setOpen(!open)} title={online ? (ready ? 'Ready to use offline' : 'Offline mode: save the app and market data to this device') : 'No internet: showing saved data'}
        className={clsx('inline-flex items-center gap-1 h-[22px] px-2 rounded border text-[11px]', !online ? 'border-zinc-500 text-white bg-zinc-700/40' : needRefresh ? 'border-blue-500/60 text-blue-200' : 'border-line text-zinc-400 hover:text-white hover:border-zinc-500')}>
        <span aria-hidden="true">✈</span>
        <span className="max-sm:hidden">{!online ? 'Offline' : needRefresh ? 'Update' : saving ? 'Saving…' : ready ? 'Offline ✓' : 'Save offline'}</span>
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={380}>
        <div className="p-3"><OfflineCard compact /></div>
      </Popover>
    </>
  );
}
