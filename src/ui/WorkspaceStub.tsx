import type { ProjectType } from '../core/projectTypes';
import { useI18n } from './i18n/I18nProvider';
import { BackIcon } from './icons';
import { IconButton, TopBar } from './StartScreen';

// Placeholder until #3 builds the real workspace (S1).
export function WorkspaceStub({ type, onBack }: { type: ProjectType; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <div className="min-h-full flex flex-col">
      <TopBar title={t.start[type].title} leading={<IconButton label={t.workspace.back} onClick={onBack}><BackIcon /></IconButton>} />
      <main className="flex-1 grid place-items-center p-8 text-center text-fog motion-safe:animate-rise">{t.workspace.comingSoon}</main>
    </div>
  );
}
