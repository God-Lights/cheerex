import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv, Env, User } from './env';

const GL_ORIGIN = 'https://account.officialgl.com';
const CACHE_MS = 30_000;
const CACHE_MAX = 1000;

// 토큰 원문 대신 SHA-256 해시를 키로 쓴다. 성공한 결과만 담는다.
const cache = new Map<string, { user: User; until: number }>();

export function clearSessionCache() {
  cache.clear();
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function verify(token: string, env: Env): Promise<User | null> {
  const key = await sha256(token);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.user;
  cache.delete(key);

  let user: User;
  try {
    const res = await fetch(`${GL_ORIGIN}/api/internal/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GL_ACCOUNT_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      // 401 은 정상적인 비로그인. 그 밖의 상태는 설정 문제일 수 있어 상태 코드만 남긴다.
      if (res.status !== 401) console.error(`verify-session failed: ${res.status}`);
      return null;
    }
    const data = await res.json<{ user?: User }>();
    if (!data.user?.id) return null;
    user = data.user;
  } catch {
    console.error('verify-session request failed');
    return null;
  }

  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(key, { user, until: Date.now() + CACHE_MS });
  return user;
}

const isLocal = (url: string) => ['localhost', '127.0.0.1'].includes(new URL(url).hostname);

export const session: MiddlewareHandler<AppEnv> = async (c, next) => {
  let user: User | null = null;
  if (c.env.DEV_USER_ID && isLocal(c.env.APP_ORIGIN) && isLocal(c.req.url)) {
    user = { id: c.env.DEV_USER_ID, email: '', username: 'dev', nickname: '로컬개발자', emailVerified: false };
  } else {
    const token = getCookie(c, 'gl_session');
    if (token) user = await verify(token, c.env);
  }
  c.set('user', user);
  await next();
};

export function isAdmin(env: Env, user: User | null) {
  if (!user) return false;
  return (env.ADMIN_USER_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(user.id);
}

/** 로그인 버튼의 주소. 돌아올 주소는 요청의 Host 가 아니라 APP_ORIGIN 기준으로 만든다. */
export function loginUrl(c: Context<AppEnv>, path?: string) {
  const { pathname, search } = new URL(c.req.url);
  const back = c.env.APP_ORIGIN + (path ?? pathname + search);
  return `${GL_ORIGIN}/?return=${encodeURIComponent(back)}`;
}

export const ACCOUNT_URL = `${GL_ORIGIN}/`;
