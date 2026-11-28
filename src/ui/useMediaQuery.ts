import { useEffect, useState } from 'react';

/** Layout breakpoints (UI-SPEC §4.1): < 768 stepper · 768–1023 two columns · ≥ 1024 flow diagram. */
export const NARROW = '(max-width: 767px)';
export const WIDE = '(min-width: 1024px)';

export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}
