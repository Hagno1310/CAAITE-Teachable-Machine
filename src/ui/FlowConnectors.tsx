import { useEffect, useState, type RefObject } from 'react';
import type { ClassDef } from '../core/project';
import { classColor } from './imageInput';

type Pt = { x: number; y: number };
type Geometry = { classes: { id: string; from: Pt }[]; train: { in: Pt; out: Pt }; preview: Pt };

/** Horizontal S-curve between two anchors. */
const curve = (a: Pt, b: Pt) => {
  const dx = Math.max(24, (b.x - a.x) * 0.5);
  return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
};

/**
 * Data-flow lines of the desktop workspace (UI-SPEC §4.1, #18): every class card → Training → Preview.
 * Anchors come from `data-flow` attributes inside `container`; redrawn on scroll (sticky columns move),
 * resize and any change of the class list.
 */
export function FlowConnectors({ container, classes, training, trained }: {
  container: RefObject<HTMLElement | null>;
  classes: ClassDef[];
  training: boolean;
  /** A model exists and still matches the data. */
  trained: boolean;
}) {
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [wide, setWide] = useState(() => matchMedia('(min-width: 1024px)').matches);

  useEffect(() => {
    const mq = matchMedia('(min-width: 1024px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const shape = classes.map((c) => c.id).join();
  useEffect(() => {
    const root = container.current;
    if (!wide || !root) { setGeo(null); return; }
    let raf = 0;
    const measure = () => {
      raf = 0;
      const o = root.getBoundingClientRect();
      const rel = (r: DOMRect, side: 'left' | 'right'): Pt => ({ x: (side === 'left' ? r.left : r.right) - o.left, y: r.top + Math.min(r.height / 2, 120) - o.top });
      const train = root.querySelector('[data-flow="train"]')?.getBoundingClientRect();
      const preview = root.querySelector('[data-flow="preview"]')?.getBoundingClientRect();
      if (!train || !preview) return setGeo(null);
      const tr = { in: rel(train, 'left'), out: rel(train, 'right') };
      setGeo({
        classes: [...root.querySelectorAll<HTMLElement>('[data-flow="class"]')].map((el) => {
          const r = el.getBoundingClientRect();
          const h = (el.querySelector('header') ?? el).getBoundingClientRect(); // the class name's line
          return { id: el.dataset.classId!, from: { x: r.right - o.left, y: h.top + h.height / 2 - o.top } };
        }),
        train: tr,
        // Straight hand-off when possible, but always ending on the Preview card itself.
        preview: { x: preview.left - o.left, y: Math.min(Math.max(tr.out.y, preview.top + 16 - o.top), preview.bottom - 16 - o.top) },
      });
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(measure); };
    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(root);
    root.querySelectorAll('[data-flow]').forEach((el) => ro.observe(el));
    window.addEventListener('scroll', schedule, { passive: true });
    root.querySelectorAll('[data-flow-scroll]').forEach((el) => el.addEventListener('scroll', schedule, { passive: true }));
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('scroll', schedule);
      root.querySelectorAll('[data-flow-scroll]').forEach((el) => el.removeEventListener('scroll', schedule));
    };
  }, [wide, container, shape]);

  if (!geo) return null;
  const enabled = new Map(classes.map((c) => [c.id, c]));
  const phase = new Map(classes.filter((c) => c.enabled).map((c, i) => [c.id, i])); // stagger among pulsing lines only
  return (
    // Sized by the container, never by its own content: a measured width would feed back into the page width.
    <svg aria-hidden="true" className="absolute inset-0 size-full pointer-events-none" data-testid="flow-lines">
      {geo.classes.map(({ id, from }) => {
        const c = enabled.get(id);
        if (!c) return null;
        return (
          <g key={id} className={training && c.enabled ? 'motion-safe:animate-[flow-pulse_1.2s_ease-in-out_infinite]' : undefined}
            style={training ? { animationDelay: `${(phase.get(id) ?? 0) * 120}ms` } : undefined} opacity={c.enabled ? 1 : 0.35}>
            <path d={curve(from, geo.train.in)} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={1.5} strokeDasharray={c.enabled ? undefined : '4 4'} />
            <circle cx={from.x} cy={from.y} r={3.5} fill={classColor(c.color)} />
          </g>
        );
      })}
      <circle cx={geo.train.in.x} cy={geo.train.in.y} r={3.5} fill="var(--color-fog)" />
      <path d={curve(geo.train.out, geo.preview)} fill="none" strokeWidth={1.5}
        stroke={trained ? 'var(--color-signal-blue)' : 'rgba(255,255,255,0.16)'} className="transition-[stroke] duration-[var(--dur-slow)]" />
      <circle cx={geo.train.out.x} cy={geo.train.out.y} r={3.5} fill={trained ? 'var(--color-signal-blue)' : 'var(--color-fog)'} />
      <circle cx={geo.preview.x} cy={geo.preview.y} r={3.5} fill={trained ? 'var(--color-signal-blue)' : 'var(--color-fog)'} />
    </svg>
  );
}
