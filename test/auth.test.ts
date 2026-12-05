import { describe, expect, it, vi } from 'vitest';
import { call, gl, login, ORIGIN, post, seedTransfer, sessions, useMockGl } from './helpers';

useMockGl();

const loginHref = (path: string) => `https://account.officialgl.com/?return=${encodeURIComponent(ORIGIN + path)}`;

describe('GL Account 로그인 (쿠키 방식)', () => {
  it('비로그인이어도 자동 이동 없이 로그인 버튼을 보여준다', async () => {
    const id = await seedTransfer();
    const paper = (await call(`/t/${id}`)).headers.get('Location')!;
    for (const path of ['/', '/archive', paper]) {
      const res = await call(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('Location')).toBeNull();
      expect(await res.text()).toContain(loginHref(path));
    }
    for (const path of ['/me', '/admin']) {
      const res = await call(path);
      expect(res.status).toBe(401);
      expect(res.headers.get('Location')).toBeNull();
      expect(await res.text()).toContain(loginHref(path));
    }
    expect(gl).not.toHaveBeenCalled();
  });

  it('비로그인 API 요청은 401 JSON 이다', async () => {
    const res = await post(await seedTransfer(), '');
    expect(res.status).toBe(401);
    expect(res.headers.get('Location')).toBeNull();
    expect(await res.json()).toHaveProperty('error');
  });

  it('다른 Origin 의 쓰기 요청은 거부한다', async () => {
    const id = await seedTransfer();
    const token = login();
    for (const origin of ['https://evil.officialgl.com', null]) {
      const res = await call(`/api/transfers/${id}/comments`, { token, origin, form: { body: '안녕' } });
      expect(res.status).toBe(403);
    }
  });

  it('verify 가 401 이면 비로그인으로 본다', async () => {
    const res = await call('/me', { token: 'expired' });
    expect(res.status).toBe(401);
    expect(res.headers.get('Location')).toBeNull();
    expect((await post(await seedTransfer(), 'expired')).status).toBe(401);
  });

  it('GL 호출이 실패해도 비로그인 화면을 보여준다', async () => {
    gl.mockRejectedValueOnce(new Error('network'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call('/', { token: login() });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('GL 로그인');
  });

  it('verify 가 성공하면 사용자를 인식하고 30초 동안은 다시 묻지 않는다', async () => {
    const token = login('11111111-aaaa', '야구팬');
    const first = await call('/me', { token });
    expect(first.status).toBe(200);
    const html = await first.text();
    expect(html).toContain('11111111-aaaa');
    expect(html).toContain('야구팬');
    expect(html).not.toContain(token);
    await call('/me', { token });
    expect(gl).toHaveBeenCalledTimes(1);
    const init = gl.mock.calls[0][1]!;
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-service-key');
  });

  it('GL 에서 로그아웃하면 캐시 만료 후 쓰기를 거부한다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const id = await seedTransfer();
    const token = login();
    expect((await post(id, token)).status).toBe(201);
    sessions.delete(token);
    vi.setSystemTime(Date.now() + 31_000);
    expect((await post(id, token)).status).toBe(401);
  });

  it('localhost 가 아니면 DEV_USER_ID 를 무시한다', async () => {
    expect((await call('/me', {}, { DEV_USER_ID: 'dev' })).status).toBe(401);
    expect((await call('/me', {}, { DEV_USER_ID: 'dev', APP_ORIGIN: 'http://localhost:8787' })).status).toBe(401);
  });
});
