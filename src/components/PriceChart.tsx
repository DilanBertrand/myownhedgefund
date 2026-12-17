/**
 * TradingView lightweight-charts wrapper: candles/line/area + overlays + extra panes (RSI, MACD).
 */
import { useEffect, useRef } from 'react';
import { createChart, CandlestickSeries, LineSeries, HistogramSeries, AreaSeries, ColorType, CrosshairMode, LineStyle,
  type IChartApi, type ISeriesApi, type UTCTimestamp, type SeriesType, type Time } from 'lightweight-charts';
import type { Candle } from '../lib/data/types';

export interface Overlay { id: string; values: number[]; color: string; width?: number; dashed?: boolean; title?: string }
export interface PaneDef { id: string; height: number; lines: Overlay[]; histogram?: { values: number[]; color?: (v: number) => string }; levels?: { value: number; color: string }[] }

export function PriceChart({ candles, type = 'candle', overlays = [], panes = [], showVolume = true, onReady, percentScale = false, priceDigits }: {
  candles: Candle[]; type?: 'candle' | 'line' | 'area'; overlays?: Overlay[]; panes?: PaneDef[]; showVolume?: boolean;
  onReady?: (api: { chart: IChartApi; main: ISeriesApi<SeriesType> }) => void; percentScale?: boolean; priceDigits?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const chart = createChart(el.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: '#0b0f14' }, textColor: '#7d8a99', fontSize: 10, panes: { separatorColor: '#1e2a36', separatorHoverColor: '#2a3a4a' } },
      grid: { vertLines: { color: '#131b24' }, horzLines: { color: '#131b24' } },
      rightPriceScale: { borderColor: '#1e2a36', mode: percentScale ? 2 : 0 },
      timeScale: { borderColor: '#1e2a36', timeVisible: candles.length > 1 && candles[1].time - candles[0].time < 86400, secondsVisible: false },
      crosshair: { mode: CrosshairMode.Normal },
      localization: priceDigits !== undefined ? { priceFormatter: (p: number) => p.toFixed(priceDigits) } : undefined,
    });
    chartRef.current = chart;
    const t = (c: Candle) => c.time as UTCTimestamp;
    let main: ISeriesApi<SeriesType>;
    if (type === 'candle') {
      main = chart.addSeries(CandlestickSeries, { upColor: '#4da3ff', downColor: '#94a3b8', borderVisible: false, wickUpColor: '#4da3ff', wickDownColor: '#94a3b8' });
      main.setData(candles.map((c) => ({ time: t(c), open: c.open, high: c.high, low: c.low, close: c.close })));
    } else if (type === 'area') {
      main = chart.addSeries(AreaSeries, { lineColor: '#4da3ff', topColor: 'rgba(77,163,255,0.25)', bottomColor: 'rgba(77,163,255,0.01)', lineWidth: 2 });
      main.setData(candles.map((c) => ({ time: t(c), value: c.close })));
    } else {
      main = chart.addSeries(LineSeries, { color: '#4da3ff', lineWidth: 2 });
      main.setData(candles.map((c) => ({ time: t(c), value: c.close })));
    }
    const lineData = (vals: number[]) => candles.map((c, i) => (Number.isFinite(vals[i]) ? { time: t(c), value: vals[i] } : { time: t(c) as Time }));
    for (const o of overlays) {
      const s = chart.addSeries(LineSeries, { color: o.color, lineWidth: (o.width ?? 1) as 1, lineStyle: o.dashed ? LineStyle.Dashed : LineStyle.Solid, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, title: o.title });
      s.setData(lineData(o.values));
    }
    if (showVolume && candles.some((c) => c.volume > 0)) {
      const v = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
      v.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      v.setData(candles.map((c) => ({ time: t(c), value: c.volume, color: c.close >= c.open ? 'rgba(77,163,255,0.35)' : 'rgba(148,163,184,0.35)' })));
    }
    panes.forEach((p, pi) => {
      const idx = pi + 1;
      if (p.histogram) {
        const h = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, idx);
        h.setData(candles.map((c, i) => (Number.isFinite(p.histogram!.values[i]) ? { time: t(c), value: p.histogram!.values[i], color: p.histogram!.color?.(p.histogram!.values[i]) } : { time: t(c) as Time })));
      }
      p.lines.forEach((o) => {
        const s = chart.addSeries(LineSeries, { color: o.color, lineWidth: (o.width ?? 1) as 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, title: o.title }, idx);
        s.setData(lineData(o.values));
        if (o === p.lines[0]) p.levels?.forEach((lv) => s.createPriceLine({ price: lv.value, color: lv.color, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: '' }));
      });
      const pane = chart.panes()[idx];
      pane?.setHeight(p.height);
    });
    chart.timeScale().fitContent();
    onReady?.({ chart, main });
    return () => { chart.remove(); chartRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, type, overlays, panes, showVolume, percentScale]);

  return <div ref={el} className="w-full h-full" />;
}
