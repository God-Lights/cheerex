import { describe, expect, it } from 'vitest';
import { call, env, login, useMockGl } from './helpers';

useMockGl();

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const photo = (bytes: Uint8Array = PNG) => new File([bytes], 'p.png', { type: 'image/png' });
const register = (token: string, file: File) => call('/admin/players', { token, form: { name: '김선수', sport: '야구', photo: file } });

describe('관리자', () => {
  it('관리자가 아니면 거부한다', async () => {
    const fan = login();
    expect((await call('/admin', { token: fan })).status).toBe(403);
    expect((await register(fan, photo())).status).toBe(403);
    expect((await register('', photo())).status).toBe(401);
  });

  it('ADMIN_USER_IDS 가 없으면 아무도 관리자가 아니다', async () => {
    expect((await call('/admin', { token: login('admin-id') }, { ADMIN_USER_IDS: undefined })).status).toBe(403);
  });

  it('선수와 이적을 등록하면 롤링페이퍼와 사진이 열린다', async () => {
    const admin = login('admin-id');
    const created = await register(admin, photo());
    expect(created.status).toBe(201);
    const { redirect } = await created.json<{ redirect: string }>();
    const res = await call(`${redirect}/transfers`, {
      token: admin,
      form: { from_team: 'A팀', to_team: 'B팀', type: '트레이드', transfer_date: '2099-01-15' },
    });
    expect(res.status).toBe(201);
    const paper = (await res.json<{ redirect: string }>()).redirect;
    const html = await (await call(paper)).text();
    expect(html).toContain('김선수');
    const src = /\/photos\/[\w-]+\.png/.exec(html)![0];
    const image = await call(src);
    expect(image.headers.get('Content-Type')).toBe('image/png');
    expect(image.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(PNG);
    expect((await call(redirect, { token: admin })).status).toBe(200);
  });

  it('이미지가 아닌 파일, 5MB 초과, 사진 없는 등록은 거부한다', async () => {
    const admin = login('admin-id');
    expect((await register(admin, photo(new TextEncoder().encode('<svg onload=alert(1)>')))).status).toBe(400);
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG);
    expect((await register(admin, photo(big))).status).toBe(400);
    expect((await call('/admin/players', { token: admin, form: { name: '김선수' } })).status).toBe(400);
  });

  it('등록되지 않은 사진 키는 내보내지 않는다', async () => {
    await env.PHOTOS.put('orphan.png', PNG);
    expect((await call('/photos/orphan.png')).status).toBe(404);
  });
});
