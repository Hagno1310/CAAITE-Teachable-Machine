/** FR-PRJ-009: a name every OS accepts — ASCII, no reserved characters or device names. */
export function safeFileName(name: string, ext: string, fallback = 'du-an'): string {
  let base = name
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
    .replace(/[^\x20-\x7e]+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  if (!base) base = fallback;
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base += '_';
  return `${base.slice(0, 100)}.${ext}`;
}
