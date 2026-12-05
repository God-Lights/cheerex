// 색은 KBO 참가 구단 표의 구단명 띠 색. style.css 의 .team-<id> 와 짝을 이룬다.
export const OTHER_TEAM = '__other';

export const TEAMS = [
  { id: 'samsung', name: '삼성 라이온즈', aliases: ['삼성'] },
  { id: 'kt', name: 'kt wiz', aliases: ['kt', 'kt 위즈', '케이티 위즈'] },
  { id: 'kia', name: 'KIA 타이거즈', aliases: ['KIA', '기아', '기아 타이거즈'] },
  { id: 'lg', name: 'LG 트윈스', aliases: ['LG', '엘지 트윈스'] },
  { id: 'doosan', name: '두산 베어스', aliases: ['두산'] },
  { id: 'ssg', name: 'SSG 랜더스', aliases: ['SSG'] },
  { id: 'lotte', name: '롯데 자이언츠', aliases: ['롯데'] },
  { id: 'nc', name: 'NC 다이노스', aliases: ['NC'] },
  { id: 'hanwha', name: '한화 이글스', aliases: ['한화'] },
  { id: 'kiwoom', name: '키움 히어로즈', aliases: ['키움'] },
];

const key = (s: string) => s.replace(/\s/g, '').toLowerCase();

// "자이언츠"처럼 해외 구단과 겹치는 부분 일치는 하지 않고, 이름 전체가 같을 때만 찾는다.
const lookup = new Map(TEAMS.flatMap((t) => [t.name, ...t.aliases].map((n) => [key(n), t] as const)));

export const findTeam = (name: string) => lookup.get(key(name));

export const matchupClass = (from: string, to: string) => `matchup from-${findTeam(from)?.id ?? 'other'} to-${findTeam(to)?.id ?? 'other'}`;

export const teamClass = (name: string) => `team-${findTeam(name)?.id ?? 'other'}`;
