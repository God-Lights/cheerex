import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { admin } from './admin';
import { api } from './api';
import { ACCOUNT_URL, isAdmin, loginUrl, session } from './auth';
import { archivedCards, getPlayer, getTransfer, myRecommendations, openCards, rollingPaper } from './db';
import type { AppEnv } from './env';
import { idParam } from './forms';
import { Cards, page } from './views/layout';
import { Paper } from './views/paper';

const app = new Hono<AppEnv>();

app.use(
  '*',
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
    xFrameOptions: 'DENY',
    referrerPolicy: 'strict-origin-when-cross-origin',
  }),
);

// gl_session 쿠키는 모든 officialgl.com 하위 도메인에 공유되므로, 쓰기 요청은 Origin 이 이 서비스일 때만 받는다.
app.use('*', async (c, next) => {
  if (!['GET', 'HEAD'].includes(c.req.method) && c.req.header('Origin') !== c.env.APP_ORIGIN) {
    return c.json({ error: '허용되지 않은 요청이에요.' }, 403);
  }
  await next();
});

// 사진은 로그인 확인이 필요 없다. 선수에게 등록된 키만 내보낸다.
app.get('/photos/:key', async (c) => {
  const key = c.req.param('key');
  const known = await c.env.DB.prepare('SELECT 1 FROM players WHERE photo_key = ?').bind(key).first();
  const object = known && (await c.env.PHOTOS.get(key));
  if (!object) return c.text('Not found', 404);
  return c.body(object.body, 200, {
    'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  });
});

app.use('*', session);

app.get('/', async (c) =>
  page(
    c,
    {},
    <>
      <section class="hero">
        <h1>떠나는 선수에게, 마지막 응원을</h1>
        <p>이적 후 5개월 동안 메시지를 남길 수 있고, 모인 응원은 롤링페이퍼로 보관돼요.</p>
      </section>
      <h2>지금 응원할 수 있는 선수</h2>
      <Cards cards={await openCards(c.env.DB)} empty="지금 응원을 받는 선수가 없어요." />
    </>,
  ),
);

app.get('/archive', async (c) => {
  const q = (c.req.query('q') ?? '').trim().slice(0, 20);
  return page(
    c,
    { title: '보관함' },
    <>
      <h1>보관함</h1>
      <form class="search" method="get" action="/archive">
        <input name="q" value={q} maxlength={20} placeholder="선수 이름 또는 팀" />
        <button>검색</button>
      </form>
      <Cards cards={await archivedCards(c.env.DB, q)} empty={q ? '검색 결과가 없어요.' : '아직 보관된 롤링페이퍼가 없어요.'} />
    </>,
  );
});

app.get('/t/:id', async (c) => {
  const transfer = await getTransfer(c.env.DB, idParam(c));
  const player = transfer && (await getPlayer(c.env.DB, transfer.player_id));
  if (!transfer || !player) return c.notFound();
  const user = c.get('user');
  const notes = await rollingPaper(c.env.DB, transfer.id);
  const viewer = user && {
    id: user.id,
    admin: isAdmin(c.env, user),
    recommended: await myRecommendations(c.env.DB, transfer.id, user.id),
  };
  return page(
    c,
    {
      title: `${player.name} 응원 롤링페이퍼`,
      description: `${transfer.from_team} → ${transfer.to_team}. ${player.name} 선수에게 응원을 남겨 주세요.`,
      image: `${c.env.APP_ORIGIN}/photos/${player.photo_key}`,
    },
    <Paper player={player} transfer={transfer} {...notes} viewer={viewer} loginHref={loginUrl(c)} />,
  );
});

app.get('/me', (c) => {
  const user = c.get('user');
  if (!user) {
    return page(c, { title: '내 정보' }, <p class="notice">로그인이 필요해요. <a class="button" href={loginUrl(c)}>GL 로그인</a></p>, 401);
  }
  return page(
    c,
    { title: '내 정보' },
    <>
      <h1>내 정보</h1>
      <dl>
        <dt>닉네임</dt>
        <dd>{user.nickname || user.username}</dd>
        <dt>GL user.id</dt>
        <dd>
          <code>{user.id}</code>
        </dd>
      </dl>
      <p>
        로그아웃은 <a href={ACCOUNT_URL}>GL Account</a> 에서 해요.
      </p>
    </>,
  );
});

app.route('/api', api);
app.route('/admin', admin);

app.notFound((c) => page(c, { title: '없는 페이지' }, <p class="notice">페이지를 찾을 수 없어요.</p>, 404));

export default app;
