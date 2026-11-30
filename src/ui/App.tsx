import { useEffect, useState } from 'react';
import { safeFileName } from '../core/fileName';
import { FILE_EXT, readProjectFile, type ProjectFile } from '../core/projectFile';
import { enabledProjectTypes, type ProjectType } from '../core/projectTypes';
import { deleteAutosave, latestAutosave, requestPersistentStorage, type AutosaveRecord } from '../platform/autosaveStore';
import { saveFile } from '../platform/files';
import { useI18n } from './i18n/I18nProvider';
import { RecoveryDialog } from './Modal';
import type { OpenedProject } from './projectIO';
import { SettingsDialog } from './SettingsDialog';
import { shouldShowSplash, Splash } from './Splash';
import { StartScreen } from './StartScreen';
import { useThemePreference } from './theme';
import { Workspace } from './Workspace';

type Screen = { kind: 'start' } | { kind: 'workspace'; type: ProjectType; opened?: OpenedProject; key: number };

export function App() {
  const { t } = useI18n();
  const [screen, setScreen] = useState<Screen>({ kind: 'start' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [splash] = useState(shouldShowSplash); // once per launch
  const [theme, setTheme] = useThemePreference(); // app-wide: also follows the OS while on "system" (#19)
  const [recovery, setRecovery] = useState<{ key: string; record: AutosaveRecord; file: ProjectFile | null } | null>(null);
  // A new key remounts the workspace, so opening a file always starts from a clean state.
  const openWorkspace = (type: ProjectType, opened?: OpenedProject) => setScreen({ kind: 'workspace', type, opened, key: Date.now() });

  // FR-REC-002: an autosave left behind means the app closed with unsaved work.
  useEffect(() => {
    requestPersistentStorage();
    latestAutosave().then((found) => {
      if (!found) return;
      const { key, record } = found;
      // Read it now (same reader and migrations as .tmc, FR-REC-003) so an unreadable one is offered as a raw file.
      let r: ReturnType<typeof readProjectFile> | null = null;
      try { r = readProjectFile(record.bytes); } catch { /* broken */ }
      const ok = r?.ok && enabledProjectTypes().includes(r.file.projectType);
      setRecovery({ key, record, file: ok && r?.ok ? r.file : null });
    }).finally(() => { document.documentElement.dataset.autosaveChecked = 'true'; }); // lets tests know the check ran
  }, []);

  function recover() {
    if (!recovery?.file) return;
    setRecovery(null);
    openWorkspace(recovery.file.projectType, { file: recovery.file, name: recovery.record.name || 'du-an', recoveredFrom: recovery.key });
  }

  async function exportRaw() {
    if (!recovery) return;
    const name = typeof recovery.record.name === 'string' ? recovery.record.name : '';
    const saved = await saveFile(recovery.record.bytes, safeFileName(name, FILE_EXT), FILE_EXT, t.project.fileType).catch(() => null);
    if (!saved) return; // cancelled or failed: keep the autosave and the dialog
    // Only a confirmed write (a real file handle) frees the autosave; a plain download may have gone nowhere
    // (Android WebView), so then the record stays and is offered again next time.
    if (saved.handle) await deleteAutosave(recovery.key);
    setRecovery(null);
  }

  return (
    <>
      {screen.kind === 'workspace'
        ? <Workspace key={screen.key} type={screen.type} opened={screen.opened}
            onExit={() => setScreen({ kind: 'start' })} onOpen={(o) => openWorkspace(o.file.projectType, o)} />
        : <StartScreen onCreate={(type) => openWorkspace(type)} onOpen={(o) => openWorkspace(o.file.projectType, o)} onOpenSettings={() => setSettingsOpen(true)} />}
      {splash && <Splash />}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} theme={theme} setTheme={setTheme} />
      {recovery && (
        <RecoveryDialog open name={recovery.record.name} savedAt={recovery.record.savedAt} classes={recovery.record.classes}
          samples={recovery.record.samples} broken={!recovery.file}
          onRecover={recover} onExportRaw={exportRaw}
          onDiscard={async () => { await deleteAutosave(recovery.key); setRecovery(null); }} />
      )}
    </>
  );
}
