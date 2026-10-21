// safety.mjs — 처음 만난 아이끼리의 안전 가림 (기획/20 3단계 · SPEC 13-5 · SPEC 11절)
// 채팅·빠른 말·단서: 전화번호 · @아이디 · 주소(URL)를 ****로. 이야기 선 낱말은 단서에만 막는다.

const PHONE = /01\d[-.\s]?\d{3,4}[-.\s]?\d{4}/g;
const HANDLE = /@[A-Za-z0-9_.가-힣]{2,}/g;
const URL_RE = /(?:https?:\/\/|www\.)[^\s]+/gi;

export const MAX_LEN = 200;

// 가린 글과 가린 개수
export function mask(text) {
  let s = String(text ?? '').slice(0, MAX_LEN);
  let hits = 0;
  const hide = () => { hits++; return '****'; };
  s = s.replace(URL_RE, hide).replace(PHONE, hide).replace(HANDLE, hide);
  return { text: s, masked: hits };
}

// SPEC 11절 쓰지 않는 낱말 (단서에만). 띄어쓰기 없이 붙여 써도 잡는다.
const STORY_WORDS = ['일루아', '원류민', '환원', '응축', '큐브', '이상 현상', '범죄수사과', '가라앉', '옛 물길', '핏줄'];
// 짧은 이름은 낱말 첫머리에서만 잡는다(오렌지·도루나 같은 말을 막지 않게)
const SHORT_NAMES = ['노아', '루나', '렌'];

function squash(s) { return s.replace(/\s+/g, ''); }

export function storyWord(text) {
  const s = String(text ?? '');
  const flat = squash(s);
  for (const w of STORY_WORDS) if (flat.includes(squash(w))) return w;
  for (const w of SHORT_NAMES) {
    const re = new RegExp(`(^|[^가-힣])${w}`);
    if (re.test(s)) return w;
  }
  return null;
}

// 단서 검사: 이야기 선이면 거절, 아니면 가린 글
export function checkClue(text) {
  const w = storyWord(text);
  if (w) return { ok: false, reason: 'story', word: w };
  return { ok: true, text: mask(text).text };
}

// 이름: 가리고 12자
export function cleanName(name) {
  const t = mask(String(name ?? '').trim()).text.slice(0, 12);
  return t || '친구';
}

export function cleanColor(c) {
  return /^#[0-9a-fA-F]{6}$/.test(String(c)) ? c : '#7CC79A';
}
