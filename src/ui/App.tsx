import { useState } from 'react';
import type { ProjectType } from '../core/projectTypes';
import { SettingsDialog } from './SettingsDialog';
import { StartScreen } from './StartScreen';
import { Workspace } from './Workspace';

export function App() {
  const [project, setProject] = useState<ProjectType | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <>
      {project
        ? <Workspace type={project} onBack={() => setProject(null)} />
        : <StartScreen onCreate={setProject} onOpenSettings={() => setSettingsOpen(true)} />}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
