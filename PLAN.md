# Cheer To My Ex — 구상안

> 처음 구상안이다. 이후 바뀐 규칙(개막일 마감, 150자, 새 선수 화면)은 [README](README.md)를 따른다.

팀을 옮긴 선수에게 팬들이 응원 메시지를 남기고, 롤링페이퍼로 보관하는 사이트.
야구를 중심으로 시작하고, 다른 종목은 나중에 붙일 수 있게 만든다.

- 서비스 이름: Cheer To My Ex
- 서비스 주소: `https://cheerex.officialgl.com`
- 로그인: GL Account, **방식 A(쿠키)** — `*.officialgl.com` 이라 콜백 경로와 자체 세션은 필요 없음

## 1. 기술 구성

| 항목 | 선택 |
|---|---|
| 실행 환경 | Cloudflare **Workers** + 정적 에셋 (Pages 대신) |
| 서버 | TypeScript + Hono, 서버에서 HTML 렌더링(JSX), 클라이언트 JS는 최소 |
| DB | D1 `cheerex` |
| 사진 | R2 `cheerex-photos` (비공개 버킷, Worker 경로 `/photos/:key` 로 제공) |
| 도메인 | wrangler `routes` 의 `custom_domain` |
| 시크릿 | `GL_ACCOUNT_KEY` |
| 설정 변수 | `APP_ORIGIN` (관리자 목록 `ADMIN_USER_IDS` 는 시크릿) |
| 테스트 | Vitest(Workers 환경), GL Account 호출은 mock |

서버 렌더링을 고른 이유: 선수 페이지를 카카오톡 등에 공유할 때 이름·사진 미리보기(OG 태그)가 바로 나온다.

## 2. 화면

| 경로 | 내용 | 권한 |
|---|---|---|
| `/` | 응원 접수 중인 선수(마감 임박 순), 보관함 진입 | 누구나 |
| `/archive` | 마감된 롤링페이퍼 목록, 이름·팀 검색 | 누구나 |
| `/t/:id` | 선수 카드(사진, 이전 팀 → 새 팀, D-day) + 롤링페이퍼 | 보기는 누구나, 쓰기·추천·신고는 로그인 |
| `/me` | 내 닉네임과 GL `user.id` 확인 (관리자 ID 등록에 사용) | 로그인 |
| `/admin` | 선수·이적 등록/수정, 사진 업로드, 신고 처리 | 관리자 |

롤링페이퍼는 색과 기울기가 조금씩 다른 메모지를 벽에 붙인 모양. 추천 상위 3개(추천 1 이상)는 맨 위에 크게 고정하고, 나머지는 최신순.

## 3. 규칙

**응원 기간**
- 관리자가 이적을 등록하면 바로 열린다(이적일이 아직 안 됐어도).
- 마감은 이적일(한국 시간) 5개월 뒤 같은 날 23:59:59. 그 달에 같은 날이 없으면 말일 (2026/9/30 → 2027/2/28, 2027/9/30 → 2028/2/29).
- 마감 후에는 읽기 전용 보관. 새 글·수정·추천이 닫혀서 상단 순서도 고정된다.
- 본인 글 삭제와 신고는 마감 후에도 가능.

**코멘트** (기본값, 바꿀 수 있음)
- 500자 이내 일반 텍스트, 이적 1건당 1인 3개까지.
- 추천은 1인 1회(다시 누르면 취소), 본인 글은 추천 불가.

**운영 정책 — 응원이 기본, 심하지 않은 아쉬움·비판은 허용**
- 자동 차단: 전화번호, 이메일, 주민등록번호, 계좌번호 형태, 외부 링크, 심한 욕설·혐오 표현 목록.
- 자동 차단이 못 잡는 것(실명·주소·사생활 폭로 등): 신고 버튼 → 서로 다른 5명이 신고하면 자동 숨김 → 관리자가 복구 또는 삭제.
- 작성·추천·신고에 속도 제한.
- 본문은 항상 이스케이프해서 출력(`raw()` 사용 안 함), 줄바꿈은 CSS `pre-wrap`.
- 상단 고정 3개는 보이는(visible) 글만 대상.

**선수 등록** — 모두 관리자가 직접 입력
- 선수: 이름, 종목(기본 야구), 포지션, 등번호, 투타, 생년월일(선택), 소개, 사진
- 이적: 이전 팀, 새 팀, 이적 유형(FA/트레이드/방출 후 입단/해외 진출 등), 이적일
- 사진: JPG/PNG/WebP, 5MB 이하. 서버에서 파일 앞부분(매직 바이트)으로 형식을 확인하고, `/photos/:key` 는 등록된 키만 `nosniff` 와 함께 제공. 사용 권한이 있는 사진만 올릴 것(구단·언론사 사진은 저작권이 있음), 출처 입력칸 제공.

## 4. 데이터 모델 (D1)

```text
players          id, name, sport, position, back_number, bats_throws, birth_date,
                 bio, photo_key, photo_credit, created_at, updated_at
transfers        id, player_id, from_team, to_team, type, transfer_date,
                 closes_at, created_at
comments         id, transfer_id, user_id, nickname, body, recommend_count,
                 status(visible|hidden|deleted), created_at, updated_at
recommendations  PK(comment_id, user_id), created_at
reports          PK(comment_id, user_id), reason, created_at, resolved_at
```

선수와 이적을 나눠서, 같은 선수가 다시 이적하면 새 롤링페이퍼가 생기고 이전 것은 그대로 남는다.

## 5. GL Account 로그인 (방식 A)

- 서버가 `gl_session` 쿠키를 `POST /api/internal/verify-session` 으로 검증. 성공 결과는 토큰의 SHA-256 해시를 키로 30초 캐시(Worker 인스턴스 메모리).
- 비로그인·401이면 그냥 비로그인 화면 + 로그인 버튼. **자동 이동 없음.** API는 401 JSON.
  (GL `INTEGRATION.md` 예시 코드는 자동 리다이렉트라서 그대로 쓰지 않는다.)
- 로그인 버튼: `https://account.officialgl.com/?return=<현재 주소>`. 현재 주소는 `APP_ORIGIN` 기준으로 만든다.
- 로그아웃: 자체 세션이 없으므로 GL Account 계정 화면 링크를 제공.
- 사용자 식별은 `user.id`. 관리자는 `ADMIN_USER_IDS` 에 있는 ID.
- CSRF: 쿠키가 모든 `officialgl.com` 하위 도메인에 공유되므로, 쓰기 요청은 `Origin` 이 `APP_ORIGIN` 과 같아야 통과.
- 키와 세션 토큰은 로그·응답에 남기지 않는다.
- 로컬 개발: localhost에는 쿠키가 오지 않으므로 `.dev.vars` 로만 켜지는 가짜 사용자를 쓴다.

## 6. 테스트

요청한 5가지를 방식 A에 맞게 옮긴 것:

| 요청한 테스트 | 방식 A에서 확인하는 것 |
|---|---|
| 비로그인 시 자동 이동 없음 | 페이지는 로그인 버튼 화면, API는 401 JSON |
| state 불일치 거부 | 다른 `Origin` 의 쓰기 요청 거부 (CSRF 방어) |
| exchange 401 처리 | verify 401 → 비로그인, 리다이렉트 없음 |
| 성공 시 세션 생성 | verify 200 → 사용자 인식, 30초 안의 두 번째 요청은 재호출 안 함 |
| 로그아웃 후 요청 거부 | GL 로그아웃(verify 401) 후 캐시가 만료되면 쓰기 거부 (가짜 시계) |

추가: 비관리자 `/admin` 거부, 마감 후 작성·추천 거부, 5개월 계산(월말·윤년), 개인정보 패턴 차단, 중복 추천 방지, 신고 누적 숨김.

## 7. 작업 순서

1. 저장소 생성, 프로젝트 뼈대, D1 마이그레이션
2. GL 로그인 연동 + 테스트
3. 관리자: 선수·이적 등록, 사진 업로드
4. 롤링페이퍼: 작성, 추천, 상단 고정, 마감
5. 필터, 신고, 속도 제한
6. 디자인 다듬기, PR (머지는 "머지"라고 할 때만)
7. 배포: D1·R2 생성, 시크릿 등록, 도메인 연결

## 8. GL Account 쪽에서 할 일

- `openssl rand -base64 48` 로 키를 만들어 GL Account Worker의 `SERVICE_API_KEYS` 에 쉼표로 **추가**(기존 키 유지).
- 같은 키를 이 Worker에 `npx wrangler secret put GL_ACCOUNT_KEY` 로 등록.
- 허용 도메인 추가는 필요 없음 (`officialgl.com` 은 항상 허용).

## 9. 결정한 것

- GitHub 저장소: `God-Lights/cheerex`, **공개**. 공개 저장소이므로 `ADMIN_USER_IDS` 는 설정 파일에 적지 않고 시크릿으로 등록하고, `.dev.vars` 는 커밋하지 않는다.
- 코멘트 작성자: GL 닉네임 표시.
- 보기는 누구나, 작성·추천·신고는 로그인.
- 관리자 ID: 배포 후 `/me` 에서 확인해 등록. 그 전까지 `/admin` 은 아무도 못 들어간다.
