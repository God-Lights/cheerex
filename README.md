# Cheer To My Ex

팀을 옮긴 선수에게 응원 메시지를 남기는 롤링페이퍼 사이트. <https://cheerex.officialgl.com>

Cloudflare Workers + Hono, D1(데이터), R2(선수 사진), GL Account 로그인(`gl_session` 쿠키). 설계는 [PLAN.md](PLAN.md).

## 로컬 개발

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev        # http://localhost:8787
npm test
npm run typecheck
```

localhost 에는 GL 쿠키가 오지 않아서 `.dev.vars` 의 `DEV_USER_ID` 로 로그인한 것으로 본다.
`APP_ORIGIN` 과 요청 주소가 모두 localhost 일 때만 동작한다. `DEV_USER_ID` 는 운영에 등록하지 않는다.

## 배포

D1 `cheerex` 와 R2 `cheerex-photos` 는 만들어져 있다.

1. 로그인(처음 한 번).
   ```bash
   npx wrangler login
   ```
2. 배포(마이그레이션 적용 포함).
   ```bash
   npm run deploy
   ```
3. GL Account 쪽: `openssl rand -base64 48` 로 키를 만들어 GL Account Worker 의 `SERVICE_API_KEYS` 에
   기존 키를 두고 쉼표로 **추가**한다. `officialgl.com` 하위 도메인이라 허용 도메인 추가는 필요 없다.
4. 같은 키를 이 Worker 에 등록한다.
   ```bash
   npx wrangler secret put GL_ACCOUNT_KEY
   ```
5. 사이트에서 GL 로그인 → `/me` 에서 `user.id` 확인 → 관리자 목록 등록(여러 명은 쉼표로 구분).
   ```bash
   npx wrangler secret put ADMIN_USER_IDS
   ```

## 규칙

- 주소: 롤링페이퍼는 `/선수이름`. 같은 이름의 이적이 또 생기면 `/선수이름-2`. 예전 `/t/번호` 주소는 이름 주소로 보낸다.
- 응원 기간: 등록하면 열리고, 이적일 다음에 오는 개막일 23:59:59(KST)에 마감. 개막일은 관리 화면에서 등록한다.
  등록된 개막일이 없으면 마감 없이 열려 있다. 마감 후에는 읽기 전용(본인 삭제·신고는 가능).
- 코멘트: 150자, 쪽지 색 선택, 롤링페이퍼당 1인 3개. 추천 상위 3개를 위에 고정.
- 개인정보 형태·링크·심한 욕설은 자동 차단, 서로 다른 5명이 신고하면 숨기고 관리자가 판단.
