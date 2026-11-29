import { describe, expect, it } from 'vitest';
import { cameraErrorKind, cameraNames } from './camera';

const err = (name: string) => Object.assign(new Error(name), { name });

describe('cameraErrorKind (FR-DEV-001/002)', () => {
  it('maps a refused permission to "denied"', () => {
    expect(cameraErrorKind(err('NotAllowedError'))).toBe('denied');
    expect(cameraErrorKind(err('SecurityError'))).toBe('denied');
  });
  it('maps a missing device to "noDevice"', () => {
    expect(cameraErrorKind(err('NotFoundError'))).toBe('noDevice');
    expect(cameraErrorKind(err('OverconstrainedError'))).toBe('noDevice');
  });
  it('maps a device held by another app to "busy"', () => {
    expect(cameraErrorKind(err('NotReadableError'))).toBe('busy');
    expect(cameraErrorKind(err('AbortError'))).toBe('busy');
  });
  it('treats anything else as "unknown"', () => {
    expect(cameraErrorKind(new Error('boom'))).toBe('unknown');
    expect(cameraErrorKind('nope')).toBe('unknown');
  });
});

describe('cameraNames', () => {
  const words = { camera: 'Camera', front: 'Camera trước', back: 'Camera sau' };
  it('names Android WebView cameras front/back, numbering repeats', () => {
    expect(cameraNames(['camera 0, facing back', 'camera 1, facing front', 'camera 2, facing back'], words))
      .toEqual(['Camera sau', 'Camera trước', 'Camera sau 2']);
  });
  it('keeps desktop labels and numbers unlabelled ones', () => {
    expect(cameraNames(['HD Webcam (046d:0825)', ''], words)).toEqual(['HD Webcam (046d:0825)', 'Camera 2']);
  });
});
