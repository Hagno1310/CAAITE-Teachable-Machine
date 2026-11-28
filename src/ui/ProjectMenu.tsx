import { useEffect, useRef, useState } from 'react';
import { useI18n } from './i18n/I18nProvider';
import { MoreIcon } from './icons';

export type ProjectActions = { onNew: () => void; onOpen: () => void; onSave: () => void; onSaveAs: () => void; onExport: (() => void) | null };

const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
const key = (k: string, shift = false) => `${isMac ? '⌘' : 'Ctrl+'}${shift ? (isMac ? '⇧' : 'Shift+') : ''}${k}`;

/** Project menu (UI-SPEC §4.2) plus its keyboard shortcuts: Ctrl+S, Ctrl+Shift+S, Ctrl+O, Ctrl+N. */
export function ProjectMenu({ actions, disabled }: { actions: ProjectActions; disabled: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      const run = k === 's' ? (e.shiftKey ? latest.current.onSaveAs : latest.current.onSave) : k === 'o' ? latest.current.onOpen : k === 'n' ? latest.current.onNew : null;
      if (!run) return;
      e.preventDefault(); // the browser's own Save page / Open file / New window
      if (!disabled && !document.querySelector('dialog[open]')) run(); // a modal owns the keyboard
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const item = (label: string, run: (() => void) | null, shortcut?: string) => (
    <li role="none">
      <button type="button" role="menuitem" disabled={!run || disabled} onClick={() => { setOpen(false); run?.(); }}
        className="w-full min-h-11 px-4 flex items-center justify-between gap-6 text-left text-snow hover:bg-white/5 disabled:opacity-40">
        {label}
        {shortcut && <kbd className="font-sans text-[12px] text-fog">{shortcut}</kbd>}
      </button>
    </li>
  );

  return (
    <div ref={root} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 min-h-11 px-3 rounded-pill text-fog hover:text-snow hover:bg-white/5 press">
        {t.project.menu} <MoreIcon className="size-4" />
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 top-full mt-1 z-30 min-w-[240px] py-1 bg-graphite rounded-md hairline shadow-panel motion-safe:animate-rise">
          {item(t.project.new, actions.onNew, key('N'))}
          {item(t.project.open, actions.onOpen, key('O'))}
          {item(t.project.save, actions.onSave, key('S'))}
          {item(t.project.saveAs, actions.onSaveAs, key('S', true))}
          {item(t.project.export, actions.onExport)}
        </ul>
      )}
    </div>
  );
}
