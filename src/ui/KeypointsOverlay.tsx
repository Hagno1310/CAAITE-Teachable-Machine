import { INPUT_SIZE } from '../core/image';
import { MIN_KEYPOINT_SCORE } from '../core/pose';
import type { Keypoint } from '../core/project';
import { useI18n } from './i18n/I18nProvider';

/** What Pose found in a frame: a person, nobody (FR-SMP-010), or not looked yet / not a Pose project. */
export type Person = Keypoint[] | null | undefined;

// PoseNet part indices: 5/6 shoulders, 7/8 elbows, 9/10 wrists, 11/12 hips, 13/14 knees, 15/16 ankles (0-4 face).
const BONES: [number, number][] = [[5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]];

/** FR-PRV-005: the keypoints, joined, over a square sample/frame (keypoints in INPUT_SIZE pixels), in a class colour. */
export function KeypointsOverlay({ keypoints, color }: { keypoints: Keypoint[]; color: string }) {
  const ok = (k: Keypoint) => k.score >= MIN_KEYPOINT_SCORE;
  return (
    <svg viewBox={`0 0 ${INPUT_SIZE} ${INPUT_SIZE}`} aria-hidden="true" data-testid="keypoints"
      className="absolute inset-0 size-full pointer-events-none">
      {BONES.filter(([a, b]) => ok(keypoints[a]) && ok(keypoints[b])).map(([a, b]) => (
        <line key={`${a}-${b}`} x1={keypoints[a].x} y1={keypoints[a].y} x2={keypoints[b].x} y2={keypoints[b].y}
          stroke={color} strokeWidth={3} strokeLinecap="round" />
      ))}
      {keypoints.filter(ok).map((k, i) => <circle key={i} cx={k.x} cy={k.y} r={3.5} fill={color} stroke="var(--color-surface)" strokeWidth={1.5} />)}
    </svg>
  );
}

/** Pose overlay for capture and preview: the keypoints, or the Coral "nobody found" label (UI-SPEC §4.4). */
export function PersonOverlay({ person, color, small = false }: { person: Person; color: string; small?: boolean }) {
  const { t } = useI18n();
  if (person) return <KeypointsOverlay keypoints={person} color={color} />;
  if (person === null) {
    return (
      <p role="status" className={`absolute inset-x-2 bottom-2 px-2 py-1 rounded-sm bg-surface/90 text-center text-danger ${small ? 'text-[11px] leading-tight' : 'text-[13px]'}`}>
        {t.webcam.noPerson}
      </p>
    );
  }
  return null;
}
