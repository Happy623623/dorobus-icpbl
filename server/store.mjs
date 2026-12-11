// store.mjs — 저장. db/schema.sql (ER 그림을 옮긴 PostgreSQL) 에 쓴다.
//   DATABASE_URL 이 있으면 진짜 PostgreSQL (pg 패키지, 회사 서버)
//   없으면 PGlite — PostgreSQL 을 이 프로세스 안에서 돌린다 (설치 0, 같은 SQL). DB_DIR 을 주면 파일로 남는다(재시작해도 유지)
//   PGlite 도 없으면 메모리 (서버를 끄면 사라짐)
// 지금 쓰는 표: student · channel · chat_message(가린 글만) · report(+ report_message · report_student) · visit. 나머지 표는 비어 있다.
// 서버 규칙(game.mjs)은 기다리지 않는다 — 쓰기는 줄 세워 차례로 하고, 실패는 로그만 남긴다.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA = readFileSync(resolve(HERE, '..', 'db', 'schema.sql'), 'utf8');

async function makeDb({ url, dir }) {
  if (url) {
    let pg;
    try { pg = await import('pg'); } catch (e) { throw new Error('DATABASE_URL 을 쓰려면 server 폴더에서 npm install pg'); }
    const pool = new (pg.default || pg).Pool({ connectionString: url });
    return {
      kind: 'postgres',
      exec: (sql) => pool.query(sql),
      query: (sql, params) => pool.query(sql, params),
      async tx(fn) { const c = await pool.connect(); try { await c.query('BEGIN'); const r = await fn({ query: (q, p) => c.query(q, p) }); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); } },
      close: () => pool.end()
    };
  }
  let PGlite;
  try { ({ PGlite } = await import('@electric-sql/pglite')); } catch (e) { return null; }
  const db = new PGlite(dir || undefined);
  await db.waitReady;
  return {
    kind: dir ? 'pglite(' + dir + ')' : 'pglite(메모리)',
    exec: (sql) => db.exec(sql),
    query: (sql, params) => db.query(sql, params),
    tx: (fn) => db.transaction((t) => fn({ query: (q, p) => t.query(q, p) })),
    close: () => db.close()
  };
}

const rate = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
// 지표 4개의 모양 (DB · 메모리 저장이 같은 모양을 낸다)
function metricsOf({ vs, wk, ch, rp }) {
  return {
    '체류': { 정의: '하루 접속 시간 평균(초)', 목표: '600~1200', 값: vs.avg_sec, 접속일: vs.days, 아이: vs.kids },
    '주 2일 이상 접속': { 정의: '최근 7일 안에 2일 이상 들어온 아이 비율', 목표: 40, 값: rate(wk.twice, wk.kids), 분자: wk.twice, 분모: wk.kids },
    '채팅': { 정의: '채널 채팅 수 · 그중 가린 글', 값: ch.n, 가림: ch.masked, 가림비율: rate(ch.masked, ch.n) },
    '신고': { 정의: '신고 수', 값: rp.n }
  };
}

export async function openStore({ url = null, dir = null } = {}) {
  const db = await makeDb({ url, dir });
  if (!db) return memoryStore();
  await db.exec(SCHEMA);
  let q = Promise.resolve();
  const later = (name, fn) => { q = q.then(fn).catch((e) => console.error('[저장] ' + name + ' 실패:', e.message)); return q; };

  return {
    kind: db.kind,
    db,
    flush: () => q,
    saveChat(m, channel) {
      return later('채팅', () => db.tx(async (t) => {
        await upsertStudent(t, { id: m.fromId, name: m.from });
        await t.query('INSERT INTO channel (name) VALUES ($1) ON CONFLICT DO NOTHING', [channel]);
        await t.query('INSERT INTO chat_message (id, channel_name, student_id, text_masked, masked, at) VALUES ($1, $2, $3, $4, $5, $6)',
          [m.id, channel, m.fromId, m.text, m.masked, iso(m.at)]);
      }));
    },
    saveReport(r) {
      return later('신고', () => db.tx(async (t) => {
        await upsertStudent(t, { id: r.by, name: r.byName });
        const msg = r.messageId ? (await t.query('SELECT 1 FROM chat_message WHERE id = $1', [r.messageId])).rows.length : 0;
        await t.query('INSERT INTO report (id, reporter_id, reason, at) VALUES ($1, $2, $3, $4)', [r.id, r.by, r.reason, iso(r.at)]);
        // 대상은 글 또는 사람 하나 (BCNF 로 나눈 표). 글 신고면 쓴 아이는 chat_message 에서 나온다
        if (msg) await t.query('INSERT INTO report_message (report_id, message_id) VALUES ($1, $2)', [r.id, r.messageId]);
        else if (r.target) {
          await t.query("INSERT INTO student (id, display_name) VALUES ($1, '신고 대상') ON CONFLICT DO NOTHING", [r.target]);
          await t.query('INSERT INTO report_student (report_id, student_id) VALUES ($1, $2)', [r.id, r.target]);
        }
      }));
    },
    // 하루 접속: 들어온 때 ~ 나간 때를 그날 체류 시간에 더한다
    visit(p, from, to) {
      return later('접속', () => db.tx(async (t) => {
        await upsertStudent(t, p);
        const sec = Math.max(0, Math.round((to - from) / 1000));
        // 하루 한 줄: 날짜는 칸이 아니라 first_at 의 한국 날짜 (schema.sql visit_student_day_idx)
        await t.query('INSERT INTO visit (student_id, first_at, last_at, seconds) VALUES ($1, $2, $3, $4) ' +
          "ON CONFLICT (student_id, ((first_at AT TIME ZONE 'Asia/Seoul')::date)) DO UPDATE SET last_at = EXCLUDED.last_at, seconds = visit.seconds + EXCLUDED.seconds", [p.id, iso(from), iso(to), sec]);
      }));
    },
    // 지표: 지금 재는 곳이 있는 것만 (접속 · 채팅 · 신고)
    async metrics() {
      await q;
      const one = async (sql) => (await db.query(sql)).rows[0];
      const vs = await one('SELECT count(*)::int AS days, COALESCE(round(avg(seconds)), 0)::int AS avg_sec, count(DISTINCT student_id)::int AS kids FROM visit_day');
      // 최근 7일(기록된 마지막 날 기준) 안에 2일 이상 들어온 아이 비율
      const wk = await one('SELECT count(*)::int AS kids, count(*) FILTER (WHERE d >= 2)::int AS twice FROM (SELECT student_id, count(DISTINCT day) AS d FROM visit_day WHERE day > (SELECT max(day) FROM visit_day) - 7 GROUP BY student_id) x');
      const ch = await one('SELECT count(*)::int AS n, count(*) FILTER (WHERE masked)::int AS masked FROM chat_message');
      const rp = await one('SELECT count(*)::int AS n FROM report');
      return metricsOf({ vs, wk, ch, rp });
    },
    async close() { await q; await db.close(); }
  };
}

function iso(ms) { return new Date(ms).toISOString(); }
const KST = 9 * 3600000;   // 한국 시간 = UTC + 9 (서머타임 없음)

async function upsertStudent(t, p) {
  await t.query('INSERT INTO student (id, display_name, last_seen_at) VALUES ($1, $2, now()) ' +
    'ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, last_seen_at = now()',
    [p.id, p.name || '친구']);
}

// PGlite 도 없을 때: 같은 함수들 · 같은 지표 모양, 끄면 사라짐
function memoryStore() {
  const chats = [], reports = [];
  const visits = new Map();   // 'id|날짜' → { id, day, seconds }
  return {
    kind: 'memory',
    db: null,
    flush: async () => {},
    saveChat(m) { chats.push({ masked: !!m.masked }); },
    saveReport(r) { reports.push(r.id); },
    visit(p, from, to) {
      const day = new Date(from + KST).toISOString().slice(0, 10);   // 한국 날짜 (DB 와 같게)
      const k = p.id + '|' + day;
      const v = visits.get(k) || { id: p.id, day, seconds: 0 };
      v.seconds += Math.max(0, Math.round((to - from) / 1000));
      visits.set(k, v);
    },
    async metrics() {
      const all = [...visits.values()];
      const kids = new Set(all.map((v) => v.id));
      const vs = { days: all.length, avg_sec: all.length ? Math.round(all.reduce((s, v) => s + v.seconds, 0) / all.length) : 0, kids: kids.size };
      const lastDay = all.reduce((m, v) => (v.day > m ? v.day : m), '');
      const from = lastDay ? new Date(Date.parse(lastDay) - 7 * 86400000).toISOString().slice(0, 10) : '';
      const days = new Map();
      for (const v of all) if (v.day > from) days.set(v.id, (days.get(v.id) || 0) + 1);
      const wk = { kids: days.size, twice: [...days.values()].filter((d) => d >= 2).length };
      return metricsOf({ vs, wk, ch: { n: chats.length, masked: chats.filter((c) => c.masked).length }, rp: { n: reports.length } });
    },
    close: async () => {}
  };
}
