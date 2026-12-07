export function formatNowIST(date = new Date()): string {
  const day = date.toLocaleString('en-GB', { day: '2-digit', timeZone: 'Asia/Kolkata' });
  const month = date.toLocaleString('en-GB', { month: 'short', timeZone: 'Asia/Kolkata' });
  const time = date.toLocaleString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
  return `${day} ${month}, ${time}`;
}

export function formatDateIST(date = new Date()): string {
  const day = date.toLocaleString('en-GB', { day: '2-digit', timeZone: 'Asia/Kolkata' });
  const month = date.toLocaleString('en-GB', { month: 'short', timeZone: 'Asia/Kolkata' });
  const year = date.toLocaleString('en-GB', { year: 'numeric', timeZone: 'Asia/Kolkata' });
  return `${day} ${month} ${year}`;
}

export function getIstDateKey(date = new Date()): string {
  // Returns YYYY-MM-DD in Asia/Kolkata
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return parts;
}

export interface IstParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  weekday: string; // 'Sun'..'Sat'
  dateKey: string; // YYYY-MM-DD
}

export function getIstParts(date = new Date()): IstParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const year = Number(map.year || 2026);
  const month = Number(map.month || 1);
  const day = Number(map.day || 1);
  const rawHour = Number(map.hour || 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  return {
    year,
    month,
    day,
    hour,
    weekday: map.weekday || 'Mon',
    dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

export function parseDateSafe(input?: string | null): Date | null {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const normalized = raw.includes('T') || raw.endsWith('Z') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (!Number.isNaN(d.getTime())) return d;
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}
