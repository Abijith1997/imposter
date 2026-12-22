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

const STORAGE_KEY = 'kerala_imposter_online_only_v3';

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

const DYNAMIC_SEARCH_TOPICS: Array<{
  catId: keyof typeof CATEGORIES;
  query: string;
  hint: string;
  maxOffset: number;
}> = [
  { catId: 'cinema', query: 'Malayalam film', hint: 'Malayalam movie or star', maxOffset: 350 },
  { catId: 'cinema', query: 'Malayalam actor', hint: 'Malayalam cinema personality', maxOffset: 250 },
  { catId: 'food', query: 'Kerala cuisine dish', hint: 'Kerala food & snack', maxOffset: 120 },
  { catId: 'places', query: 'Kerala landmark Kochi Munnar', hint: 'Kerala place', maxOffset: 250 },
  { catId: 'festivals', query: 'Kerala festival temple art', hint: 'Kerala tradition', maxOffset: 200 },
];

function cleanWikiTitle(raw: string): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (
    lower.startsWith('list of ') ||
    lower.startsWith('category:') ||
    lower.includes('disambiguation') ||
    lower.includes('template:') ||
    lower.includes('filmography') ||
    lower.includes('discography') ||
    lower.includes('index of ')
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
  const randomDir = Math.random() > 0.5 ? 'asc' : 'desc';

  const categoryRequests = WIKI_ENDPOINTS.map(async ({ catId, wikiCategory, hint }) => {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(
      wikiCategory,
    )}&cmtype=page&cmlimit=100&cmsort=timestamp&cmdir=${randomDir}&format=json&origin=*`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      query?: { categorymembers?: Array<{ title?: string }> };
    };

    const members = data.query?.categorymembers ?? [];
    const category = CATEGORIES[catId];
    return members
      .map((m) => cleanWikiTitle(m.title ?? ''))
      .filter((title): title is string => title !== null)
      .map((title) => ({ category, word: { word: title, hint } }));
  });

  const searchRequests = DYNAMIC_SEARCH_TOPICS.map(async ({ catId, query, hint, maxOffset }) => {
    const offset = Math.floor(Math.random() * maxOffset);
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&srlimit=40&sroffset=${offset}&format=json&origin=*`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };

    const hits = data.query?.search ?? [];
    const category = CATEGORIES[catId];
    return hits
      .map((h) => cleanWikiTitle(h.title ?? ''))
      .filter((title): title is string => title !== null)
      .map((title) => ({ category, word: { word: title, hint } }));
  });

  const results = await Promise.allSettled([...categoryRequests, ...searchRequests]);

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
