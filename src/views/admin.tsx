import type { Card, Player, ReportedComment, Transfer } from '../db';
import { findTeam, OTHER_TEAM, TEAMS } from '../teams';
import { Panel, Tabs } from './layout';

export const TRANSFER_TYPES = ['FA', '트레이드', '방출 후 입단', '해외 진출', '복귀', '기타'];

export function PlayerFields({ player: p }: { player?: Player }) {
  return (
    <>
      <label>
        이름 <input name="name" required maxlength={40} value={p?.name} />
      </label>
      <label>
        종목 <input name="sport" required maxlength={20} value={p?.sport ?? '야구'} />
      </label>
      <label>
        포지션 <input name="position" maxlength={20} value={p?.position} />
      </label>
      <label>
        등번호 <input name="back_number" maxlength={4} value={p?.back_number} />
      </label>
      <label>
        투타 <input name="bats_throws" maxlength={20} placeholder="우투좌타" value={p?.bats_throws} />
      </label>
      <label>
        생년월일 (선택) <input type="date" name="birth_date" value={p?.birth_date} />
      </label>
      <label>
        소개
        <textarea name="bio" maxlength={1000}>
          {p?.bio}
        </textarea>
      </label>
      <label>
        사진 (JPG·PNG·WebP, 5MB 이하{p && ', 바꿀 때만 선택'})
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required={!p} data-preview />
        <img class="thumb" alt="고른 사진 미리보기" hidden />
      </label>
      <label>
        사진 출처 <input name="photo_credit" maxlength={100} value={p?.photo_credit} />
      </label>
    </>
  );
}

function TeamSelect({ name, label, value = '' }: { name: string; label: string; value?: string }) {
  const team = findTeam(value);
  const other = value !== '' && !team;
  return (
    <div class="team-field">
      <label>
        {label}
        <select name={name} required>
          <option value="">구단 선택</option>
          {TEAMS.map((t) => (
            <option value={t.name} selected={team?.id === t.id}>
              {t.name}
            </option>
          ))}
          <option value={OTHER_TEAM} selected={other}>
            기타 (직접 입력)
          </option>
        </select>
      </label>
      <label class="team-other-input">
        {label} 이름 직접 입력
        <input name={`${name}_other`} maxlength={40} value={other ? value : ''} />
      </label>
    </div>
  );
}

export function TransferFields({ transfer: t }: { transfer?: Transfer }) {
  return (
    <>
      <TeamSelect name="from_team" label="전 구단" value={t?.from_team} />
      <TeamSelect name="to_team" label="현 구단" value={t?.to_team} />
      <label>
        이적 유형
        <select name="type">
          {TRANSFER_TYPES.map((type) => (
            <option value={type} selected={t?.type === type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <label>
        이적일
        <input type="date" name="transfer_date" required value={t?.transfer_date} />
        <small>이 날짜 다음에 오는 개막일까지 응원을 받아요.</small>
      </label>
      <label>
        계약·이적 조건 (선택)
        <input name="contract" maxlength={40} placeholder="4년 80억원 (FA)" value={t?.contract} />
        <small>선수 화면에 크게 보여요. 비우면 이적 유형을 보여줘요.</small>
      </label>
    </>
  );
}

type HomeProps = { players: Pick<Player, 'id' | 'name' | 'sport'>[]; reports: ReportedComment[]; openings: string[]; tab: string };

export function AdminHome({ players, reports, openings, tab }: HomeProps) {
  return (
    <>
      <h1>관리</h1>
      <Tabs
        label="관리 항목"
        active={tab}
        tabs={[
          { id: 'new', name: '선수 등록', href: '/admin' },
          { id: 'players', name: `선수 ${players.length}`, href: '/admin?tab=players' },
          { id: 'reports', name: `신고 ${reports.length}`, href: '/admin?tab=reports' },
          { id: 'openings', name: '개막일', href: '/admin?tab=openings' },
        ]}
      />
      <Panel id="new" active={tab}>
        <form class="stack" data-api action="/admin/players" method="post" enctype="multipart/form-data">
          <fieldset>
            <legend>이적 정보</legend>
            <TransferFields />
          </fieldset>
          <fieldset>
            <legend>선수 정보</legend>
            <PlayerFields />
          </fieldset>
          <button class="button wide">선수 등록하기</button>
        </form>
      </Panel>
      <Panel id="players" active={tab}>
        {players.length ? (
          <ul class="list links">
            {players.map((p) => (
              <li>
                <a href={`/admin/players/${p.id}`}>
                  <strong>{p.name}</strong> <small>{p.sport}</small>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p class="empty">등록한 선수가 없어요.</p>
        )}
      </Panel>
      <Panel id="openings" active={tab}>
        <p class="notice">모든 응원은 이적일 다음에 오는 개막일 23:59(한국 시간)에 마감해요. 날짜를 바꾸면 모든 롤링페이퍼의 마감이 다시 계산돼요.</p>
        <form class="stack" data-api action="/admin/openings" method="post">
          <label>
            개막일 추가
            <input type="date" name="date" required />
          </label>
          <button class="button wide">추가하기</button>
        </form>
        <h2>등록한 개막일</h2>
        {openings.length ? (
          <ul class="list">
            {openings.map((date) => (
              <li class="row">
                <strong>{date}</strong>
                <form data-api data-confirm={`${date} 개막일을 지울까요? 마감이 다시 계산되고, 마감한 롤링페이퍼가 다시 열릴 수 있어요.`} action="/admin/openings/delete" method="post">
                  <input type="hidden" name="date" value={date} />
                  <button>지우기</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p class="empty">등록한 개막일이 없어서 모든 응원이 마감 없이 열려 있어요.</p>
        )}
      </Panel>
      <Panel id="reports" active={tab}>
      {reports.length ? (
        <ul class="list">
          {reports.map((r) => (
            <li>
              <p class="body">{r.body}</p>
              <small>
                {r.nickname}, 신고 {r.open_reports}, {r.status === 'hidden' ? '숨김' : '게시 중'}
                {r.reasons && `, 이유: ${r.reasons}`}, <a href={`/t/${r.transfer_id}`}>롤링페이퍼</a>
              </small>
              <div class="actions">
                <form data-api action={`/admin/comments/${r.id}/restore`} method="post">
                  <button>{r.status === 'hidden' ? '복구' : '문제 없음'}</button>
                </form>
                {r.status === 'visible' && (
                  <form data-api action={`/admin/comments/${r.id}/hide`} method="post">
                    <button>숨기기</button>
                  </form>
                )}
                <form data-api data-confirm="이 메시지를 삭제할까요? 되돌릴 수 없어요." action={`/api/comments/${r.id}/delete`} method="post">
                  <button>삭제</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p class="empty">처리할 신고가 없어요.</p>
      )}
      </Panel>
    </>
  );
}

export function AdminPlayer({ player, transfers }: { player: Player; transfers: (Transfer & Pick<Card, 'messages'>)[] }) {
  return (
    <>
      <h1>{player.name}</h1>
      <img class="thumb" src={`/photos/${player.photo_key}`} alt="" />
      <h2>새 이적 등록</h2>
      <form class="stack" data-api action={`/admin/players/${player.id}/transfers`} method="post">
        <TransferFields />
        <button class="button">이적 등록</button>
      </form>
      <h2>이적 기록</h2>
      {transfers.map((t) => (
        <details class="info">
          <summary>
            {t.transfer_date} {t.from_team} → {t.to_team} (응원 {t.messages})
          </summary>
          <p>
            <a href={`/t/${t.id}`}>롤링페이퍼 보기</a>
          </p>
          <form class="stack" data-api action={`/admin/transfers/${t.id}`} method="post">
            <TransferFields transfer={t} />
            <button>수정</button>
          </form>
        </details>
      ))}
      <h2>선수 정보 수정</h2>
      <form class="stack" data-api action={`/admin/players/${player.id}`} method="post" enctype="multipart/form-data">
        <PlayerFields player={player} />
        <button>저장</button>
      </form>
    </>
  );
}
