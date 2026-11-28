import { useCallback, useEffect, useRef, useState } from 'react';
import { cameraErrorKind, listCameras, openCamera, stopStream, type CameraErrorKind } from './camera';

export type CameraStatus = { kind: 'requesting' } | { kind: 'live' } | { kind: 'error'; error: CameraErrorKind };

/**
 * Opens the camera while `active`, attaches it to `videoRef`, and always releases it on deactivate/unmount
 * (FR-PRV-004). `onLost` fires when a live stream ends without us stopping it (unplugged, revoked: FR-SMP-009).
 */
export function useCamera(active: boolean, onLost?: () => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<CameraStatus>({ kind: 'requesting' });
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string | undefined>(); // requested camera (reopens the stream)
  const [activeId, setActiveId] = useState<string | undefined>(); // camera actually in use (for the picker)
  const [attempt, setAttempt] = useState(0);
  const lost = useRef(onLost);
  lost.current = onLost;

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    setStatus({ kind: 'requesting' });
    openCamera(deviceId).then(
      async (s) => {
        if (cancelled) return stopStream(s);
        stream = s;
        s.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (cancelled) return;
          setStatus({ kind: 'error', error: 'unknown' });
          lost.current?.();
        });
        const v = videoRef.current;
        if (v) { v.srcObject = s; await v.play().catch(() => {}); }
        if (cancelled) return; // superseded while play() settled (device switch, retry, off)
        setStatus({ kind: 'live' });
        setActiveId(s.getVideoTracks()[0]?.getSettings().deviceId);
        listCameras().then((c) => !cancelled && setCameras(c), () => {});
      },
      (e) => !cancelled && setStatus({ kind: 'error', error: cameraErrorKind(e) }),
    );
    return () => {
      cancelled = true;
      stopStream(stream);
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [active, deviceId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { videoRef, status, cameras, deviceId: activeId ?? deviceId, setDeviceId, retry };
}
