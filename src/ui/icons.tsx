// Own line icons (DESIGN.md: no source-brand artwork). 24px grid, 1.5px stroke, currentColor.
import type { SVGProps } from 'react';

const Base = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p} />
);

export const ImageIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.75" /><path d="m21 16-5.5-5.5L6 20" /></Base>
);
export const PoseIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><circle cx="12" cy="4.5" r="2" /><path d="M5 9.5 12 8l7 1.5M12 8v6m0 0-3.5 7M12 14l3.5 7" /></Base>
);
export const AudioIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M3 12h1.5M6.5 8v8M10 4.5v15M13.5 7.5v9M17 10v4M20.5 12H21" /></Base>
);
export const SettingsIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></Base>
);
export const ArrowIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M5 12h14m-5-5 5 5-5 5" /></Base>
);
export const BackIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M19 12H5m5 5-5-5 5-5" /></Base>
);
export const CloseIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M6 6l12 12M18 6 6 18" /></Base>
);
export const FlipIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M12 3v18M8 7 3 12l5 5V7Zm8 0 5 5-5 5V7Z" /></Base>
);
export const CameraIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><rect x="3" y="6" width="13" height="12" rx="2.5" /><path d="m16 10.5 5-3v9l-5-3" /></Base>
);
export const MoreIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><circle cx="6" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="18" cy="12" r="1" fill="currentColor" /></Base>
);
export const PlusIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><path d="M12 5v14M5 12h14" /></Base>
);
export const InfoIcon = (p: SVGProps<SVGSVGElement>) => (
  <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Base>
);
