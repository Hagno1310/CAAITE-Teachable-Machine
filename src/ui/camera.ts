// Webcam access (IF-02). Browser API shared by Electron and the Capacitor WebView.

export type CameraErrorKind = 'denied' | 'noDevice' | 'busy' | 'unknown';

/** FR-DEV-001/002: what the user can do about a getUserMedia failure. */
export function cameraErrorKind(e: unknown): CameraErrorKind {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'noDevice';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'unknown';
}

export const isAndroid = () => /Android/i.test(navigator.userAgent);

export async function openCamera(deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no mediaDevices'), { name: 'NotFoundError' });
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: deviceId ? { deviceId: { exact: deviceId }, width: 640, height: 480 } : { facingMode: 'user', width: 640, height: 480 },
  });
}

export async function listCameras(): Promise<MediaDeviceInfo[]> {
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
}

/** Picker names. Android WebView labels read "camera 1, facing front": say front/back camera instead (2nd back camera → "… 2"). */
export function cameraNames(labels: string[], words: { camera: string; front: string; back: string }): string[] {
  const seen = { front: 0, back: 0 };
  return labels.map((label, i) => {
    const facing = /facing (front|back)/i.exec(label)?.[1].toLowerCase() as 'front' | 'back' | undefined;
    if (!facing) return label || `${words.camera} ${i + 1}`;
    const n = ++seen[facing];
    return n > 1 ? `${words[facing]} ${n}` : words[facing];
  });
}

export const stopStream = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
