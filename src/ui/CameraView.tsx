import { cameraNames } from './camera';
import { useI18n } from './i18n/I18nProvider';
import { FlipIcon } from './icons';
import type { useCamera } from './useCamera';

/** Square camera view with permission/device states (FR-DEV-001/002) and camera controls (FR-SMP-003). */
export function CameraView({ cam, flip, recording = false, onFlip }: {
  cam: ReturnType<typeof useCamera>;
  flip: boolean;
  recording?: boolean;
  onFlip: () => void;
}) {
  const { t } = useI18n();
  const { status } = cam;
  return (
    <div>
      <div className={`relative aspect-square w-full max-w-[360px] overflow-hidden rounded-md bg-charcoal ${recording ? 'outline-2 outline-signal-blue' : ''}`}>
        <video ref={cam.videoRef} muted playsInline aria-label={t.webcam.video}
          className={`size-full object-cover transition-opacity duration-[var(--dur-base)] ${status.kind === 'live' ? 'opacity-100' : 'opacity-0'}`}
          style={flip ? { transform: 'scaleX(-1)' } : undefined} />
        {recording && <span className="absolute top-3 left-3 size-2 rounded-full bg-coral motion-safe:animate-pulse" aria-hidden="true" />}
        {status.kind === 'requesting' && (
          <p role="status" className="absolute inset-0 grid place-items-center p-4 text-center text-fog motion-safe:animate-pulse">{t.webcam.requesting}</p>
        )}
        {status.kind === 'error' && (
          <div role="alert" className="absolute inset-0 grid place-content-center gap-3 p-4 text-center">
            <p className="text-chalk leading-[1.45]">{t.webcam[status.error]}</p>
            <button type="button" onClick={cam.retry} className="justify-self-center min-h-11 px-5 rounded-pill bg-bone text-ink press">{t.webcam.retry}</button>
          </div>
        )}
      </div>
      {status.kind === 'live' && (
        <div className="mt-2 flex items-center gap-2 max-w-[360px]">
          {cam.cameras.length > 1 && (
            <select aria-label={t.webcam.camera} value={cam.deviceId ?? ''} onChange={(e) => cam.setDeviceId(e.target.value || undefined)}
              className="min-h-11 flex-1 min-w-0 px-3 rounded-xs bg-charcoal hairline text-snow">
              {cameraNames(cam.cameras.map((c) => c.label), t.webcam).map((name, i) => <option key={cam.cameras[i].deviceId} value={cam.cameras[i].deviceId}>{name}</option>)}
            </select>
          )}
          <button type="button" onClick={onFlip} aria-label={t.webcam.flip} title={t.webcam.flip} aria-pressed={flip}
            className="ml-auto grid place-items-center size-11 rounded-pill text-fog hover:text-snow hover:bg-white/5 press">
            <FlipIcon />
          </button>
        </div>
      )}
    </div>
  );
}
