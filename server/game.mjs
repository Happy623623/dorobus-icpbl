// game.mjs — 가상의 섬 서버 규칙 (통신과 떨어진 순수 규칙. index.mjs 가 Socket.IO 에 잇는다).
// 서버가 주인인 것: 접속한 아이 · 채널(정원 30, 넘치면 다음 채널) · 채널 채팅(가린 글만) · 신고.
// 토벌 파티는 party.mjs 가 따로 맡는다 (이름 · 색은 여기 players 에서 읽는다).
//
// emit(to, event, payload): to = { channel }
import { maskChat } from './safety.mjs';

const CHAT_KEEP = 30;     // 채널마다 남기는 최근 채팅 수 (접속할 때 준다)
const REPORT_ID_MAX = 40; // 신고 대상 · 메시지 id 길이
const REPORT_WHY_MAX = 40;

export class Game {
  constructor({ emit, now = () => Date.now(), channelCap = 30, store = null } = {}) {
    this.emit = emit || (() => {});
    this.now = now;
    this.channelCap = channelCap;
    this.store = store;
    this.players = new Map();     // 공개 id → { id, name, color, channel, online }
    this.channels = new Map();    // 이름 → Set(id)
    this.chatLog = new Map();     // 채널 → 최근 30개
    this.reports = [];
    this.seq = 0;
  }

  id(prefix) { this.seq += 1; return prefix + this.now().toString(36) + this.seq.toString(36); }

  /* ───────── 접속 · 채널 ───────── */
  // info = { name, color } — 다른 칸(옛 화면이 보내던 xp 등)은 읽지 않는다
  join(pid, info = {}) {
    let p = this.players.get(pid);
    if (!p) { p = { id: pid }; this.players.set(pid, p); }
    p.name = cleanName(info.name) || p.name || '친구';
    p.color = /^#[0-9a-fA-F]{6}$/.test(info.color || '') ? info.color : (p.color || '#7CC79A');
    p.online = true;
    if (!p.channel) p.channel = this.pickChannel();
    this.channels.get(p.channel).add(pid);
    this.presence(p.channel);
    return { me: this.publicPlayer(p), channel: p.channel, chat: (this.chatLog.get(p.channel) || []).slice(), online: this.onlineCount() };
  }

  pickChannel() {
    let n = 1;
    for (;;) {
      const name = '가상의 섬 ' + n + '채널';
      if (!this.channels.has(name)) this.channels.set(name, new Set());
      if (this.channels.get(name).size < this.channelCap) return name;
      n += 1;
    }
  }

  leave(pid) {
    const p = this.players.get(pid);
    if (!p) return;
    p.online = false;
    const ch = this.channels.get(p.channel);
    if (ch) { ch.delete(pid); this.presence(p.channel); }
  }

  presence(channel) {
    const ids = [...(this.channels.get(channel) || [])];
    this.emit({ channel }, 'presence', { channel, online: ids.length, total: this.onlineCount(), people: ids.map((id) => this.publicPlayer(this.players.get(id))) });
  }
  onlineCount() { let n = 0; this.players.forEach((p) => { if (p.online) n += 1; }); return n; }

  publicPlayer(p) { return p ? { id: p.id, name: p.name, color: p.color } : null; }

  /* ───────── 채널 채팅 (가림) · 신고 ───────── */
  chat(pid, text) {
    const p = this.players.get(pid);
    if (!p) return { ok: false };
    const m = maskChat(text);
    if (!m.text) return { ok: false };
    const msg = { id: this.id('m'), from: p.name, fromId: p.id, text: m.text, kind: 'chat', masked: m.masked, at: this.now() };
    const log = this.chatLog.get(p.channel) || [];
    log.push(msg); if (log.length > CHAT_KEEP) log.shift();
    this.chatLog.set(p.channel, log);
    if (this.store && this.store.saveChat) this.store.saveChat(msg, p.channel);
    this.emit({ channel: p.channel }, 'chat:post', msg);
    return { ok: true, masked: m.masked, text: m.text };
  }
  report(pid, targetId, messageId, reason) {
    const p = this.players.get(pid);
    const r = {
      id: this.id('rep'), by: pid, byName: p ? p.name : '친구',
      target: String(targetId || '').slice(0, REPORT_ID_MAX),
      messageId: messageId ? String(messageId).slice(0, REPORT_ID_MAX) : null,
      reason: String(reason || '').slice(0, REPORT_WHY_MAX), at: this.now()
    };
    if (this.store && this.store.saveReport) this.store.saveReport(r);
    this.reports.push(r);
    return { ok: true, id: r.id };
  }
}

export function cleanName(n) {
  if (typeof n !== 'string') return '';
  return n.replace(/[^가-힣A-Za-z0-9 ]/g, '').trim().slice(0, 8);
}
