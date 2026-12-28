export interface SidebarPreference { pinned: boolean; width: number }

export function sidebarPreferenceKey(userId: string, role: string) {
  return `campusjob:sidebar:v2:${userId}:${role}`;
}

export function readSidebarPreference(userId: string, role: string, fallbackWidth: number): SidebarPreference {
  const fallback = { pinned: true, width: fallbackWidth };
  try {
    const stored = localStorage.getItem(sidebarPreferenceKey(userId, role));
    if (stored) {
      const value = JSON.parse(stored) as Partial<SidebarPreference>;
      return { pinned: value.pinned !== false, width: validWidth(value.width, fallbackWidth) };
    }
    if (role === 'STUDENT' && localStorage.getItem('candidate-compact') === 'true') return { ...fallback, pinned: false };
    if (role !== 'STUDENT') {
      const legacy = JSON.parse(localStorage.getItem('campusjob-sidebar-size') ?? 'null') as { width?: unknown; collapsed?: unknown } | null;
      if (legacy) return { pinned: legacy.collapsed !== true, width: validWidth(legacy.width, fallbackWidth) };
    }
  } catch { /* Storage is optional. */ }
  return fallback;
}

export function writeSidebarPreference(userId: string, role: string, value: SidebarPreference) {
  try { localStorage.setItem(sidebarPreferenceKey(userId, role), JSON.stringify(value)); } catch { /* Sidebar remains usable without storage. */ }
}

function validWidth(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(320, Math.max(220, value)) : fallback;
}
