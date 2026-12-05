import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { admin } from './admin';
import { api } from './api';
import { ACCOUNT_URL, isAdmin, loginUrl, session } from './auth';
import { archivedCards, COMMENTS_PER_USER, countMine, getPlayer, getTransfer, myRecommendations, openCards, rollingPaper } from './db';
import type { AppEnv } from './env';
import { idParam } from './forms';
import { slugPath, transferPath, transferSlugs } from './slug';
import { Cards, page } from './views/layout';
import { matchupClass } from './teams';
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
      imgSrc: ["'self'", 'blob:'],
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
        <h1>
          GOOD BYE,
          <br />
          AND WELCOME
        </h1>
        <p>다음 개막일까지 남긴 응원이 한 장의 롤링페이퍼로 보관돼요.</p>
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

// 예전 숫자 주소는 이름 주소로 보낸다. 이름이 바뀔 수 있어 영구 이동(301)은 쓰지 않는다.
app.get('/t/:id', async (c) => {
  const transfer = await getTransfer(c.env.DB, idParam(c));
  if (!transfer) return c.notFound();
  return c.redirect((await transferPath(c.env.DB, transfer.id)) + new URL(c.req.url).search, 302);
});

app.get('/me', (c) => {
  const user = c.get('user');
  if (!user) {
    return page(c, { title: '내 정보' }, <div class="notice center"><p>로그인이 필요해요.</p><a class="button" href={loginUrl(c)}>GL 로그인</a></div>, 401);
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
      <a class="button outline wide" href={ACCOUNT_URL}>
        GL Account에서 계정 관리와 로그아웃
      </a>
    </>,
  );
});

app.route('/api', api);
app.route('/admin', admin);

// 롤링페이퍼. 주소가 선수 이름이라 다른 경로를 모두 등록한 뒤에 둔다.
app.get('/:slug', async (c, next) => {
  const wanted = c.req.param('slug').normalize('NFC');
  const found = [...(await transferSlugs(c.env.DB))].find(([, slug]) => slug === wanted);
  if (!found) return next();
  const path = slugPath(wanted);
  const transfer = await getTransfer(c.env.DB, found[0]);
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
      bodyClass: matchupClass(transfer.from_team, transfer.to_team),
    },
    <Paper
      path={path}
      player={player}
      transfer={transfer}
      {...notes}
      viewer={viewer}
      tab={c.req.query('tab') === 'write' ? 'write' : 'paper'}
      remaining={user ? COMMENTS_PER_USER - (await countMine(c.env.DB, transfer.id, user.id)) : 0}
      loginHref={loginUrl(c, `${path}?tab=write`)}
    />,
  );
});

app.notFound((c) => page(c, { title: '없는 페이지' }, <p class="notice">페이지를 찾을 수 없어요.</p>, 404));

export default app;
