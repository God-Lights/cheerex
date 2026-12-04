export const CHEER_MONTHS = 5;
const KST_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDate(text: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1900 || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return { y, mo, d };
}

/** 이적일(KST) 5개월 뒤 같은 날 23:59:59.999 KST. 같은 날이 없으면 말일. */
export function closesAt(transferDate: string): number {
  const p = parseDate(transferDate);
  if (!p) throw new Error('invalid date');
  const month = p.mo - 1 + CHEER_MONTHS;
  const lastDay = new Date(Date.UTC(p.y, month + 1, 0)).getUTCDate();
  return Date.UTC(p.y, month, Math.min(p.d, lastDay), 23, 59, 59, 999) - KST_MS;
}

export const isOpen = (closes: number, now = Date.now()) => now <= closes;

const kstDay = (ms: number) => Math.floor((ms + KST_MS) / DAY_MS);

export const kstDate = (ms: number) => new Date(ms + KST_MS).toISOString().slice(0, 10);

export function dDay(closes: number, now = Date.now()) {
  const days = kstDay(closes) - kstDay(now);
  return days === 0 ? 'D-DAY' : `D-${days}`;
}
