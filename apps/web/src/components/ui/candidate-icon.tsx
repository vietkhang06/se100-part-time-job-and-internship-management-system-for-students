import type { CSSProperties } from 'react';

export type CandidateSymbol = 'Moon' | 'Bell' | 'ChevronDown' | 'ChevronLeft' | 'LayoutGrid' | 'Bookmark' | 'User' | 'FileText' | 'History' | 'Calendar' | 'Settings' | 'Plus' | 'Upload' | 'ChevronRight' | 'Layers' | 'ArrowRight' | 'Search' | 'MapPin' | 'BriefcaseBusiness' | 'Menu' | 'X' | 'Star' | 'Flag' | 'ShieldAlert' | 'Sun';

// Figma icons are transparent SVGs. Use their alpha channel to inherit the theme and active color.
export function CandidateIcon({ name, size = 22 }: { name: CandidateSymbol; size?: number }) {
  const mask = 'url("/candidate/' + name + '.svg") center / contain no-repeat';
  const style: CSSProperties = { width: size, height: size, mask, WebkitMask: mask };
  return <span aria-hidden="true" className="inline-block shrink-0 bg-current" style={style} />;
}
