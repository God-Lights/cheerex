import type { Context } from 'hono';
import type { Child } from 'hono/jsx';
import { ACCOUNT_URL, isAdmin, loginUrl } from '../auth';
import type { Card } from '../db';
import type { AppEnv } from '../env';
import { dDay, isOpen, kstDate } from '../period';

type Meta = { title?: string; description?: string; image?: string };

export function page(c: Context<AppEnv>, meta: Meta, body: Child, status: 200 | 401 | 403 | 404 = 200) {
  const user = c.get('user');
  const title = meta.title ? `${meta.title} | Cheer To My Ex` : 'Cheer To My Ex';
  const description = meta.description ?? '팀을 옮긴 선수에게 남기는 응원 롤링페이퍼';
  c.header('Cache-Control', 'private, no-store');
  return c.html(
    <html lang="ko">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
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
          <nav>
            <a href="/">응원 중</a>
            <a href="/archive">보관함</a>
            {isAdmin(c.env, user) && <a href="/admin">관리</a>}
            {user ? (
              <>
                <a href="/me">{user.nickname || user.username}</a>
                <a href={ACCOUNT_URL}>계정·로그아웃</a>
              </>
            ) : (
              <a class="button" href={loginUrl(c)}>
                GL 로그인
              </a>
            )}
          </nav>
        </header>
        <main>{body}</main>
        <p id="toast" role="alert" hidden></p>
        <footer>응원이 기본이에요. 개인정보와 심한 비방은 올릴 수 없어요.</footer>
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
            <img src={`/photos/${card.photo_key}`} alt={`${card.name} 선수`} loading="lazy" />
            <span class="badge">{isOpen(card.closes_at) ? dDay(card.closes_at) : `${kstDate(card.closes_at)} 마감`}</span>
            <strong>{card.name}</strong>
            <span>
              {card.from_team} → {card.to_team}
            </span>
            <small>
              {card.sport}
              {card.position && ` · ${card.position}`} · 메시지 {card.messages}
            </small>
          </a>
        </li>
      ))}
    </ul>
  );
}
