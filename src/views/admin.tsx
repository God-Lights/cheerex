import type { Card, Player, ReportedComment, Transfer } from '../db';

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
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required={!p} />
      </label>
      <label>
        사진 출처 <input name="photo_credit" maxlength={100} value={p?.photo_credit} />
      </label>
    </>
  );
}

export function TransferFields({ transfer: t }: { transfer?: Transfer }) {
  return (
    <>
      <label>
        이전 팀 <input name="from_team" required maxlength={40} value={t?.from_team} />
      </label>
      <label>
        새 팀 <input name="to_team" required maxlength={40} value={t?.to_team} />
      </label>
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
        이적일 <input type="date" name="transfer_date" required value={t?.transfer_date} />
      </label>
    </>
  );
}

export function AdminHome({ players, reports }: { players: Pick<Player, 'id' | 'name' | 'sport'>[]; reports: ReportedComment[] }) {
  return (
    <>
      <h1>관리</h1>
      <h2>신고·숨김 메시지</h2>
      {reports.length ? (
        <ul class="list">
          {reports.map((r) => (
            <li>
              <p class="body">{r.body}</p>
              <small>
                {r.nickname} · 신고 {r.open_reports} · {r.status === 'hidden' ? '숨김' : '게시 중'}
                {r.reasons && ` · ${r.reasons}`} · <a href={`/t/${r.transfer_id}`}>롤링페이퍼</a>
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
      <h2>선수</h2>
      <ul class="list">
        {players.map((p) => (
          <li>
            <a href={`/admin/players/${p.id}`}>
              {p.name} ({p.sport})
            </a>
          </li>
        ))}
      </ul>
      <h2>선수 등록</h2>
      <form class="stack" data-api action="/admin/players" method="post" enctype="multipart/form-data">
        <PlayerFields />
        <button class="button">등록하고 이적 입력하기</button>
      </form>
    </>
  );
}

export function AdminPlayer({ player, transfers }: { player: Player; transfers: (Transfer & Pick<Card, 'messages'>)[] }) {
  return (
    <>
      <h1>{player.name}</h1>
      <img class="thumb" src={`/photos/${player.photo_key}`} alt="" />
      <h2>이적 등록</h2>
      <form class="stack" data-api action={`/admin/players/${player.id}/transfers`} method="post">
        <TransferFields />
        <button class="button">이적 등록</button>
      </form>
      {transfers.map((t) => (
        <details>
          <summary>
            {t.transfer_date} {t.from_team} → {t.to_team} · 메시지 {t.messages}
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
