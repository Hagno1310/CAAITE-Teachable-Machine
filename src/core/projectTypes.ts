// Project types (GLOSSARY: "Project type"). Availability per build follows SRS priorities:
// Image = Must; Pose (#13) and Audio (#14) are switched on when their tickets land.
export const PROJECT_TYPES = ['image', 'pose', 'audio'] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

const ENABLED: Record<ProjectType, boolean> = { image: true, pose: false, audio: false };

export const enabledProjectTypes = (): ProjectType[] => PROJECT_TYPES.filter((t) => ENABLED[t]);
