import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { isAdmin, loginUrl } from './auth';
import { getPlayer, getTransfer, moderationQueue, openingDays, recomputeDeadlines, restoreComment, type Player, type Transfer } from './db';
import type { AppEnv } from './env';
import { fail, formData, idParam, text } from './forms';
import { parseDate } from './period';
import { PHOTO_MAX, sniffImage } from './photo';
import { OTHER_TEAM } from './teams';
import { AdminHome, AdminPlayer, TRANSFER_TYPES } from './views/admin';
import { page } from './views/layout';
import { transferPath } from './slug';

export const admin = new Hono<AppEnv>();

admin.use('*', async (c, next) => {
  const user = c.get('user');
  const read = c.req.method === 'GET' || c.req.method === 'HEAD';
  if (!user) {
    if (!read) return fail(c, '로그인이 필요해요.', 401);
    return page(c, { title: '로그인' }, <div class="notice center"><p>관리자 로그인이 필요해요.</p><a class="button" href={loginUrl(c)}>GL 로그인</a></div>, 401);
  }
  if (!isAdmin(c.env, user)) {
    if (!read) return fail(c, '관리자만 할 수 있어요.', 403);
    return page(c, { title: '권한 없음' }, <p class="notice">관리자만 볼 수 있어요.</p>, 403);
  }
  await next();
});

// 권한 확인 뒤에 본문을 읽는다.
admin.use('*', bodyLimit({ maxSize: PHOTO_MAX + 64 * 1024, onError: (c) => c.json({ error: '파일이 너무 커요. (5MB 이하)' }, 413) }));

type PlayerInput = Omit<Player, 'id' | 'photo_key'>;

function readPlayer(form: FormData): PlayerInput | string {
  const player = {
    name: text(form, 'name'),
    sport: text(form, 'sport') || '야구',
    position: text(form, 'position'),
    back_number: text(form, 'back_number'),
    bats_throws: text(form, 'bats_throws'),
    birth_date: text(form, 'birth_date'),
    bio: text(form, 'bio'),
    photo_credit: text(form, 'photo_credit'),
  };
  const limits: Record<keyof PlayerInput, number> = {
    name: 40, sport: 20, position: 20, back_number: 4, bats_throws: 20, birth_date: 10, bio: 1000, photo_credit: 100,
  };
  if (!player.name) return '선수 이름을 적어 주세요.';
  for (const [key, max] of Object.entries(limits)) {
    if (player[key as keyof PlayerInput].length > max) return '입력이 너무 길어요.';
  }
  if (player.birth_date && !parseDate(player.birth_date)) return '생년월일 형식이 잘못됐어요.';
  return player;
}

type Upload = { key: string; bytes: Uint8Array; type: string };

async function readPhoto(form: FormData): Promise<Upload | string | null> {
  const file = form.get('photo') as File | string | null;
  if (!file || typeof file === 'string' || !file.size) return null;
  if (file.size > PHOTO_MAX) return '사진은 5MB 이하여야 해요.';
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return 'JPG, PNG, WebP 사진만 올릴 수 있어요.';
  return { key: `${crypto.randomUUID()}.${kind.ext}`, bytes, type: kind.type };
}

const putPhoto = (bucket: R2Bucket, u: Upload) => bucket.put(u.key, u.bytes, { httpMetadata: { contentType: u.type } });

admin.get('/', async (c) => {
  const players = await c.env.DB.prepare('SELECT id, name, sport FROM players ORDER BY id DESC').all<Player>();
  const tab = c.req.query('tab');
  return page(
    c,
    { title: '관리' },
    <AdminHome
      players={players.results}
      reports={await moderationQueue(c.env.DB)}
      openings={await openingDays(c.env.DB)}
      tab={tab === 'players' || tab === 'reports' || tab === 'openings' ? tab : 'new'}
    />,
  );
});

admin.get('/players/:id', async (c) => {
  const player = await getPlayer(c.env.DB, idParam(c));
  if (!player) return c.notFound();
  const transfers = await c.env.DB.prepare(
    `SELECT t.*, (SELECT COUNT(*) FROM comments m WHERE m.transfer_id = t.id AND m.status = 'visible') AS messages
     FROM transfers t WHERE player_id = ? ORDER BY transfer_date DESC, id DESC`,
  )
    .bind(player.id)
    .all<Transfer & { messages: number }>();
  return page(c, { title: player.name }, <AdminPlayer player={player} transfers={transfers.results} />);
});

admin.post('/players', async (c) => {
  const form = await formData(c);
  const player = readPlayer(form);
  if (typeof player === 'string') return fail(c, player);
  const t = readTransfer(form);
  if (typeof t === 'string') return fail(c, t);
  const photo = await readPhoto(form);
  if (!photo) return fail(c, '선수 사진을 올려 주세요.');
  if (typeof photo === 'string') return fail(c, photo);
  await putPhoto(c.env.PHOTOS, photo);
  const now = Date.now();
  // 선수와 첫 이적을 한 트랜잭션으로 저장한다.
  const [, r] = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO players (name, sport, position, back_number, bats_throws, birth_date, bio, photo_credit, photo_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(player.name, player.sport, player.position, player.back_number, player.bats_throws, player.birth_date, player.bio, player.photo_credit, photo.key, now, now),
    c.env.DB.prepare(
      `INSERT INTO transfers (player_id, from_team, to_team, type, transfer_date, contract, closes_at, created_at)
       SELECT id, ?, ?, ?, ?, ?, 0, ? FROM players WHERE photo_key = ?`,
    ).bind(t.from_team, t.to_team, t.type, t.transfer_date, t.contract, now, photo.key),
    recomputeDeadlines(c.env.DB),
  ]);
  return c.json({ ok: true, redirect: await transferPath(c.env.DB, r.meta.last_row_id) }, 201);
});

admin.post('/players/:id', async (c) => {
  const current = await getPlayer(c.env.DB, idParam(c));
  if (!current) return fail(c, '선수를 찾을 수 없어요.', 404);
  const form = await formData(c);
  const player = readPlayer(form);
  if (typeof player === 'string') return fail(c, player);
  const photo = await readPhoto(form);
  if (typeof photo === 'string') return fail(c, photo);
  if (photo) await putPhoto(c.env.PHOTOS, photo);
  await c.env.DB.prepare(
    `UPDATE players SET name = ?, sport = ?, position = ?, back_number = ?, bats_throws = ?, birth_date = ?, bio = ?,
     photo_credit = ?, photo_key = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(player.name, player.sport, player.position, player.back_number, player.bats_throws, player.birth_date, player.bio, player.photo_credit, photo?.key ?? current.photo_key, Date.now(), current.id)
    .run();
  if (photo) await c.env.PHOTOS.delete(current.photo_key);
  return c.json({ ok: true });
});

function readTeam(form: FormData, name: string) {
  const picked = text(form, name);
  return picked === OTHER_TEAM ? text(form, `${name}_other`) : picked;
}

function readTransfer(form: FormData) {
  const t = {
    from_team: readTeam(form, 'from_team'),
    to_team: readTeam(form, 'to_team'),
    type: text(form, 'type'),
    transfer_date: text(form, 'transfer_date'),
    contract: text(form, 'contract'),
  };
  if (!t.from_team || !t.to_team || t.from_team.length > 40 || t.to_team.length > 40) return '팀 이름을 확인해 주세요.';
  if (!TRANSFER_TYPES.includes(t.type)) return '이적 유형을 골라 주세요.';
  if (!parseDate(t.transfer_date)) return '이적일을 확인해 주세요.';
  if (t.contract.length > 40) return '계약 정보는 40자까지 쓸 수 있어요.';
  return t;
}

admin.post('/players/:id/transfers', async (c) => {
  const player = await getPlayer(c.env.DB, idParam(c));
  if (!player) return fail(c, '선수를 찾을 수 없어요.', 404);
  const t = readTransfer(await formData(c));
  if (typeof t === 'string') return fail(c, t);
  const [r] = await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO transfers (player_id, from_team, to_team, type, transfer_date, contract, closes_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
    ).bind(player.id, t.from_team, t.to_team, t.type, t.transfer_date, t.contract, Date.now()),
    recomputeDeadlines(c.env.DB),
  ]);
  return c.json({ ok: true, redirect: await transferPath(c.env.DB, r.meta.last_row_id) }, 201);
});

admin.post('/transfers/:id', async (c) => {
  const current = await getTransfer(c.env.DB, idParam(c));
  if (!current) return fail(c, '이적 정보를 찾을 수 없어요.', 404);
  const t = readTransfer(await formData(c));
  if (typeof t === 'string') return fail(c, t);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE transfers SET from_team = ?, to_team = ?, type = ?, transfer_date = ?, contract = ? WHERE id = ?').bind(
      t.from_team, t.to_team, t.type, t.transfer_date, t.contract, current.id,
    ),
    recomputeDeadlines(c.env.DB),
  ]);
  return c.json({ ok: true });
});

admin.post('/openings', async (c) => {
  const date = text(await formData(c), 'date');
  if (!parseDate(date)) return fail(c, '개막일을 확인해 주세요.');
  await c.env.DB.batch([c.env.DB.prepare('INSERT OR IGNORE INTO openings (date) VALUES (?)').bind(date), recomputeDeadlines(c.env.DB)]);
  return c.json({ ok: true });
});

admin.post('/openings/delete', async (c) => {
  const date = text(await formData(c), 'date');
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM openings WHERE date = ?').bind(date), recomputeDeadlines(c.env.DB)]);
  return c.json({ ok: true });
});

admin.post('/comments/:id/restore', async (c) => {
  await restoreComment(c.env.DB, idParam(c));
  return c.json({ ok: true });
});

admin.post('/comments/:id/hide', async (c) => {
  await c.env.DB.prepare(`UPDATE comments SET status = 'hidden' WHERE id = ? AND status = 'visible'`).bind(idParam(c)).run();
  return c.json({ ok: true });
});
