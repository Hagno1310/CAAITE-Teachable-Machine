import { describe, expect, it } from 'vitest';
import { cameraErrorKind } from './camera';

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
