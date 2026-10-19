// safety.mjs — 채팅 가림. 처음 만난 아이(11~15세)끼리 연락처를 주고받지 못하게 한다 (기획/19 2절, 기획/20 3단계).
// 화면에서 한 번 더 가리지 않는다 — 서버가 가린 글만 남에게 간다. 실서비스에서는 도로버스 마이룸 채팅 규칙을 그대로 쓴다.

const RULES = [
  // 순서가 중요: 긴 것(주소·메일)부터
  { id: 'url', re: /\b(?:https?:\/\/|www\.)\S+/gi, to: '(링크 가림)' },
  { id: 'email', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, to: '(메일 가림)' },
  { id: 'phone', re: /(?:\+?82[-.\s]?)?0?1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/g, to: '(번호 가림)' },
  { id: 'digits', re: /\d[\d\s.-]{6,}\d/g, to: '(숫자 가림)' },
  { id: 'handle', re: /@[A-Za-z0-9_.]{3,}/g, to: '@(아이디 가림)' },
  // '카톡/인스타/디코 + 아이디' 처럼 연락처를 알려 주는 말 뒤의 낱말
  { id: 'contact', re: /(카톡|카카오톡|카카오|인스타|인스타그램|디코|디스코드|페북|틱톡|텔레|라인|kakao|insta|discord|tiktok|telegram)\s*(?:아이디|id|ID|아디)?\s*[:은는이가]?\s*([A-Za-z0-9_.가-힣]{3,})/gi, to: '$1 (아이디 가림)' }
];

// 아주 짧은 욕설 목록 (시안용). 실서비스는 회사 필터를 쓴다.
const BAD = ['씨발', '시발', 'ㅅㅂ', '병신', 'ㅂㅅ', '개새', '좆', '존나', 'ㅈㄴ', '꺼져', '닥쳐'];

export const MAX_LEN = 80;

export function maskChat(input) {
  let text = String(input == null ? '' : input).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const reasons = [];
  if (text.length > MAX_LEN) { text = text.slice(0, MAX_LEN); reasons.push('long'); }
  for (const r of RULES) {
    const next = text.replace(r.re, r.to);
    if (next !== text) { reasons.push(r.id); text = next; }
  }
  for (const w of BAD) {
    if (text.includes(w)) { text = text.split(w).join('*'.repeat(w.length)); if (!reasons.includes('bad')) reasons.push('bad'); }
  }
  return { text, masked: reasons.some((r) => r !== 'long'), reasons };
}

// 판에서 쓰는 빠른 말은 정해진 것만 지나간다 (repair.js QUICK + 상황 문장은 고장 데이터의 말)
export function isQuickPhrase(text, allowed) {
  return typeof text === 'string' && text.length <= 40 && allowed.has(text);
}
