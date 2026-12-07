export interface YieldRule {
  baseProduct: string;
  yieldRatio: number;
  cutOffset: number;
  min: number;
  max: number;
}

export const DEFAULT_YIELD_RULES: Record<string, YieldRule> = {
  'live broiler chicken': { baseProduct: '', yieldRatio: 1.0, cutOffset: 0, min: 80, max: 280 },
  'live farm chicken': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.91, cutOffset: 5, min: 95, max: 300 },
  'whole dressed chicken': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.72, cutOffset: 15, min: 140, max: 360 },
  'skinless chicken': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.65, cutOffset: 20, min: 150, max: 380 },
  'chicken curry cut': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.62, cutOffset: 20, min: 160, max: 380 },
  'chicken boneless': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.5, cutOffset: 10, min: 190, max: 480 },
  'chicken breast': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.52, cutOffset: 12, min: 190, max: 460 },
  'chicken legs & drumsticks': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.58, cutOffset: 15, min: 160, max: 400 },
  'chicken wings & liver': { baseProduct: 'Live Broiler Chicken', yieldRatio: 0.85, cutOffset: 10, min: 100, max: 320 },
  'country chicken (natu kodi)': { baseProduct: '', yieldRatio: 1.0, cutOffset: 0, min: 300, max: 950 },
  'quail (bataer dressed)': { baseProduct: '', yieldRatio: 1.0, cutOffset: 0, min: 250, max: 800 },
  'live goat': { baseProduct: 'Mutton Curry Cut', yieldRatio: 1.65, cutOffset: 0, min: 320, max: 750 },
  'live goat (osmanabadi)': { baseProduct: 'Mutton Curry Cut', yieldRatio: 1.65, cutOffset: 0, min: 320, max: 750 },
  'live sheep (nellore)': { baseProduct: 'Mutton Curry Cut', yieldRatio: 1.72, cutOffset: 0, min: 320, max: 750 },
  'whole mutton carcass': { baseProduct: 'Mutton Curry Cut', yieldRatio: 1.08, cutOffset: 0, min: 500, max: 1200 },
  'mutton curry cut': { baseProduct: '', yieldRatio: 1.0, cutOffset: 0, min: 550, max: 1400 },
  'mutton boneless': { baseProduct: 'Mutton Curry Cut', yieldRatio: 0.78, cutOffset: 0, min: 700, max: 1800 },
  'mutton keema': { baseProduct: 'Mutton Curry Cut', yieldRatio: 0.9, cutOffset: 10, min: 600, max: 1500 },
  'mutton keema (minced)': { baseProduct: 'Mutton Curry Cut', yieldRatio: 0.9, cutOffset: 10, min: 600, max: 1500 },
  'mutton liver': { baseProduct: 'Mutton Curry Cut', yieldRatio: 1.85, cutOffset: 0, min: 250, max: 700 },
  'mutton bones / nalli & liver': { baseProduct: 'Mutton Curry Cut', yieldRatio: 1.55, cutOffset: 0, min: 250, max: 750 },
  'mutton head': { baseProduct: 'Mutton Curry Cut', yieldRatio: 3.1, cutOffset: 0, min: 150, max: 450 },
};

export function getProductBounds(product: string, category: string): { min: number; max: number } {
  const exact = DEFAULT_YIELD_RULES[product.trim().toLowerCase()];
  if (exact) return { min: exact.min, max: exact.max };
  const cat = category.trim().toLowerCase();
  if (cat === 'mutton') return { min: 150, max: 1800 };
  if (cat === 'seafood') return { min: 100, max: 2500 };
  if (cat === 'pork') return { min: 150, max: 800 };
  if (cat === 'beef') return { min: 180, max: 900 };
  return { min: 80, max: 950 };
}

export function getDefaultYieldRule(product: string): YieldRule | null {
  const key = product.trim().toLowerCase();
  if (DEFAULT_YIELD_RULES[key]) return DEFAULT_YIELD_RULES[key];
  if (key.includes('broiler') && key.includes('live')) return DEFAULT_YIELD_RULES['live broiler chicken'];
  if (key.includes('natu kodi') || key.includes('country chicken')) return DEFAULT_YIELD_RULES['country chicken (natu kodi)'];
  if (key.includes('skinless')) return DEFAULT_YIELD_RULES['skinless chicken'];
  if (key.includes('boneless') && key.includes('mutton')) return DEFAULT_YIELD_RULES['mutton boneless'];
  if (key.includes('boneless')) return DEFAULT_YIELD_RULES['chicken boneless'];
  if (key.includes('curry cut') && key.includes('mutton')) return DEFAULT_YIELD_RULES['mutton curry cut'];
  if (key.includes('curry cut')) return DEFAULT_YIELD_RULES['chicken curry cut'];
  if (key.includes('dressed')) return DEFAULT_YIELD_RULES['whole dressed chicken'];
  if (key.includes('breast')) return DEFAULT_YIELD_RULES['chicken breast'];
  if (key.includes('legs') || key.includes('drumstick')) return DEFAULT_YIELD_RULES['chicken legs & drumsticks'];
  if (key.includes('wings') && key.includes('liver')) return DEFAULT_YIELD_RULES['chicken wings & liver'];
  if (key.includes('nalli') || (key.includes('mutton') && key.includes('liver'))) return DEFAULT_YIELD_RULES['mutton bones / nalli & liver'];
  if (key.includes('keema')) return DEFAULT_YIELD_RULES['mutton keema (minced)'];
  if (key.includes('whole mutton carcass')) return DEFAULT_YIELD_RULES['whole mutton carcass'];
  if (key.includes('live goat')) return DEFAULT_YIELD_RULES['live goat (osmanabadi)'];
  if (key.includes('live sheep')) return DEFAULT_YIELD_RULES['live sheep (nellore)'];
  return null;
}

export function isPriceWithinGuardrails(
  nextPrice: number,
  prevPrice: number | null,
  product: string,
  category: string,
  maxJumpRatio = 0.35
): boolean {
  if (!Number.isFinite(nextPrice) || nextPrice <= 0) return false;
  const { min, max } = getProductBounds(product, category);
  if (nextPrice < min || nextPrice > max) return false;
  if (prevPrice !== null && prevPrice > 0) {
    const jump = Math.abs(nextPrice - prevPrice) / prevPrice;
    if (jump > maxJumpRatio) return false;
  }
  return true;
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Math.round(sorted[mid]);
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function deriveYieldPrice(baseRate: number, yieldRatio: number, cutOffset: number): number {
  const safeRatio = yieldRatio > 0.05 ? yieldRatio : 1;
  return Math.max(1, Math.round(baseRate / safeRatio + (Number.isFinite(cutOffset) ? cutOffset : 0)));
}

const HTML_PRODUCT_PATTERNS: Array<{ product: string; patterns: RegExp[] }> = [
  {
    product: 'Live Broiler Chicken',
    patterns: [
      /live\s*(?:broiler|chicken|bird)\s*(?:[\[(]before clean[\])])?/i,
      /broiler\s*live/i,
      /raw\s*chicken/i,
    ],
  },
  {
    product: 'Whole Dressed Chicken',
    patterns: [
      /whole\s*dressed\s*chicken/i,
      /chicken\s*[\[(]after\s*clean[^\]\)]*[\])]/i,
      /cleaned\s*chicken/i,
      /dressed\s*chicken/i,
    ],
  },
  {
    product: 'Skinless Chicken',
    patterns: [/skinless\s*chicken/i, /skin\s*cleaned\s*chicken/i],
  },
  {
    product: 'Chicken Curry Cut',
    patterns: [/chicken\s*curry\s*cut/i, /curry\s*cut\s*chicken/i],
  },
  {
    product: 'Chicken Boneless',
    patterns: [/boneless\s*chicken/i, /chicken\s*boneless/i],
  },
  {
    product: 'Country Chicken (Natu Kodi)',
    patterns: [/country\s*chicken/i, /natu\s*kodi/i, /nattu\s*kozhi/i],
  },
  {
    product: 'Mutton Curry Cut',
    patterns: [/^mutton\s*(?:1\s*kg|curry\s*cut|goat|meat)/i, /goat\s*meat/i],
  },
  {
    product: 'Mutton Boneless',
    patterns: [/boneless\s*mutton/i, /mutton\s*boneless/i],
  },
];

function extractPriceFromText(text: string): number | null {
  const rangeMatch = text.match(/(?:₹|rs\.?|inr)?\s*(\d{2,4})\s*[-–to]+\s*(?:₹|rs\.?|inr)?\s*(\d{2,4})/i);
  if (rangeMatch) {
    const low = Number(rangeMatch[1]);
    const high = Number(rangeMatch[2]);
    if (Number.isFinite(low) && Number.isFinite(high) && low > 30 && high >= low && high < 3000) {
      return Math.round((low + high) / 2);
    }
  }
  const singleMatch = text.match(/(?:₹|rs\.?|inr)\s*(\d{2,4})/i) || text.match(/\b(\d{2,4})\s*(?:\/kg|per\s*kg)?\b/i);
  if (singleMatch) {
    const val = Number(singleMatch[1]);
    if (Number.isFinite(val) && val > 30 && val < 3000) return Math.round(val);
  }
  return null;
}

export function parseHtmlMarketRates(html: string): Map<string, number> {
  const found = new Map<string, number>();
  if (!html) return found;

  // Extract <tr>...</tr> blocks first for clean row matching
  const rowMatches = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const candidates = rowMatches.length > 0 ? rowMatches : html.split(/\r?\n/);

  for (let i = 0; i < candidates.length; i += 1) {
    const clean = candidates[i]
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#8377;|&rsquo;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length > 220) continue;

    // Handle multi-column ChickenRateToday table: "Date Chicken Skinless Boneless" -> "December 8, 2026 150 190 220"
    if (/date\s+chicken\s+skinless\s+boneless/i.test(clean) && i + 1 < candidates.length) {
      const nextClean = candidates[i + 1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const cols = nextClean.match(/(\d{2,4})\s+(\d{2,4})\s+(\d{2,4})\s*$/);
      if (cols) {
        if (!found.has('live broiler chicken')) found.set('live broiler chicken', Number(cols[1]));
        if (!found.has('skinless chicken')) found.set('skinless chicken', Number(cols[2]));
        if (!found.has('chicken boneless')) found.set('chicken boneless', Number(cols[3]));
      }
      continue;
    }

    for (const entry of HTML_PRODUCT_PATTERNS) {
      if (found.has(entry.product.toLowerCase())) continue;
      if (entry.patterns.some((rx) => rx.test(clean))) {
        const price = extractPriceFromText(clean);
        if (price !== null) {
          found.set(entry.product.toLowerCase(), price);
        }
      }
    }
  }
  return found;
}

export interface LiveFetchResult {
  consensusMap: Map<string, { price: number; sourcesCount: number; sourceLabels: string[] }>;
  sourcesQueried: number;
  sourcesSucceeded: number;
  fetchedDate: string;
}

function buildDistrictUrls(district: string): Array<{ label: string; url: string; kind: 'json' | 'html' }> {
  const raw = (district || 'bhimavaram').trim().toLowerCase();
  const slug = raw
    .replace(/ntr district\s*·\s*/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'bhimavaram';

  const crtCity = slug === 'bhimavaram' ? 'vijayawada' : slug;

  return [
    {
      label: 'DaataCenter District',
      url: `https://daatacenter.com/chicken-rate/chicken-rate-today-in-${slug}/`,
      kind: 'html',
    },
    {
      label: 'DaataCenter AP',
      url: 'https://daatacenter.com/chicken-rate/chicken-rate-today-in-andhra-pradesh/',
      kind: 'html',
    },
    {
      label: 'DaataCenter Mutton AP',
      url: 'https://daatacenter.com/mutton-price/mutton-price-in-andhra-pradesh/',
      kind: 'html',
    },
    {
      label: 'ChickenRateToday',
      url: `https://chickenratetoday.in/today-chicken-rate-${crtCity}/`,
      kind: 'html',
    },
  ];
}

export async function fetchLiveApRates(
  district: string,
  feedUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<LiveFetchResult> {
  const targets: Array<{ label: string; url: string; kind: 'json' | 'html' }> = [];
  if (feedUrl && feedUrl.trim()) {
    targets.push({ label: 'Custom Feed', url: feedUrl.trim(), kind: 'json' });
  }
  targets.push(...buildDistrictUrls(district));

  const perProductSamples = new Map<string, Array<{ price: number; label: string }>>();
  let sourcesSucceeded = 0;

  await Promise.all(
    targets.map(async (target) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const resp = await fetchImpl(target.url, {
          headers: {
            Accept: target.kind === 'json' ? 'application/json' : 'text/html,application/xhtml+xml',
            'User-Agent': 'Mozilla/5.0 (compatible; MeatFlowRateSync/1.0)',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) return;

        if (target.kind === 'json') {
          const json = (await resp.json()) as { rates?: Array<{ product: string; marketRef: number }> };
          if (Array.isArray(json?.rates)) {
            sourcesSucceeded += 1;
            for (const item of json.rates) {
              if (!item?.product || !Number.isFinite(Number(item.marketRef))) continue;
              const key = item.product.trim().toLowerCase();
              const arr = perProductSamples.get(key) || [];
              arr.push({ price: Math.round(Number(item.marketRef)), label: target.label });
              perProductSamples.set(key, arr);
            }
          }
          return;
        }

        const html = await resp.text();
        const parsed = parseHtmlMarketRates(html);
        if (parsed.size > 0) {
          sourcesSucceeded += 1;
          for (const [key, price] of parsed.entries()) {
            const arr = perProductSamples.get(key) || [];
            arr.push({ price, label: target.label });
            perProductSamples.set(key, arr);
          }
        }
      } catch {
        // Ignore individual source timeout or network failure
      }
    })
  );

  const consensusMap = new Map<string, { price: number; sourcesCount: number; sourceLabels: string[] }>();
  for (const [key, samples] of perProductSamples.entries()) {
    const med = computeMedian(samples.map((s) => s.price));
    if (med !== null) {
      consensusMap.set(key, {
        price: med,
        sourcesCount: samples.length,
        sourceLabels: samples.map((s) => s.label),
      });
    }
  }

  return {
    consensusMap,
    sourcesQueried: targets.length,
    sourcesSucceeded,
    fetchedDate: new Date().toISOString().slice(0, 10),
  };
}
