import { useEffect, useRef, useState } from 'react';
import type { EpochLogs, TrainingReport } from '../core/classifier';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { CloseIcon } from './icons';
import { classColor } from './imageInput';
import { IconButton } from './StartScreen';

// D1 "Under the hood" (UI-SPEC §5, FR-TRN-012). Series colours validated with the dataviz palette validator on the
// #131416 surface (dark): Signal Blue / Ember pass lightness, chroma, CVD and contrast. Train = solid, test = dashed,
// so identity never rests on colour alone.
const TRAIN = 'var(--color-signal-blue)';
const TEST = 'var(--color-ember)';

type ClassInfo = { id: string; name: string; color: number };

export function ModelInsights({ open, report, classes, onClose }: { open: boolean; report: TrainingReport | null; classes: ClassInfo[]; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="insights-title"
      className="m-0 mt-auto sm:mt-0 sm:ml-auto w-full sm:w-[min(560px,100vw)] max-w-none h-[90dvh] sm:h-dvh max-h-none bg-graphite text-snow
        rounded-t-lg sm:rounded-none hairline shadow-panel p-0 open:motion-safe:animate-rise">
      <div className="sticky top-0 z-10 flex items-center justify-between pl-6 pr-2 h-14 bg-graphite border-b-[length:var(--hairline)] border-[var(--line)]">
        <h2 id="insights-title" className="text-base font-[450]">{t.insights.title}</h2>
        <IconButton label={t.insights.close} onClick={onClose}><CloseIcon /></IconButton>
      </div>
      {report && (
        <div className="p-4 sm:p-6 space-y-8">
          <p className="text-[13px] text-fog leading-[1.5] max-w-[60ch]">{t.insights.intro}</p>
          <LineChart title={t.insights.accuracy} history={report.history} pick={(h) => [h.acc, h.valAcc]} percent />
          <LineChart title={t.insights.loss} history={report.history} pick={(h) => [h.loss, h.valLoss]} />
          <PerClass report={report} classes={classes} />
          <Confusion report={report} classes={classes} />
        </div>
      )}
    </dialog>
  );
}

const H = 180, PAD = { l: 44, r: 12, t: 8, b: 24 };

/** Draws at the container's real width, so 12px axis text is never scaled down (NFR-A11Y-001). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(480);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function LineChart({ title, history, pick, percent = false }: { title: string; history: EpochLogs[]; pick: (h: EpochLogs) => [number, number | undefined]; percent?: boolean }) {
  const { t } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth<HTMLDivElement>();
  const rows = history.map((h, i) => { const [a, b] = pick(h); return { epoch: i + 1, train: a, test: b }; });
  const hasTest = rows.some((r) => typeof r.test === 'number');
  // A diverging run (high learning rate) can report NaN/Infinity: those points are left out, never plotted.
  const finite = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
  const max = percent ? 1 : Math.max(1e-6, ...rows.flatMap((r) => [r.train, r.test]).filter(finite));
  const n = rows.length;
  const x = (e: number) => PAD.l + ((e - 1) / Math.max(1, n - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const path = (key: 'train' | 'test') => rows.filter((r) => finite(r[key])).map((r, i) => `${i ? 'L' : 'M'}${x(r.epoch).toFixed(1)},${y(r[key]!).toFixed(1)}`).join('');
  const fmtV = (v: number | undefined) => (!finite(v) ? '—' : percent ? `${Math.round(v * 100)}%` : v.toFixed(3));
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const last = rows.at(-1);
  const h = hover !== null ? rows[hover] : null;

  return (
    <section aria-label={title}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-2">
        <h3 className="text-[14px] font-[450]">{title}</h3>
        <Legend label={t.insights.train} color={TRAIN} />
        {hasTest && <Legend label={t.insights.test} color={TEST} dashed />}
      </div>
      <div ref={box} className="relative">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img"
          aria-label={fmt(t.insights.chartSummary, { title, epochs: n, train: fmtV(last?.train), test: fmtV(last?.test) })}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * W;
            setHover(Math.min(n - 1, Math.max(0, Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1)))));
          }}
          onPointerLeave={() => setHover(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.06)" />
              <text x={PAD.l - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-fog text-[12px] tabular-nums">{fmtV(v)}</text>
            </g>
          ))}
          {[1, Math.ceil(n / 2), n].filter((e, i, a) => a.indexOf(e) === i).map((e) => (
            <text key={e} x={x(e)} y={H - 6} textAnchor="middle" className="fill-fog text-[12px] tabular-nums">{e}</text>
          ))}
          <path d={path('train')} fill="none" stroke={TRAIN} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hasTest && <path d={path('test')} fill="none" stroke={TEST} strokeWidth={2} strokeDasharray="6 4" strokeLinejoin="round" strokeLinecap="round" />}
          {h && (
            <g aria-hidden="true">
              <line x1={x(h.epoch)} x2={x(h.epoch)} y1={PAD.t} y2={H - PAD.b} stroke="rgba(255,255,255,0.25)" />
              {finite(h.train) && <circle cx={x(h.epoch)} cy={y(h.train)} r={4} fill={TRAIN} stroke="var(--color-graphite)" strokeWidth={2} />}
              {finite(h.test) && <circle cx={x(h.epoch)} cy={y(h.test)} r={4} fill={TEST} stroke="var(--color-graphite)" strokeWidth={2} />}
            </g>
          )}
          <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="transparent" />
        </svg>
        {h && (
          <div role="presentation" className="pointer-events-none absolute top-1 px-2.5 py-1.5 rounded-xs bg-void hairline text-[12px] text-chalk tabular-nums whitespace-nowrap"
            style={{ left: `${(x(h.epoch) / W) * 100}%`, transform: `translateX(${x(h.epoch) > W / 2 ? 'calc(-100% - 8px)' : '8px'})` }}>
            {fmt(t.train.epoch, { n: h.epoch, total: n })} · {t.insights.train} {fmtV(h.train)}{hasTest ? ` · ${t.insights.test} ${fmtV(h.test)}` : ''}
          </div>
        )}
      </div>
      <details className="mt-2 text-[13px] text-fog">
        <summary className="cursor-pointer min-h-11 flex items-center">{t.insights.asTable}</summary>
        <div className="max-h-56 overflow-auto">
          <table className="w-full tabular-nums">
            <thead><tr className="text-left"><th className="py-1 font-normal">{t.insights.epoch}</th><th className="font-normal">{t.insights.train}</th><th className="font-normal">{t.insights.test}</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.epoch} className="text-chalk"><td className="py-0.5">{r.epoch}</td><td>{fmtV(r.train)}</td><td>{fmtV(r.test)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Legend({ label, color, dashed = false }: { label: string; color: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-chalk">
      <svg width="18" height="8" aria-hidden="true"><line x1="1" x2="17" y1="4" y2="4" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '4 3' : undefined} strokeLinecap="round" /></svg>
      {label}
    </span>
  );
}

function PerClass({ report, classes }: { report: TrainingReport; classes: ClassInfo[] }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="perclass-title">
      <h3 id="perclass-title" className="text-[14px] font-[450] mb-2">{t.insights.perClass}</h3>
      <table className="w-full text-[13px] tabular-nums">
        <thead><tr className="text-left text-fog"><th className="py-1 font-normal">{t.insights.class}</th><th className="font-normal text-right">{t.insights.accuracyCol}</th><th className="font-normal text-right">{t.insights.testSamples}</th></tr></thead>
        <tbody>
          {classes.map((c, i) => {
            const acc = report.perClass[i];
            const n = report.confusion[i]?.reduce((a, b) => a + b, 0) ?? 0;
            return (
              <tr key={c.id} className="border-t-[length:var(--hairline)] border-[var(--line)]" data-testid="perclass-row">
                <td className="py-2"><span className="inline-flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: classColor(c.color) }} aria-hidden="true" />{c.name}</span></td>
                <td className="text-right text-snow">{acc === null || acc === undefined ? <abbr title={t.insights.naHint}>N/A</abbr> : `${Math.round(acc * 100)}%`}</td>
                <td className="text-right text-fog">{n}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Confusion({ report, classes }: { report: TrainingReport; classes: ClassInfo[] }) {
  const { t } = useI18n();
  const m = report.confusion;
  return (
    <section aria-labelledby="confusion-title">
      <h3 id="confusion-title" className="text-[14px] font-[450] mb-1">{t.insights.confusion}</h3>
      <p className="text-[12px] text-fog mb-3">{t.insights.confusionHint}</p>
      <div className="overflow-x-auto">
        <table className="border-separate [border-spacing:2px] text-[12px] tabular-nums" data-testid="confusion">
          <thead>
            <tr>
              <th className="text-left font-normal text-fog pr-2 align-bottom">{t.insights.actualPredicted}</th>
              {classes.map((c) => <th key={c.id} scope="col" className="font-normal text-chalk px-1 max-w-24 truncate">{c.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {classes.map((rc, i) => {
              const total = m[i]?.reduce((a, b) => a + b, 0) ?? 0;
              return (
                <tr key={rc.id}>
                  <th scope="row" className="text-left font-normal text-chalk pr-2 max-w-28 truncate">{rc.name}</th>
                  {classes.map((pc, j) => {
                    const v = m[i]?.[j] ?? 0;
                    const share = total ? v / total : 0; // single-hue ramp by share of the actual class
                    return (
                      <td key={pc.id} title={fmt(t.insights.cellTitle, { actual: rc.name, predicted: pc.name, n: v })}
                        className={`min-w-11 h-11 text-center rounded-xs ${share > 0.5 ? 'text-snow' : 'text-chalk'}`}
                        style={{ background: share ? `rgba(59,130,246,${(0.15 + share * 0.75).toFixed(2)})` : 'var(--color-charcoal)' }}>
                        {v}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
