import { describe, expect, it } from 'vitest';
import { call, env, login, useMockGl } from './helpers';

useMockGl();

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const photo = (bytes: Uint8Array = PNG) => new File([bytes], 'p.png', { type: 'image/png' });
const transfer = { from_team: 'C팀', to_team: 'A팀', type: 'FA', transfer_date: '2098-12-01' };
const register = (token: string, file: File, extra: Record<string, string> = {}) =>
  call('/admin/players', { token, form: { name: '김선수', sport: '야구', ...transfer, ...extra, photo: file } });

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
    const first = (await created.json<{ redirect: string }>()).redirect;
    expect(await (await call(first)).text()).toContain('2098-12-01');
    const row = await env.DB.prepare('SELECT player_id FROM transfers WHERE id = ?').bind(Number(first.slice(3))).first<{ player_id: number }>();
    const redirect = `/admin/players/${row!.player_id}`;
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
    expect((await call('/admin/players', { token: admin, form: { name: '김선수', ...transfer } })).status).toBe(400);
  });

  it('이적일이 없거나 잘못되면 선수도 저장하지 않는다', async () => {
    const admin = login('admin-id');
    const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM players').first<{ n: number }>();
    for (const transfer_date of ['', '2026-02-30']) {
      expect((await register(admin, photo(), { transfer_date })).status).toBe(400);
    }
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM players').first()).toEqual(before);
  });

  it('전 구단과 현 구단을 각자의 색으로 나눠 보여주고, 기타는 직접 입력한 이름을 쓴다', async () => {
    const admin = login('admin-id');
    const res = await register(admin, photo(), { from_team: '삼성 라이온즈', to_team: '__other', to_team_other: '요미우리 자이언츠' });
    expect(res.status).toBe(201);
    const html = await (await call((await res.json<{ redirect: string }>()).redirect)).text();
    expect(html).toMatch(/team team-samsung"><small>전 구단<\/small><b>삼성 라이온즈/);
    expect(html).toMatch(/team team-other"><small>현 구단<\/small><b>요미우리 자이언츠/);
    expect((await register(admin, photo(), { to_team: '__other' })).status).toBe(400);
    expect((await register(admin, photo(), { to_team: '' })).status).toBe(400);
  });

  it('등록되지 않은 사진 키는 내보내지 않는다', async () => {
    await env.PHOTOS.put('orphan.png', PNG);
    expect((await call('/photos/orphan.png')).status).toBe(404);
  });
});
