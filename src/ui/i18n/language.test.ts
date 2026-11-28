import { describe, expect, it } from 'vitest';
import { initialLang } from './language';

describe('initialLang (FR-SET-001)', () => {
  it('defaults to Vietnamese when nothing is stored', () => {
    expect(initialLang(null)).toBe('vi');
  });

  it('restores a previously chosen language', () => {
    expect(initialLang('en')).toBe('en');
    expect(initialLang('vi')).toBe('vi');
  });

  it('falls back to Vietnamese for an unknown or corrupt stored value', () => {
    expect(initialLang('fr')).toBe('vi');
    expect(initialLang('')).toBe('vi');
    expect(initialLang('toString')).toBe('vi');
  });
});
