import { centreSquare, INPUT_SIZE } from '../core/image';
import { spectrogramPixels, SPEECH } from '../core/speech';

const ACCEPTED = /\.(png|jpe?g|bmp)$/i;
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/bmp,.png,.jpg,.jpeg,.bmp';
/** Class upload also takes sample packs (FR-SMP-006). */
export const SAMPLE_ACCEPT = `${IMAGE_ACCEPT},.zip,application/zip`;

/** FR-SMP-004: decode, centre-crop to a square and scale to 224px. null = not a supported/decodable image. */
export async function imageFileToCanvas(file: File): Promise<HTMLCanvasElement | null> {
  if (!ACCEPTED.test(file.name) && !/^image\/(png|jpeg|bmp)$/.test(file.type)) return null;
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return null; }
  const { sx, sy, size } = centreSquare(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = INPUT_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, INPUT_SIZE, INPUT_SIZE);
  bitmap.close();
  return canvas;
}

export const thumbnail = (canvas: HTMLCanvasElement) => canvas.toDataURL('image/jpeg', 0.85);
export const classColor = (slot: number) => `var(--color-class-${slot})`;

/** Current video frame, centre-cropped to 224px; mirrored when the user flipped the view (FR-SMP-003). */
export function grabFrame(video: HTMLVideoElement, flip: boolean): HTMLCanvasElement {
  const { sx, sy, size } = centreSquare(video.videoWidth, video.videoHeight);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = INPUT_SIZE;
  const ctx = canvas.getContext('2d')!;
  if (flip) { ctx.translate(INPUT_SIZE, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, sx, sy, size, size, 0, 0, INPUT_SIZE, INPUT_SIZE);
  return canvas;
}

/** Audio sample thumbnail (#14): the spectrogram as a small JPEG, so it is stored like any sample image. */
export function spectrogramThumb(spec: Float32Array): string {
  const c = Object.assign(document.createElement('canvas'), { width: SPEECH.frames, height: SPEECH.bins });
  c.getContext('2d')!.putImageData(new ImageData(spectrogramPixels(spec) as ImageDataArray, SPEECH.frames, SPEECH.bins), 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}
