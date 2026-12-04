export const BODY_MAX = 500;

const PERSONAL: [RegExp, string][] = [
  [/[\w.+-]+\s*@\s*[\w-]+(\.[\w-]+)+/, '이메일 주소'],
  [/(?<!\d)\d{6}\s*-?\s*[1-8]\d{6}(?!\d)/, '주민등록번호'],
  [/(?<!\d)01[016789][-.\s]*\d{3,4}[-.\s]*\d{4}(?!\d)/, '전화번호'],
  [/(?<!\d)0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}(?!\d)/, '전화번호'],
  [/\+82[-.\s]*1\d[-.\s]*\d{3,4}[-.\s]*\d{4}/, '전화번호'],
  [/(?<!\d)\d{11,}(?!\d)/, '계좌번호 등 긴 숫자'],
];

const LINK = /(https?:\/\/|www\.|(?<![a-z0-9])[a-z0-9-]+\.(com|net|org|kr|io|me|co|gg|ly|xyz)(?![a-z]))/i;

// 심한 욕설·혐오 표현만 막는다. 아쉬움이나 가벼운 비판은 허용한다.
const SEVERE = [
  /씨\s?[발팔]놈|씨[발팔]|씹[새년놈]|ㅆㅂ|ㅅㅂ/,
  /(?<![가-힣])시발(?!점|역|자동차)/,
  /개\s?[새세]\s?[끼키]|개[년놈]/,
  /병\s?신|ㅂㅅ|지랄|ㅈㄹ|좆|존나|느금|니미럴|니\s?애미|엠창|창녀|걸레년/,
  /죽여\s?버|뒤져\s?버|자살\s?해(?!야\s?하나)/,
  /fuck|motherf|bitch|nigger/i,
];

function normalize(text: string) {
  return text.normalize('NFKC').replace(/[​-‏⁠﻿]/g, '');
}

/** 올릴 수 없는 이유를 돌려준다. 문제가 없으면 null. */
export function blockReason(text: string): string | null {
  const t = normalize(text);
  // 계좌번호: 하이픈으로 나뉜 숫자 묶음 3개 이상, 합쳐서 10자리 이상
  const grouped = t.match(/\d+(?:\s?-\s?\d+){2,}/g) ?? [];
  if (grouped.some((g) => g.replace(/\D/g, '').length >= 10)) return '계좌번호 같은 개인정보는 올릴 수 없어요.';
  for (const [pattern, label] of PERSONAL) {
    if (pattern.test(t)) return `${label} 같은 개인정보는 올릴 수 없어요.`;
  }
  if (LINK.test(t)) return '링크는 올릴 수 없어요.';
  // "씨.발", "병1신" 처럼 사이에 기호·숫자를 끼운 것도 본다.
  const squeezed = t.replace(/(?<=[가-힣])[^가-힣a-zA-Z\s]+(?=[가-힣])/g, '');
  if (SEVERE.some((p) => p.test(t) || p.test(squeezed))) {
    return '심한 욕설이나 비하 표현은 올릴 수 없어요. 응원의 말을 남겨 주세요.';
  }
  return null;
}
