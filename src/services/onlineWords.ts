import type { WordItem } from '../data/keralaWords';

export interface OnlinePack {
  byCategory: Record<string, WordItem[]>;
  fetchedAt: number;
}

const STORAGE_KEY = 'kerala_imposter_online_pack_v1';

const WIKI_CATEGORY_MAP: Array<{
  catId: string;
  wikiCategory: string;
  hint: string;
}> = [
  { catId: 'food', wikiCategory: 'Category:Kerala_cuisine', hint: 'Kerala food & dish' },
  { catId: 'places', wikiCategory: 'Category:Tourist_attractions_in_Kerala', hint: 'Kerala landmark' },
  { catId: 'festivals', wikiCategory: 'Category:Culture_of_Kerala', hint: 'Kerala tradition' },
  { catId: 'cinema', wikiCategory: 'Category:2020s_Malayalam-language_films', hint: 'Malayalam movie' },
];

function cleanWikiTitle(raw: string): string | null {
  if (!raw) return null;
  if (raw.startsWith('List of ') || raw.startsWith('Category:') || raw.includes('disambiguation')) {
    return null;
  }
  const cleaned = raw.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (cleaned.length < 3 || cleaned.length > 34) return null;
  // Keep readable Latin/English/Manglish titles
  if (!/^[A-Za-z0-9\s.'&-]+$/.test(cleaned)) return null;
  return cleaned;
}

export function loadCachedOnlinePack(): OnlinePack | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnlinePack;
    if (parsed && parsed.byCategory) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function fetchOnlineKeralaWords(): Promise<OnlinePack> {
  const byCategory: Record<string, WordItem[]> = {};

  await Promise.all(
    WIKI_CATEGORY_MAP.map(async ({ catId, wikiCategory, hint }) => {
      const url = `https://en.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(
        wikiCategory,
      )}&cmtype=page&cmlimit=60&format=json&origin=*`;

      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        query?: { categorymembers?: Array<{ title?: string }> };
      };

      const members = data.query?.categorymembers ?? [];
      const seen = new Set<string>();
      const items: WordItem[] = [];

      for (const m of members) {
        const title = cleanWikiTitle(m.title ?? '');
        if (!title || seen.has(title.toLowerCase())) continue;
        seen.add(title.toLowerCase());
        items.push({ word: title, ml: '', hint });
      }

      byCategory[catId] = items;
    }),
  );

  const pack: OnlinePack = { byCategory, fetchedAt: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pack));
  } catch {
    // ignore storage errors
  }
  return pack;
}
