import { env as testEnv } from 'cloudflare:test';
import { afterEach, beforeEach, vi } from 'vitest';
import { clearSessionCache } from '../src/auth';
import type { Env, User } from '../src/env';
import app from '../src/index';
import { recomputeDeadlines } from '../src/db';
import { kstDate, NO_DEADLINE } from '../src/period';

export const ORIGIN = 'https://cheerex.officialgl.com';
export const env = testEnv as unknown as Env;

/** GL Account 흉내: 토큰 → 사용자. 목록에 없는 토큰은 401. */
export const sessions = new Map<string, User>();

export const gl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  if (String(input) !== 'https://account.officialgl.com/api/internal/verify-session') throw new Error(`unexpected fetch ${input}`);
  const { token } = JSON.parse(String(init?.body));
  const user = sessions.get(token);
  return user ? Response.json({ user }) : new Response(null, { status: 401 });
});

export function useMockGl() {
  beforeEach(() => {
    sessions.clear();
    clearSessionCache();
    gl.mockClear();
    vi.stubGlobal('fetch', gl);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
}

/** 로그인한 사용자의 토큰을 만든다. 속도 제한이 섞이지 않게 id 는 매번 다르다. */
export function login(id: string = crypto.randomUUID(), nickname = '팬') {
  const token = `token-${id}`;
  sessions.set(token, { id, email: 'fan@example.com', username: 'fan', nickname, emailVerified: true });
  return token;
}

type Options = { token?: string; form?: Record<string, string | Blob>; method?: string; origin?: string | null };

export async function call(path: string, o: Options = {}, bindings: Partial<Env> = {}) {
  const headers = new Headers();
  if (o.token) headers.set('Cookie', `gl_session=${o.token}`);
  const method = o.method ?? (o.form ? 'POST' : 'GET');
  const origin = o.origin === undefined ? ORIGIN : o.origin;
  if (method !== 'GET' && origin) headers.set('Origin', origin);
  let body: FormData | undefined;
  if (o.form) {
    body = new FormData();
    for (const [k, v] of Object.entries(o.form)) body.append(k, v);
  }
  return app.request(ORIGIN + path, { method, headers, body }, { ...env, ...bindings });
}

/** 날짜를 주지 않으면 마감 없는 이적을 만든다. 날짜를 주면 개막일 규칙으로 마감을 계산한다. */
export async function seedTransfer(date?: string) {
  const transferDate = date ?? kstDate(Date.now());
  const now = Date.now();
  const key = `${crypto.randomUUID()}.png`;
  const player = await env.DB.prepare(
    'INSERT INTO players (name, photo_key, created_at, updated_at) VALUES (?, ?, ?, ?)',
  ).bind('홍길동', key, now, now).run();
  const t = await env.DB.prepare(
    `INSERT INTO transfers (player_id, from_team, to_team, type, transfer_date, closes_at, created_at)
     VALUES (?, '이전팀', '새팀', 'FA', ?, ?, ?)`,
  ).bind(player.meta.last_row_id, transferDate, NO_DEADLINE, now).run();
  if (date) await recomputeDeadlines(env.DB).run();
  return t.meta.last_row_id;
}

/** 번호 주소로 들어가 선수 이름 주소의 화면을 받는다. */
export async function view(transfer: number, query = '', o: Options = {}) {
  const moved = await call(`/t/${transfer}${query}`, o);
  return call(moved.headers.get('Location')!, o);
}

export async function post(transfer: number, token: string, body = '새 팀에서도 응원해요!') {
  return call(`/api/transfers/${transfer}/comments`, { token, form: { body } });
}

export async function lastComment() {
  return (await env.DB.prepare('SELECT * FROM comments ORDER BY id DESC LIMIT 1').first<{ id: number; status: string; recommend_count: number; body: string }>())!;
}
