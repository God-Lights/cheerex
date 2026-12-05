import { describe, expect, it } from 'vitest';
import { call, env, login, seedTransfer, useMockGl, view } from './helpers';

useMockGl();

const rename = (transfer: number, name: string) =>
  env.DB.prepare('UPDATE players SET name = ? WHERE id = (SELECT player_id FROM transfers WHERE id = ?)').bind(name, transfer).run();
const location = async (path: string) => (await call(path)).headers.get('Location');

describe('선수 이름 주소', () => {
  it('번호 주소는 이름 주소로 보내고 물음표 뒤는 남긴다', async () => {
    const id = await seedTransfer();
    await rename(id, '김선수');
    expect(await location(`/t/${id}?tab=write`)).toBe(`/${encodeURIComponent('김선수')}?tab=write`);
    const html = await (await view(id)).text();
    expect(html).toContain('<h1>김선수</h1>');
    expect(html).toContain(`href="/${encodeURIComponent('김선수')}?tab=write"`);
  });

  it('같은 이름은 나중 이적에 번호를 붙인다', async () => {
    const first = await seedTransfer();
    const second = await seedTransfer();
    await rename(first, '박선수');
    await rename(second, '박선수');
    expect(await location(`/t/${first}`)).toBe(`/${encodeURIComponent('박선수')}`);
    expect(await location(`/t/${second}`)).toBe(`/${encodeURIComponent('박선수')}-2`);
    expect((await call(`/${encodeURIComponent('박선수')}-2`)).status).toBe(200);
  });

  it('기존 경로와 겹치는 이름과 띄어쓰기를 처리한다', async () => {
    const reserved = await seedTransfer();
    const spaced = await seedTransfer();
    await rename(reserved, 'admin');
    await rename(spaced, 'J. D. Kim');
    expect(await location(`/t/${reserved}`)).toBe('/admin-2');
    expect(await location(`/t/${spaced}`)).toBe('/J-D-Kim');
    expect((await call('/admin', { token: login() })).status).toBe(403);
  });

  it('없는 이름과 번호는 404', async () => {
    expect((await call(`/${encodeURIComponent('없는선수')}`)).status).toBe(404);
    expect((await call('/t/999999')).status).toBe(404);
  });
});
