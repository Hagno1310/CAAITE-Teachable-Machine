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

export const stopStream = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
