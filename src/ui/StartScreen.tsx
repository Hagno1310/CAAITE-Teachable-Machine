import { useState, type ComponentType, type SVGProps } from 'react';
import { enabledProjectTypes, type ProjectType } from '../core/projectTypes';
import { useI18n } from './i18n/I18nProvider';
import { pickProject, type OpenedProject } from './projectIO';
import { ArrowIcon, AudioIcon, ImageIcon, PoseIcon, SettingsIcon } from './icons';

const ICONS: Record<ProjectType, ComponentType<SVGProps<SVGSVGElement>>> = { image: ImageIcon, pose: PoseIcon, audio: AudioIcon };

export function StartScreen({ onCreate, onOpen, onOpenSettings }: { onCreate: (t: ProjectType) => void; onOpen: (o: OpenedProject) => void; onOpenSettings: () => void }) {
  const { t } = useI18n();
  const [openError, setOpenError] = useState<string | null>(null);
  async function open() {
    setOpenError(null);
    const r = await pickProject(t.project, enabledProjectTypes());
    if (!r) return;
    if ('error' in r) setOpenError(r.error); else onOpen(r.opened);
  }
  return (
    <div className="min-h-full flex flex-col">
      <TopBar title={<span className="flex items-center gap-2"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="CAAITE" width={38} height={28} className="block h-7 w-auto" /><span className="text-fg">Teachable Machine</span></span>} action={<IconButton label={t.settings.open} onClick={onOpenSettings}><SettingsIcon /></IconButton>} />
      <main className="w-full max-w-[1080px] mx-auto px-4 sm:px-8 pt-12 sm:pt-24 pb-16 flex-1">
        <h1 className="text-[32px] leading-[1.1] tracking-[-0.64px] sm:text-display font-normal max-w-[16ch] text-balance motion-safe:animate-rise">{t.start.title}</h1>
        <p className="mt-4 text-base sm:text-subheading text-muted max-w-[52ch] text-pretty motion-safe:animate-rise">{t.start.subtitle}</p>
        <h2 className="mt-12 sm:mt-16 mb-4 text-sm text-muted font-normal">{t.start.chooseType}</h2>
        <ul className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {enabledProjectTypes().map((type, i) => {
            const Icon = ICONS[type];
            const copy = t.start[type];
            return (
              <li key={type} className="motion-safe:animate-rise" style={{ animationDelay: `${120 + i * 40}ms` }}>
                <button
                  type="button"
                  onClick={() => onCreate(type)}
                  className="group relative w-full h-full text-left bg-surface rounded-md hairline shadow-card p-5 sm:p-6 min-h-[44px] press
                    transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)] motion-safe:[@media(hover:hover)]:hover:-translate-y-0.5
                    after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:shadow-ring after:opacity-0
                    after:transition-opacity after:duration-[var(--dur-fast)] hover:after:opacity-100 focus-visible:after:opacity-100"
                >
                  <span className="grid place-items-center size-10 rounded-sm bg-raised text-accent"><Icon /></span>
                  <span className="mt-6 block text-subheading">{copy.title}</span>
                  <span className="mt-2 block text-muted leading-[1.45]">{copy.description}</span>
                  <ArrowIcon className="absolute top-5 right-5 sm:top-6 sm:right-6 size-5 text-muted transition-transform duration-[var(--dur-fast)] motion-safe:group-hover:translate-x-0.5 group-hover:text-fg" />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 motion-safe:animate-rise" style={{ animationDelay: '240ms' }}>
          <button type="button" onClick={open} className="min-h-11 px-5 rounded-pill bg-tint/5 hover:bg-tint/10 text-fg press">{t.project.openFromStart}</button>
          {openError && <p role="alert" className="mt-3 text-danger">{openError}</p>}
        </div>
      </main>
    </div>
  );
}

export function TopBar({ title, leading, action }: { title: React.ReactNode; leading?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 h-[calc(48px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] flex items-center gap-2 px-2 sm:px-4 bg-canvas lg:bg-canvas/80 lg:backdrop-blur-md border-b-[length:var(--hairline)] border-[var(--line)]">
      {leading}
      <span className="min-w-0 px-2 text-soft truncate">{title}</span>
      <span className="ml-auto">{action}</span>
    </header>
  );
}

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="grid place-items-center size-11 rounded-pill text-muted hover:text-fg hover:bg-tint/5 press">
      {children}
    </button>
  );
}
