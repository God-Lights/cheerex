import { NO_DEADLINE } from './period';
import { slugPath, transferSlugs } from './slug';

export const REPORT_LIMIT = 5;
export const COMMENTS_PER_USER = 3;
export const PINNED = 3;
export const NOTE_COLORS = ['노랑', '분홍', '초록', '파랑', '하양'];

export type Player = {
  id: number;
  name: string;
  sport: string;
  position: string;
  back_number: string;
  bats_throws: string;
  birth_date: string;
  bio: string;
  photo_key: string;
  photo_credit: string;
};

export type Transfer = {
  id: number;
  player_id: number;
  from_team: string;
  to_team: string;
  type: string;
  transfer_date: string;
  closes_at: number;
  contract: string;
};

export type Card = Transfer & { name: string; position: string; photo_key: string; sport: string; messages: number; path: string };

async function withPaths(db: D1Database, cards: Omit<Card, 'path'>[]): Promise<Card[]> {
  const slugs = await transferSlugs(db);
  return cards.map((card) => ({ ...card, path: slugPath(slugs.get(card.id)!) }));
}

export type Comment = {
  id: number;
  transfer_id: number;
  user_id: string;
  nickname: string;
  body: string;
  color: number;
  recommend_count: number;
  status: 'visible' | 'hidden' | 'deleted';
  created_at: number;
  updated_at: number;
};

const CARD = `SELECT t.*, p.name, p.position, p.photo_key, p.sport,
  (SELECT COUNT(*) FROM comments c WHERE c.transfer_id = t.id AND c.status = 'visible') AS messages
  FROM transfers t JOIN players p ON p.id = t.player_id`;

/**
 * 모든 응원은 이적일 다음에 오는 개막일 23:59:59(KST)에 마감한다.
 * 개막일이나 이적이 바뀌면 전체를 다시 계산한다.
 */
export const recomputeDeadlines = (db: D1Database) =>
  db
    .prepare(
      `UPDATE transfers SET closes_at = COALESCE(
         (SELECT CAST(strftime('%s', o.date || ' 14:59:59') AS INTEGER) * 1000 + 999
          FROM openings o WHERE o.date > transfers.transfer_date ORDER BY o.date LIMIT 1),
         ?)`,
    )
    .bind(NO_DEADLINE);

export async function openingDays(db: D1Database) {
  const r = await db.prepare('SELECT date FROM openings ORDER BY date DESC').all<{ date: string }>();
  return r.results.map((x) => x.date);
}

export async function openCards(db: D1Database) {
  const r = await db.prepare(`${CARD} WHERE t.closes_at >= ? ORDER BY t.closes_at, t.id`).bind(Date.now()).all<Card>();
  return withPaths(db, r.results);
}

export async function archivedCards(db: D1Database, query: string) {
  const like = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
  const r = await db
    .prepare(
      `${CARD} WHERE t.closes_at < ?1
       AND (p.name LIKE ?2 ESCAPE '\\' OR t.from_team LIKE ?2 ESCAPE '\\' OR t.to_team LIKE ?2 ESCAPE '\\')
       ORDER BY t.closes_at DESC, t.id DESC LIMIT 100`,
    )
    .bind(Date.now(), like)
    .all<Card>();
  return withPaths(db, r.results);
}

export const getPlayer = (db: D1Database, id: number) =>
  db.prepare('SELECT * FROM players WHERE id = ?').bind(id).first<Player>();

export const getTransfer = (db: D1Database, id: number) =>
  db.prepare('SELECT * FROM transfers WHERE id = ?').bind(id).first<Transfer>();

export const getComment = (db: D1Database, id: number) =>
  db
    .prepare(
      `SELECT c.*, t.closes_at FROM comments c JOIN transfers t ON t.id = c.transfer_id
       WHERE c.id = ? AND c.status != 'deleted'`,
    )
    .bind(id)
    .first<Comment & { closes_at: number }>();

/** 추천 상위 글(추천 1 이상)은 pinned, 나머지는 최신순. 보이는 글만. */
export async function rollingPaper(db: D1Database, transferId: number) {
  const r = await db
    .prepare(`SELECT * FROM comments WHERE transfer_id = ? AND status = 'visible' ORDER BY created_at DESC, id DESC`)
    .bind(transferId)
    .all<Comment>();
  const pinned = r.results
    .filter((c) => c.recommend_count > 0)
    .sort((a, b) => b.recommend_count - a.recommend_count || a.created_at - b.created_at || a.id - b.id)
    .slice(0, PINNED);
  const ids = new Set(pinned.map((c) => c.id));
  return { pinned, rest: r.results.filter((c) => !ids.has(c.id)) };
}

export async function countMine(db: D1Database, transferId: number, userId: string) {
  const r = await db
    .prepare(`SELECT COUNT(*) AS n FROM comments WHERE transfer_id = ? AND user_id = ? AND status != 'deleted'`)
    .bind(transferId, userId)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

export async function myRecommendations(db: D1Database, transferId: number, userId: string) {
  const r = await db
    .prepare(
      `SELECT r.comment_id FROM recommendations r JOIN comments c ON c.id = r.comment_id
       WHERE c.transfer_id = ? AND r.user_id = ?`,
    )
    .bind(transferId, userId)
    .all<{ comment_id: number }>();
  return new Set(r.results.map((x) => x.comment_id));
}

export async function toggleRecommend(db: D1Database, commentId: number, userId: string) {
  const existing = await db
    .prepare('SELECT 1 FROM recommendations WHERE comment_id = ? AND user_id = ?')
    .bind(commentId, userId)
    .first();
  const change = existing
    ? db.prepare('DELETE FROM recommendations WHERE comment_id = ? AND user_id = ?').bind(commentId, userId)
    : db
        .prepare('INSERT OR IGNORE INTO recommendations (comment_id, user_id, created_at) VALUES (?, ?, ?)')
        .bind(commentId, userId, Date.now());
  await db.batch([
    change,
    db
      .prepare('UPDATE comments SET recommend_count = (SELECT COUNT(*) FROM recommendations WHERE comment_id = ?1) WHERE id = ?1')
      .bind(commentId),
  ]);
  return !existing;
}

export async function addReport(db: D1Database, commentId: number, userId: string, reason: string) {
  await db.batch([
    db
      .prepare('INSERT OR IGNORE INTO reports (comment_id, user_id, reason, created_at) VALUES (?, ?, ?, ?)')
      .bind(commentId, userId, reason, Date.now()),
    db
      .prepare(
        `UPDATE comments SET status = 'hidden' WHERE id = ?1 AND status = 'visible'
         AND (SELECT COUNT(*) FROM reports WHERE comment_id = ?1 AND resolved_at IS NULL) >= ?2`,
      )
      .bind(commentId, REPORT_LIMIT),
  ]);
}

/** 삭제한 글의 본문과 닉네임은 남기지 않는다. */
export function deleteComment(db: D1Database, commentId: number) {
  const now = Date.now();
  return db.batch([
    db.prepare(`UPDATE comments SET status = 'deleted', body = '', nickname = '', updated_at = ? WHERE id = ?`).bind(now, commentId),
    db.prepare('UPDATE reports SET resolved_at = ? WHERE comment_id = ? AND resolved_at IS NULL').bind(now, commentId),
  ]);
}

export function restoreComment(db: D1Database, commentId: number) {
  return db.batch([
    db.prepare(`UPDATE comments SET status = 'visible' WHERE id = ? AND status = 'hidden'`).bind(commentId),
    db.prepare('UPDATE reports SET resolved_at = ? WHERE comment_id = ? AND resolved_at IS NULL').bind(Date.now(), commentId),
  ]);
}

export type ReportedComment = Comment & { open_reports: number; reasons: string | null };

export async function moderationQueue(db: D1Database) {
  const r = await db
    .prepare(
      `SELECT c.*, COUNT(r.user_id) AS open_reports, GROUP_CONCAT(NULLIF(r.reason, ''), ' / ') AS reasons
       FROM comments c LEFT JOIN reports r ON r.comment_id = c.id AND r.resolved_at IS NULL
       WHERE c.status != 'deleted'
       GROUP BY c.id HAVING open_reports > 0 OR c.status = 'hidden'
       ORDER BY open_reports DESC, c.id DESC LIMIT 200`,
    )
    .all<ReportedComment>();
  return r.results;
}
