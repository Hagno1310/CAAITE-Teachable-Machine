import { useState } from 'react';
import type { ProjectType } from '../core/projectTypes';
import type { OpenedProject } from './projectIO';
import { SettingsDialog } from './SettingsDialog';
import { StartScreen } from './StartScreen';
import { Workspace } from './Workspace';

type Screen = { kind: 'start' } | { kind: 'workspace'; type: ProjectType; opened?: OpenedProject; key: number };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'start' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  // A new key remounts the workspace, so opening a file always starts from a clean state.
  const openWorkspace = (type: ProjectType, opened?: OpenedProject) => setScreen({ kind: 'workspace', type, opened, key: Date.now() });
  return (
    <>
      {screen.kind === 'workspace'
        ? <Workspace key={screen.key} type={screen.type} opened={screen.opened}
            onExit={() => setScreen({ kind: 'start' })} onOpen={(o) => openWorkspace(o.file.projectType, o)} />
        : <StartScreen onCreate={(type) => openWorkspace(type)} onOpen={(o) => openWorkspace(o.file.projectType, o)} onOpenSettings={() => setSettingsOpen(true)} />}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
