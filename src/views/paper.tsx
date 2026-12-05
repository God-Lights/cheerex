import type { Comment, Player, Transfer } from '../db';
import { COMMENTS_PER_USER, NOTE_COLORS } from '../db';
import { BODY_MAX } from '../filter';
import { dDay, deadlineText, isOpen, kstDate, transferDateText } from '../period';
import { Panel, Tabs } from './layout';
import { Teams } from './teams';

type Viewer = { id: string; admin: boolean; recommended: Set<number> } | null;

function Note({ comment: m, viewer, open, pinned }: { comment: Comment; viewer: Viewer; open: boolean; pinned?: boolean }) {
  const mine = viewer?.id === m.user_id;
  const api = `/api/comments/${m.id}`;
  return (
    <li class={`note color${m.color}${pinned ? ' pinned' : ''}`} id={`c${m.id}`}>
      <p class="body">{m.body}</p>
      <p class="who">
        <strong>{m.nickname}</strong> <time>{kstDate(m.created_at)}</time>
      </p>
      <div class="actions">
        {viewer && open && !mine ? (
          <form data-api action={`${api}/recommend`} method="post">
            <button aria-pressed={viewer.recommended.has(m.id) ? 'true' : 'false'}>추천 {m.recommend_count}</button>
          </form>
        ) : (
          <span class="count">추천 {m.recommend_count}</span>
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
  path: string;
  loginHref: string;
  tab: 'paper' | 'write';
  remaining: number;
}) {
  const { player: p, transfer: t, pinned, rest, viewer, path } = props;
  const open = isOpen(t.closes_at);
  const tab = open ? props.tab : 'paper';
  const facts = [
    ['종목', p.sport],
    ['포지션', p.position],
    ['등번호', p.back_number],
    ['투타', p.bats_throws],
    ['생년월일', p.birth_date],
    ['이적 유형', t.type],
    ['이적일', t.transfer_date],
    ['계약·이적 조건', t.contract],
  ];
  return (
    <>
      <section class="hero-player" data-hero>
        <div class="pin">
          <div class="shot">
            <div class="frame">
              <img src={`/photos/${p.photo_key}`} alt={`${p.name} 선수`} />
              <span class="dday">{open ? dDay(t.closes_at) : '보관됨'}</span>
            </div>
          </div>
          <div class="title">
            <p class="bye">GOOD BYE, AND WELCOME</p>
            <h1>{p.name}</h1>
          </div>
          {open ? (
            <a class="cta" href={`${path}?tab=write`} data-open-tab="write">
              응원의 한마디 쓰기
            </a>
          ) : (
            <a class="cta" href="#board" data-open-tab="paper">
              롤링페이퍼 보기
            </a>
          )}
          <div class="facts">
            <div>
              <Teams from={t.from_team} to={t.to_team} />
              <p class="when">{transferDateText(t.transfer_date)}</p>
              <p class="deal">{t.contract || t.type}</p>
              <p class="period">{deadlineText(t.closes_at)}</p>
            </div>
          </div>
        </div>
      </section>

      <div id="board">
      <details class="info">
        <summary>선수 정보</summary>
        <dl>
          {facts.map(
            ([name, value]) =>
              value && (
                <>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </>
              ),
          )}
        </dl>
        {p.bio && <p class="body">{p.bio}</p>}
        {p.photo_credit && <small>사진 출처: {p.photo_credit}</small>}
      </details>

      {open && (
        <Tabs
          label="롤링페이퍼와 응원 쓰기"
          active={tab}
          tabs={[
            { id: 'paper', name: `롤링페이퍼 ${pinned.length + rest.length}`, href: path },
            { id: 'write', name: '응원 보내기', href: `${path}?tab=write` },
          ]}
        />
      )}

      <Panel id="paper" active={tab}>
        {!open && <p class="notice">응원 기간이 끝났어요. 남겨진 메시지는 이대로 보관돼요.</p>}
        <div class="wall">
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
          {rest.length > 0 && (
            <>
              <h2>{pinned.length ? '모든 응원' : '새로 온 응원'}</h2>
              <ul class="paper">
                {rest.map((m) => (
                  <Note comment={m} viewer={viewer} open={open} />
                ))}
              </ul>
            </>
          )}
          {!pinned.length && !rest.length && (
            <p class="blank">{open ? '아직 비어 있어요. 첫 응원을 남겨 보세요.' : '남겨진 메시지가 없어요.'}</p>
          )}
        </div>
      </Panel>

      {open && (
        <Panel id="write" active={tab}>
          {!viewer ? (
            <div class="notice center">
              <p>로그인하면 응원을 남기고 추천할 수 있어요.</p>
              <a class="button" href={props.loginHref}>
                GL 로그인
              </a>
            </div>
          ) : props.remaining > 0 ? (
            <form class="write" data-api action={`/api/transfers/${t.id}/comments`} method="post">
              <label for="cheer">{p.name} 선수에게</label>
              <textarea id="cheer" name="body" maxlength={BODY_MAX} required data-count="cheer-count" placeholder="새 팀에서의 앞날을 응원해 주세요."></textarea>
              <fieldset class="swatches">
                <legend>쪽지 색</legend>
                {NOTE_COLORS.map((name, i) => (
                  <label class={`color${i}`}>
                    <input type="radio" name="color" value={String(i)} checked={i === 0} />
                    <span>{name}</span>
                  </label>
                ))}
              </fieldset>
              <p class="hint">
                <span>
                  앞으로 {props.remaining}개 더 남길 수 있어요 (최대 {COMMENTS_PER_USER}개)
                </span>
                <span>
                  <span id="cheer-count">0</span>/{BODY_MAX}
                </span>
              </p>
              <p class="form-error" role="alert"></p>
              <button class="button wide">롤링페이퍼에 붙이기</button>
              <small>전화번호, 주소 같은 개인정보와 링크, 심한 욕설은 올릴 수 없어요.</small>
            </form>
          ) : (
            <p class="notice center">이 롤링페이퍼에 남길 수 있는 {COMMENTS_PER_USER}개를 모두 썼어요.</p>
          )}
        </Panel>
      )}
      </div>
    </>
  );
}
