import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { isAdmin } from './auth';
import { addReport, COMMENTS_PER_USER, NOTE_COLORS, deleteComment, getComment, getTransfer, toggleRecommend } from './db';
import type { AppEnv } from './env';
import { blockReason, BODY_MAX } from './filter';
import { fail, formData, idParam, text } from './forms';
import { isOpen } from './period';
import { transferPath } from './slug';

export const api = new Hono<AppEnv>();

const CLOSED = '응원 기간이 끝나서 바꿀 수 없어요.';
const MISSING = '메시지를 찾을 수 없어요.';

api.use('*', bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: '내용이 너무 커요.' }, 413) }));

// 비로그인은 401 JSON. GL 로그인 페이지로 보내지 않는다.
api.use('*', async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: '로그인이 필요해요.' }, 401);
  if (c.env.WRITE_LIMIT) {
    const { success } = await c.env.WRITE_LIMIT.limit({ key: user.id });
    if (!success) return c.json({ error: '잠시 후에 다시 시도해 주세요.' }, 429);
  }
  await next();
});

function checkBody(body: string) {
  if (!body) return '내용을 적어 주세요.';
  if ([...body].length > BODY_MAX) return `${BODY_MAX}자까지 쓸 수 있어요.`;
  return blockReason(body);
}

api.post('/transfers/:id/comments', async (c) => {
  const transfer = await getTransfer(c.env.DB, idParam(c));
  if (!transfer) return fail(c, '롤링페이퍼를 찾을 수 없어요.', 404);
  if (!isOpen(transfer.closes_at)) return fail(c, CLOSED, 403);
  const form = await formData(c);
  const body = text(form, 'body');
  const problem = checkBody(body);
  if (problem) return fail(c, problem);
  const color = Number(text(form, 'color') || 0);
  if (!Number.isInteger(color) || color < 0 || color >= NOTE_COLORS.length) return fail(c, '쪽지 색을 다시 골라 주세요.');
  const user = c.get('user')!;
  const now = Date.now();
  // 개수 확인과 저장을 한 문장으로 해서 동시 요청으로 한도를 넘지 못하게 한다.
  const r = await c.env.DB.prepare(
    `INSERT INTO comments (transfer_id, user_id, nickname, body, created_at, updated_at, color)
     SELECT ?1, ?2, ?3, ?4, ?5, ?5, ?7
     WHERE (SELECT COUNT(*) FROM comments WHERE transfer_id = ?1 AND user_id = ?2 AND status != 'deleted') < ?6`,
  )
    .bind(transfer.id, user.id, user.nickname || user.username, body, now, COMMENTS_PER_USER, color)
    .run();
  if (!r.meta.changes) return fail(c, `한 롤링페이퍼에는 ${COMMENTS_PER_USER}개까지 남길 수 있어요.`, 409);
  const id = r.meta.last_row_id;
  return c.json({ ok: true, redirect: `${await transferPath(c.env.DB, transfer.id)}?new=${id}#c${id}` }, 201);
});

api.post('/comments/:id/edit', async (c) => {
  const comment = await getComment(c.env.DB, idParam(c));
  if (!comment) return fail(c, MISSING, 404);
  if (comment.user_id !== c.get('user')!.id) return fail(c, '본인 글만 수정할 수 있어요.', 403);
  if (!isOpen(comment.closes_at)) return fail(c, CLOSED, 403);
  if (comment.status !== 'visible') return fail(c, '숨겨진 글은 수정할 수 없어요.', 403);
  const body = text(await formData(c), 'body');
  const problem = checkBody(body);
  if (problem) return fail(c, problem);
  await c.env.DB.prepare('UPDATE comments SET body = ?, updated_at = ? WHERE id = ?').bind(body, Date.now(), comment.id).run();
  return c.json({ ok: true });
});

// 삭제는 마감 후에도 가능하다.
api.post('/comments/:id/delete', async (c) => {
  const comment = await getComment(c.env.DB, idParam(c));
  if (!comment) return fail(c, MISSING, 404);
  const user = c.get('user')!;
  if (comment.user_id !== user.id && !isAdmin(c.env, user)) return fail(c, '삭제할 수 없어요.', 403);
  await deleteComment(c.env.DB, comment.id);
  return c.json({ ok: true });
});

api.post('/comments/:id/recommend', async (c) => {
  const comment = await getComment(c.env.DB, idParam(c));
  if (!comment || comment.status !== 'visible') return fail(c, MISSING, 404);
  if (!isOpen(comment.closes_at)) return fail(c, CLOSED, 403);
  const user = c.get('user')!;
  if (comment.user_id === user.id) return fail(c, '본인 글은 추천할 수 없어요.', 403);
  const recommended = await toggleRecommend(c.env.DB, comment.id, user.id);
  return c.json({ ok: true, recommended });
});

api.post('/comments/:id/report', async (c) => {
  const comment = await getComment(c.env.DB, idParam(c));
  if (!comment) return fail(c, MISSING, 404);
  const user = c.get('user')!;
  if (comment.user_id === user.id) return fail(c, '본인 글은 신고할 수 없어요.', 403);
  const reason = text(await formData(c), 'reason').slice(0, 200);
  await addReport(c.env.DB, comment.id, user.id, reason);
  return c.json({ ok: true });
});
