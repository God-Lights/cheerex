const KST_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 다음 개막일이 아직 등록되지 않아 마감이 없는 상태. */
export const NO_DEADLINE = 253402300799999;

export function parseDate(text: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1900 || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return { y, mo, d };
}

export const isOpen = (closes: number, now = Date.now()) => now <= closes;

const kstDay = (ms: number) => Math.floor((ms + KST_MS) / DAY_MS);

export const kstDate = (ms: number) => new Date(ms + KST_MS).toISOString().slice(0, 10);

export function dDay(closes: number, now = Date.now()) {
  if (closes === NO_DEADLINE) return '개막일 미정';
  const days = kstDay(closes) - kstDay(now);
  return days === 0 ? 'D-DAY' : `D-${days}`;
}

export const deadlineText = (closes: number, now = Date.now()) => {
  if (closes === NO_DEADLINE) return '다음 개막일까지 응원할 수 있어요';
  return isOpen(closes, now) ? `${kstDate(closes)} 개막일까지 응원할 수 있어요` : `${kstDate(closes)} 개막일에 마감했어요`;
};

/** "2026년 11월 20일 (D+15)" */
export function transferDateText(date: string, now = Date.now()) {
  const p = parseDate(date);
  if (!p) return date;
  const since = kstDay(now) - Math.floor(Date.UTC(p.y, p.mo - 1, p.d) / DAY_MS);
  return `${p.y}년 ${p.mo}월 ${p.d}일 (D${since < 0 ? '' : '+'}${since})`;
}
