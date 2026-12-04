import { describe, expect, it } from 'vitest';
import { blockReason } from '../src/filter';
import { closesAt } from '../src/period';
import { TEAMS, teamClass } from '../src/teams';

describe('응원 기간', () => {
  const kst = (s: string) => Date.parse(`${s}T23:59:59.999+09:00`);
  it.each([
    ['2026-12-04', '2027-05-04'],
    ['2026-09-30', '2027-02-28'],
    ['2027-09-30', '2028-02-29'],
    ['2026-08-31', '2027-01-31'],
    ['2026-01-31', '2026-06-30'],
  ])('%s 이적은 %s 까지', (from, to) => expect(closesAt(from)).toBe(kst(to)));

  it('잘못된 날짜는 거부한다', () => expect(() => closesAt('2026-02-30')).toThrow());
});

describe('글 필터', () => {
  it('전화번호는 전화번호라고 알려준다', () => expect(blockReason('010-1234-5678')).toContain('전화번호'));

  it.each([
    '010-1234-5678 로 연락줘',
    '０１０１２３４５６７８',
    '02-123-4567',
    '메일 someone@example.com',
    '900101-1234567',
    '계좌 110-123-456789 로',
    '여기 봐 https://example.com',
    'open.kakao.com/o/abc',
    '씨발 가버려',
    '개.새.끼',
    '병1신',
  ])('차단: %s', (t) => expect(blockReason(t)).not.toBeNull());

  it.each([
    '새 팀에서도 화이팅!',
    '존나 아쉽지만 응원할게',
    '솔직히 이적은 서운하고 작년 수비는 아쉬웠어',
    '2026-12-04 잊지 않을게',
    '타율 0.312, 홈런 30개, 3-4-5 중심타선',
    '다시 발전하는 모습 기대해',
    '아저씨 발이 빠르네',
    '여기가 시발점이야',
    '가는 거 보지 못해서 아쉬워',
  ])('허용: %s', (t) => expect(blockReason(t)).toBeNull());
});

describe('구단 색', () => {
  it('10개 구단은 이름과 줄임말로 찾고, 해외 구단은 섞지 않는다', () => {
    expect(TEAMS).toHaveLength(10);
    expect(teamClass('KT 위즈')).toBe('team-kt');
    expect(teamClass('기아')).toBe('team-kia');
    expect(teamClass('요미우리 자이언츠')).toBe('team-other');
  });
});
