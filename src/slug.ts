// 롤링페이퍼 주소는 선수 이름이다. 같은 이름의 이적이 또 생기면 먼저 등록한 주소는 그대로 두고 -2, -3 을 붙인다.

/** 이름보다 먼저 쓰이는 첫 경로. 같은 이름은 번호를 붙여 피한다. */
const RESERVED = ['admin', 'api', 'archive', 'me', 'photos', 't', 'app.js', 'style.css', 'favicon.ico', 'robots.txt'];

const slugBase = (name: string) =>
  name
    .normalize('NFC')
    .trim()
    .replace(/[\s/\\?#%.]+/g, '-')
    .replace(/^-+|-+$/g, '') || '선수';

/** 이적 id → 주소 이름 */
export async function transferSlugs(db: D1Database) {
  const r = await db
    .prepare('SELECT t.id, p.name FROM transfers t JOIN players p ON p.id = t.player_id ORDER BY t.id')
    .all<{ id: number; name: string }>();
  const taken = new Set(RESERVED);
  const slugs = new Map<number, string>();
  for (const { id, name } of r.results) {
    const base = slugBase(name);
    let slug = base;
    for (let n = 2; taken.has(slug.toLowerCase()); n++) slug = `${base}-${n}`;
    taken.add(slug.toLowerCase());
    slugs.set(id, slug);
  }
  return slugs;
}

export const slugPath = (slug: string) => `/${encodeURIComponent(slug)}`;

export async function transferPath(db: D1Database, id: number) {
  const slug = (await transferSlugs(db)).get(id);
  return slug ? slugPath(slug) : `/t/${id}`;
}
