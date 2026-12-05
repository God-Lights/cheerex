import { describe, expect, it, vi } from 'vitest';
import { rollingPaper } from '../src/db';
import { call, env, lastComment, login, post, seedTransfer, useMockGl, view } from './helpers';

useMockGl();

const act = (id: number, action: string, token: string, form: Record<string, string> = {}) =>
  call(`/api/comments/${id}/${action}`, { token, form });

describe('롤링페이퍼', () => {
  it('작성하고 본문은 이스케이프해서 보여준다', async () => {
    const id = await seedTransfer();
    expect((await post(id, login(), '<script>alert(1)</script> 화이팅')).status).toBe(201);
    const html = await (await view(id)).text();
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>alert');
  });

  it('롤링페이퍼와 응원 입력은 탭으로 나뉜다', async () => {
    const id = await seedTransfer();
    const token = login();
    const panel = (html: string, name: string) => new RegExp(`<section[^>]*id="panel-${name}"[^>]*>`).exec(html)![0];
    const paper = await (await view(id, '', { token })).text();
    expect(panel(paper, 'paper')).not.toContain('hidden');
    expect(panel(paper, 'write')).toContain('hidden');
    const write = await (await view(id, '?tab=write', { token })).text();
    expect(panel(write, 'write')).not.toContain('hidden');
    expect(panel(write, 'paper')).toContain('hidden');
    const created = await (await post(id, token)).json<{ redirect: string }>();
    expect(created.redirect).toMatch(/^\/%[0-9A-F%]+(-\d+)?\?new=(\d+)#c\2$/);
    expect((await call(created.redirect)).status).toBe(200);
  });

  it('화면에 이모지를 쓰지 않는다', async () => {
    const id = await seedTransfer();
    await post(id, login());
    const html = await (await view(id, '', { token: login() })).text();
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('고른 쪽지 색을 저장하고 없는 색은 거부한다', async () => {
    const id = await seedTransfer();
    const write = (color: string) => call(`/api/transfers/${id}/comments`, { token: login(), form: { body: '응원', color } });
    expect((await write('3')).status).toBe(201);
    expect(await (await view(id)).text()).toContain('note color3');
    for (const bad of ['5', '-1', 'red']) expect((await write(bad)).status).toBe(400);
  });

  it('1인 3개까지, 삭제하면 다시 쓸 수 있다', async () => {
    const id = await seedTransfer();
    const token = login();
    for (let i = 0; i < 3; i++) expect((await post(id, token)).status).toBe(201);
    expect((await post(id, token)).status).toBe(409);
    const c = await lastComment();
    expect((await act(c.id, 'delete', token)).status).toBe(200);
    expect(await lastComment()).toMatchObject({ status: 'deleted', body: '' });
    expect((await post(id, token)).status).toBe(201);
  });

  it('빈 글, 150자 초과, 개인정보는 거부한다', async () => {
    const id = await seedTransfer();
    const token = login();
    for (const body of ['   ', '가'.repeat(151), '연락해 010-1234-5678']) {
      expect((await post(id, token, body)).status).toBe(400);
    }
  });

  it('남의 글은 수정·삭제할 수 없고 관리자는 삭제할 수 있다', async () => {
    const id = await seedTransfer();
    await post(id, login());
    const c = await lastComment();
    const other = login();
    expect((await act(c.id, 'edit', other, { body: '바꿈' })).status).toBe(403);
    expect((await act(c.id, 'delete', other)).status).toBe(403);
    expect((await act(c.id, 'delete', login('admin-id'))).status).toBe(200);
  });

  it('추천은 1인 1회이고 다시 누르면 취소, 본인 글은 불가', async () => {
    const id = await seedTransfer();
    const author = login();
    await post(id, author);
    const c = await lastComment();
    expect((await act(c.id, 'recommend', author)).status).toBe(403);
    const fan = login();
    await act(c.id, 'recommend', fan);
    expect((await lastComment()).recommend_count).toBe(1);
    await act(c.id, 'recommend', fan);
    expect((await lastComment()).recommend_count).toBe(0);
  });

  it('추천 상위 3개를 위에 고정한다', async () => {
    const id = await seedTransfer();
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) {
      await post(id, login(), `응원 ${i}`);
      ids.push((await lastComment()).id);
    }
    const counts = [1, 4, 0, 3, 2];
    for (const [i, n] of counts.entries()) {
      await env.DB.prepare('UPDATE comments SET recommend_count = ? WHERE id = ?').bind(n, ids[i]).run();
    }
    const { pinned, rest } = await rollingPaper(env.DB, id);
    expect(pinned.map((c) => c.id)).toEqual([ids[1], ids[3], ids[4]]);
    expect(rest.map((c) => c.id)).toEqual([ids[2], ids[0]]);
  });

  it('서로 다른 5명이 신고하면 숨기고, 관리자가 복구한다', async () => {
    const id = await seedTransfer();
    await post(id, login(), '신고 대상 글');
    const c = await lastComment();
    const same = login();
    for (let i = 0; i < 5; i++) await act(c.id, 'report', same);
    expect((await lastComment()).status).toBe('visible');
    for (let i = 0; i < 4; i++) await act(c.id, 'report', login());
    expect((await lastComment()).status).toBe('hidden');
    expect(await (await view(id)).text()).not.toContain('신고 대상 글');
    const admin = login('admin-id');
    expect(await (await call('/admin', { token: admin })).text()).toContain('신고 대상 글');
    await call(`/admin/comments/${c.id}/restore`, { token: admin, method: 'POST' });
    expect((await lastComment()).status).toBe('visible');
  });

  it('마감 후에는 작성·수정·추천이 닫히고 삭제와 신고는 된다', async () => {
    const id = await seedTransfer('2026-09-30');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-03-27T23:59:00+09:00'));
    const author = login();
    expect((await post(id, author)).status).toBe(201);
    const c = await lastComment();
    vi.setSystemTime(new Date('2027-03-28T00:00:00+09:00'));
    const fan = login();
    expect((await post(id, fan)).status).toBe(403);
    expect((await act(c.id, 'edit', author, { body: '수정' })).status).toBe(403);
    expect((await act(c.id, 'recommend', fan)).status).toBe(403);
    expect(await (await view(id)).text()).toContain('보관됨');
    expect(await (await call('/archive?q=홍길')).text()).toContain(`href="${(await call(`/t/${id}`)).headers.get('Location')}"`);
    expect((await act(c.id, 'report', fan)).status).toBe(200);
    expect((await act(c.id, 'delete', author)).status).toBe(200);
  });

  it('속도 제한에 걸리면 429', async () => {
    const limit = { limit: async () => ({ success: false }) };
    const id = await seedTransfer();
    const res = await call(`/api/transfers/${id}/comments`, { token: login(), form: { body: '응원' } }, { WRITE_LIMIT: limit });
    expect(res.status).toBe(429);
  });
});
