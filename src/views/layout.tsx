import type { Context } from 'hono';
import type { Child } from 'hono/jsx';
import { isAdmin, loginUrl } from '../auth';
import type { Card } from '../db';
import type { AppEnv } from '../env';
import { dDay, isOpen, kstDate } from '../period';

const isCurrent = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

type Meta = { title?: string; description?: string; image?: string };

export function page(c: Context<AppEnv>, meta: Meta, body: Child, status: 200 | 401 | 403 | 404 = 200) {
  const user = c.get('user');
  const title = meta.title ? `${meta.title} | Cheer To My Ex` : 'Cheer To My Ex';
  const description = meta.description ?? '팀을 옮긴 선수에게 남기는 응원 롤링페이퍼';
  c.header('Cache-Control', 'private, no-store');
  const { pathname: path } = new URL(c.req.url);
  const menu = [
    ['/', '응원 중'],
    ['/archive', '보관함'],
    ['/me', '내 정보'],
    ...(isAdmin(c.env, user) ? [['/admin', '관리']] : []),
  ];
  return c.html(
    <html lang="ko">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#0f4c3a" />
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        {meta.image && <meta property="og:image" content={meta.image} />}
        <link rel="stylesheet" href="/style.css" />
        <script src="/app.js" defer></script>
      </head>
      <body>
        <header class="top">
          <a class="logo" href="/">Cheer To My Ex</a>
          {user ? (
            <a class="account" href="/me">
              {user.nickname || user.username}
            </a>
          ) : (
            <a class="button small" href={loginUrl(c)}>
              GL 로그인
            </a>
          )}
        </header>
        <nav class="menu" aria-label="주 메뉴">
          {menu.map(([href, label]) => (
            <a href={href} aria-current={isCurrent(path, href) ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <main>{body}</main>
        <footer>응원이 기본이에요. 개인정보와 심한 비방은 올릴 수 없어요.</footer>
        <p id="toast" role="status" hidden></p>
      </body>
    </html>,
    status,
  );
}

export function Cards({ cards, empty }: { cards: Card[]; empty: string }) {
  if (!cards.length) return <p class="empty">{empty}</p>;
  return (
    <ul class="cards">
      {cards.map((card) => (
        <li>
          <a href={`/t/${card.id}`}>
            <div class="photo">
              <img src={`/photos/${card.photo_key}`} alt="" loading="lazy" />
              <span class="badge">{isOpen(card.closes_at) ? dDay(card.closes_at) : '보관'}</span>
            </div>
            <strong>{card.name}</strong>
            <span class="move">
              <span>{card.from_team}</span>
              <span>
                → <b>{card.to_team}</b>
              </span>
            </span>
            <small>
              {isOpen(card.closes_at) ? `응원 ${card.messages}개` : `${kstDate(card.closes_at)} 마감, 응원 ${card.messages}개`}
            </small>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Tabs({ label, active, tabs }: { label: string; active: string; tabs: { id: string; name: string; href: string }[] }) {
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <a role="tab" id={`tab-${t.id}`} href={t.href} aria-controls={`panel-${t.id}`} aria-selected={t.id === active ? 'true' : 'false'}>
          {t.name}
        </a>
      ))}
    </div>
  );
}

export function Panel({ id, active, children }: { id: string; active: string; children?: Child }) {
  return (
    <section class="panel" role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={id !== active}>
      {children}
    </section>
  );
}
