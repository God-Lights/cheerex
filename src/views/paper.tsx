import type { Comment, Player, Transfer } from '../db';
import { COMMENTS_PER_USER } from '../db';
import { BODY_MAX } from '../filter';
import { dDay, isOpen, kstDate } from '../period';

type Viewer = { id: string; admin: boolean; recommended: Set<number> } | null;

function Note({ comment: m, viewer, open, pinned }: { comment: Comment; viewer: Viewer; open: boolean; pinned?: boolean }) {
  const mine = viewer?.id === m.user_id;
  const api = `/api/comments/${m.id}`;
  return (
    <li class={`note color${m.id % 5}${pinned ? ' pinned' : ''}`} id={`c${m.id}`}>
      <p class="body">{m.body}</p>
      <p class="who">
        {m.nickname} · {kstDate(m.created_at)}
      </p>
      <div class="actions">
        {viewer && open && !mine ? (
          <form data-api action={`${api}/recommend`} method="post">
            <button aria-pressed={viewer.recommended.has(m.id) ? 'true' : 'false'}>👍 {m.recommend_count}</button>
          </form>
        ) : (
          <span class="count">👍 {m.recommend_count}</span>
        )}
        {viewer && !mine && (
          <details>
            <summary>신고</summary>
            <form data-api data-done="신고했어요." action={`${api}/report`} method="post">
              <input name="reason" maxlength={200} placeholder="이유 (선택)" />
              <button>신고하기</button>
            </form>
          </details>
        )}
        {mine && open && (
          <details>
            <summary>수정</summary>
            <form data-api action={`${api}/edit`} method="post">
              <textarea name="body" maxlength={BODY_MAX} required>
                {m.body}
              </textarea>
              <button>저장</button>
            </form>
          </details>
        )}
        {(mine || viewer?.admin) && (
          <form data-api data-confirm="이 메시지를 삭제할까요? 되돌릴 수 없어요." action={`${api}/delete`} method="post">
            <button class="link">삭제</button>
          </form>
        )}
      </div>
    </li>
  );
}

export function Paper(props: {
  player: Player;
  transfer: Transfer;
  pinned: Comment[];
  rest: Comment[];
  viewer: Viewer;
  loginHref: string;
}) {
  const { player: p, transfer: t, pinned, rest, viewer } = props;
  const open = isOpen(t.closes_at);
  const facts = [p.sport, p.position, p.back_number && `등번호 ${p.back_number}`, p.bats_throws, p.birth_date && `${p.birth_date} 생`];
  return (
    <>
      <section class="player">
        <figure>
          <img src={`/photos/${p.photo_key}`} alt={`${p.name} 선수`} />
          {p.photo_credit && <figcaption>사진: {p.photo_credit}</figcaption>}
        </figure>
        <div>
          <span class="badge">{open ? `${dDay(t.closes_at)} · ${kstDate(t.closes_at)}까지` : '보관된 롤링페이퍼'}</span>
          <h1>{p.name}</h1>
          <p class="move">
            {t.from_team} → <strong>{t.to_team}</strong>
          </p>
          <p>
            {t.type} · {t.transfer_date}
          </p>
          <p class="facts">{facts.filter(Boolean).join(' · ')}</p>
          {p.bio && <p class="bio">{p.bio}</p>}
        </div>
      </section>

      {!open ? (
        <p class="notice">응원 기간이 끝났어요. 남겨진 메시지는 이대로 보관돼요.</p>
      ) : viewer ? (
        <form class="write" data-api action={`/api/transfers/${t.id}/comments`} method="post">
          <textarea name="body" maxlength={BODY_MAX} required placeholder={`${p.name} 선수에게 응원 한마디`}></textarea>
          <small>
            {BODY_MAX}자 이내, 한 롤링페이퍼에 {COMMENTS_PER_USER}개까지
          </small>
          <button class="button">응원 남기기</button>
        </form>
      ) : (
        <p class="notice">
          로그인하면 응원을 남기고 추천할 수 있어요. <a class="button" href={props.loginHref}>GL 로그인</a>
        </p>
      )}

      {pinned.length > 0 && (
        <>
          <h2>가장 많이 추천받은 응원</h2>
          <ul class="paper top-notes">
            {pinned.map((m) => (
              <Note comment={m} viewer={viewer} open={open} pinned />
            ))}
          </ul>
        </>
      )}
      <h2>롤링페이퍼</h2>
      {rest.length ? (
        <ul class="paper">
          {rest.map((m) => (
            <Note comment={m} viewer={viewer} open={open} />
          ))}
        </ul>
      ) : (
        !pinned.length && <p class="empty">아직 남겨진 메시지가 없어요.</p>
      )}
    </>
  );
}
