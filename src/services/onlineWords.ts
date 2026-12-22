export interface WordItem {
  word: string;
  hint: string;
}

export interface CategoryMeta {
  id: string;
  name: string;
  emoji: string;
}

export interface OnlineWordEntry {
  category: CategoryMeta;
  word: WordItem;
}

export interface OnlinePack {
  entries: OnlineWordEntry[];
  fetchedAt: number;
}

const STORAGE_KEY = 'kerala_imposter_online_only_v2';

const CATEGORIES: Record<string, CategoryMeta> = {
  food: { id: 'food', name: 'Nadan Food', emoji: '🍛' },
  places: { id: 'places', name: 'Kerala Places', emoji: '🌴' },
  festivals: { id: 'festivals', name: 'Culture & Festivals', emoji: '🛶' },
  cinema: { id: 'cinema', name: 'Malayalam Cinema', emoji: '🎬' },
};

const WIKI_ENDPOINTS: Array<{
  catId: keyof typeof CATEGORIES;
  wikiCategory: string;
  hint: string;
}> = [
  { catId: 'food', wikiCategory: 'Category:Kerala_cuisine', hint: 'Kerala food & dish' },
  { catId: 'places', wikiCategory: 'Category:Tourism_in_Kerala', hint: 'Kerala tourist spot' },
  { catId: 'places', wikiCategory: 'Category:Hill_stations_in_Kerala', hint: 'Kerala hill station' },
  { catId: 'places', wikiCategory: 'Category:Beaches_of_Kerala', hint: 'Kerala beach' },
  { catId: 'places', wikiCategory: 'Category:Waterfalls_of_Kerala', hint: 'Kerala waterfall' },
  { catId: 'places', wikiCategory: 'Category:Districts_of_Kerala', hint: 'Kerala district' },
  { catId: 'places', wikiCategory: 'Category:Rivers_of_Kerala', hint: 'Kerala river' },
  { catId: 'places', wikiCategory: 'Category:Lakes_of_Kerala', hint: 'Kerala lake / backwater' },
  { catId: 'festivals', wikiCategory: 'Category:Culture_of_Kerala', hint: 'Kerala culture & art' },
  { catId: 'festivals', wikiCategory: 'Category:Festivals_in_Kerala', hint: 'Kerala festival' },
  { catId: 'cinema', wikiCategory: 'Category:Malayalam_cinema', hint: 'Malayalam cinema' },
];

function cleanWikiTitle(raw: string): string | null {
  if (!raw) return null;
  if (
    raw.startsWith('List of ') ||
    raw.startsWith('Category:') ||
    raw.includes('disambiguation') ||
    raw.includes('Template:')
  ) {
    return null;
  }
  const cleaned = raw.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (cleaned.length < 3 || cleaned.length > 36) return null;
  if (!/^[A-Za-z0-9\s.'&-]+$/.test(cleaned)) return null;
  return cleaned;
}

export function loadCachedOnlinePack(): OnlinePack | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnlinePack;
    if (parsed && Array.isArray(parsed.entries) && parsed.entries.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function fetchOnlineKeralaWords(): Promise<OnlinePack> {
  const results = await Promise.allSettled(
    WIKI_ENDPOINTS.map(async ({ catId, wikiCategory, hint }) => {
      const url = `https://en.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(
        wikiCategory,
      )}&cmtype=page&cmlimit=100&format=json&origin=*`;

      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        query?: { categorymembers?: Array<{ title?: string }> };
      };

      const members = data.query?.categorymembers ?? [];
      const category = CATEGORIES[catId];
      const items: OnlineWordEntry[] = [];

      for (const m of members) {
        const title = cleanWikiTitle(m.title ?? '');
        if (!title) continue;
        items.push({ category, word: { word: title, hint } });
      }
      return items;
    }),
  );

  const seen = new Set<string>();
  const entries: OnlineWordEntry[] = [];

  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const entry of result.value) {
      const key = entry.word.word.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push(entry);
    }
  }

  if (entries.length === 0) {
    throw new Error('No online words could be fetched');
  }

  const pack: OnlinePack = { entries, fetchedAt: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pack));
  } catch {
    // ignore storage errors
  }
  return pack;
}
