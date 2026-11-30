// Launch splash: the CAAITE mark appears gradually (~1.9 s), holds, fades out (~2.9 s), then the start screen shows. One technique — build-on
// with stagger (opacity + small translate / uniform scale), so the mark's geometry is never distorted. The overlay
// never takes input, and it is skipped entirely under prefers-reduced-motion (DESIGN.md motion rules).
import { useState } from 'react';
import logo from '../../CAAITE-logo.svg?raw';

/** Animations are not shown to automated browsers (stable e2e screenshots); e2e/splash.spec.ts turns it back on. */
export const shouldShowSplash = () =>
  !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.webdriver;

export function Splash() {
  const [done, setDone] = useState(false);
  if (done) return null;
  return (
    <div aria-hidden="true" data-testid="splash"
      onAnimationEnd={(e) => { if (e.animationName === 'splash-out') setDone(true); }}
      className="splash fixed inset-0 z-[100] grid place-items-center bg-canvas pointer-events-none">
      {/* Local asset (our own logo file), not user content. */}
      <div className="w-[min(46vw,220px)] [&>svg]:block [&>svg]:w-full [&>svg]:h-auto [&>svg]:overflow-visible" dangerouslySetInnerHTML={{ __html: logo }} />
    </div>
  );
}
