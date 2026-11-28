import { describe, expect, it } from 'vitest';
import { safeFileName } from './fileName';

describe('safeFileName (FR-PRJ-009)', () => {
  it('drops Vietnamese diacritics and keeps it readable', () => {
    expect(safeFileName('Nhận diện cử chỉ tay', 'tmc')).toBe('Nhan dien cu chi tay.tmc');
    expect(safeFileName('Đồ ăn', 'tmc')).toBe('Do an.tmc');
  });
  it('removes characters Windows forbids and trims dots/spaces', () => {
    expect(safeFileName(' a<b>c:d"e/f\\g|h?i*j. ', 'tmc')).toBe('a b c d e f g h i j.tmc');
  });
  it('avoids reserved device names', () => {
    expect(safeFileName('CON', 'tmc')).toBe('CON_.tmc');
    expect(safeFileName('com1', 'tmc')).toBe('com1_.tmc');
  });
  it('falls back to a default name when nothing usable is left', () => {
    expect(safeFileName('???', 'tmc')).toBe('du-an.tmc');
  });
});
