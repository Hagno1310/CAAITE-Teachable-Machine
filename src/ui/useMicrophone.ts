import { useCallback, useEffect, useRef, useState } from 'react';
import { cameraErrorKind, type CameraErrorKind } from './camera';
import { openMicrophone } from './microphone';

export type MicStatus = { kind: 'requesting' } | { kind: 'live'; sampleRate: number } | { kind: 'error'; error: CameraErrorKind };

/**
 * Opens the microphone while `active` and always releases it on deactivate/unmount (FR-PRV-004). Every spectrogram
 * frame goes to the latest `onFrame`. `onLost` fires when a live stream ends without us stopping it (FR-SMP-012).
 */
export function useMicrophone(active: boolean, onFrame: (frame: Float32Array) => void, onLost?: () => void) {
  const [status, setStatus] = useState<MicStatus>({ kind: 'requesting' });
  const [attempt, setAttempt] = useState(0);
  const frame = useRef(onFrame);
  frame.current = onFrame;
  const lost = useRef(onLost);
  lost.current = onLost;

  useEffect(() => {
    if (!active) return;
    let close: (() => void) | null = null;
    let cancelled = false;
    setStatus({ kind: 'requesting' });
    openMicrophone((f) => frame.current(f), () => {
      if (cancelled) return;
      setStatus({ kind: 'error', error: 'unknown' });
      lost.current?.();
    }).then(
      (mic) => {
        if (cancelled) return mic.close();
        close = () => mic.close();
        setStatus({ kind: 'live', sampleRate: mic.sampleRate });
      },
      (e) => !cancelled && setStatus({ kind: 'error', error: cameraErrorKind(e) }),
    );
    return () => { cancelled = true; close?.(); };
  }, [active, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { status, retry };
}
