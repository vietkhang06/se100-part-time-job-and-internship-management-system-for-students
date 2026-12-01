export interface NormalizedSkillResult {
  displayName: string;
  tenChuanHoa: string;
}

/**
 * Normalizes a single skill name:
 * - Trims leading and trailing whitespace.
 * - Discards empty strings.
 * - Computes lowercase normalizedName for canonical case-insensitive matching.
 */
export function normalizeSkillName(raw: unknown): NormalizedSkillResult | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const tenChuanHoa = trimmed.toLowerCase();

  return {
    displayName: trimmed,
    tenChuanHoa,
  };
}

/**
 * Normalizes a list of skill names:
 * - Trims whitespace and discards blanks.
 * - Deduplicates identical normalized names (preserving the first encountered display casing).
 */
export function normalizeSkillList(rawList: unknown): NormalizedSkillResult[] {
  if (!rawList || !Array.isArray(rawList)) {
    return [];
  }

  const seen = new Set<string>();
  const results: NormalizedSkillResult[] = [];

  for (const item of rawList as unknown[]) {
    const normalized = normalizeSkillName(item);
    if (!normalized) {
      continue;
    }

    if (!seen.has(normalized.tenChuanHoa)) {
      seen.add(normalized.tenChuanHoa);
      results.push(normalized);
    }
  }

  return results;
}
