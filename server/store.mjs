// store.mjs — 저장. db/schema.sql (ER 그림을 옮긴 PostgreSQL) 에 쓴다.
//   DATABASE_URL 이 있으면 진짜 PostgreSQL (pg 패키지, 회사 서버)
//   없으면 PGlite — PostgreSQL 을 이 프로세스 안에서 돌린다 (설치 0, 같은 SQL). DB_DIR 을 주면 파일로 남는다(재시작해도 유지)
//   PGlite 도 없으면 메모리 (서버를 끄면 사라짐)
// 서버 규칙(game.mjs)은 기다리지 않는다 — 쓰기는 줄 세워 차례로 하고, 실패는 로그만 남긴다.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA = readFileSync(resolve(HERE, '..', 'db', 'schema.sql'), 'utf8');
const CONCEPTS = JSON.parse(readFileSync(resolve(HERE, '..', '프로토타입', 'faults', 'concepts.json'), 'utf8'));

export const SEASON = { id: 1, name: '2026 가을 시즌', starts_on: '2026-09-07', ends_on: '2026-11-29' };
// 장소 이름은 회사 섬 지도를 따른다 — 장소 카드 한 장(프로토타입/faults/places.json)에서 읽는다. 좌표·3D 는 허락 뒤
const PLACE_CARDS = JSON.parse(readFileSync(resolve(HERE, '..', '프로토타입', 'faults', 'places.json'), 'utf8')).places;
const PLACES = PLACE_CARDS.map((p) => [p.id, p.name, p.area]);
const placeOf = (m) => (PLACE_CARDS.find((p) => p.machine === m) || {}).id || null;
// 3단계를 마치면 옆으로: 관람차 → 롤러코스터 → 하모니아 (기획/16 4절 · 기획/20 5단계)
const MACHINES = [
  ['wheel', '관람차', placeOf('wheel'), 'coaster'],
  ['coaster', '롤러코스터', placeOf('coaster'), 'harmonia'],
  ['harmonia', '하모니아', placeOf('harmonia'), null]
];
const TITLES = [
  ['helper', '도우미', '배운 개념으로 아직 안 배운 짝을 도와 통과'],
  ['relay', '이어 달리기', '누군가 남긴 판을 이어 받아 통과'],
  ['first-light', '첫 불', '처음으로 전구를 켬']
];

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

export async function openStore({ url = null, dir = null, faults = {} } = {}) {
  const db = await makeDb({ url, dir });
  if (!db) return memoryStore();
  await db.exec(SCHEMA);
  await seed(db, faults);
  let q = Promise.resolve();
  const later = (name, fn) => { q = q.then(fn).catch((e) => console.error('[저장] ' + name + ' 실패:', e.message)); return q; };

  return {
    kind: db.kind,
    db,
    flush: () => q,
    async loadIsland() {
      const r = await db.query('SELECT machines, bulb_names, handoffs FROM island_snapshot WHERE id = 1');
      const row = r.rows[0];
      return row ? { machines: row.machines, bulbNames: row.bulb_names, handoffs: row.handoffs } : null;
    },
    saveIsland(state) {
      return later('섬 상태', () => db.query(
        'INSERT INTO island_snapshot (id, machines, bulb_names, handoffs, saved_at) VALUES (1, $1, $2, $3, now()) ' +
        'ON CONFLICT (id) DO UPDATE SET machines = $1, bulb_names = $2, handoffs = $3, saved_at = now()',
        [JSON.stringify(state.machines), JSON.stringify(state.bulbNames || {}), JSON.stringify(state.handoffs || [])]));
    },
    saveRecord(record, s, rewards) {
      return later('기록', () => db.tx(async (t) => {
        for (const r of rewards) await upsertStudent(t, r);
        const at = new Date(record.at).toISOString();
        await t.query('INSERT INTO channel (name) VALUES ($1) ON CONFLICT DO NOTHING', [s.channel || '가상의 섬 1채널']);
        await t.query('INSERT INTO repair_session (id, template_id, channel_name, opened_at, closed_at, outcome, mixed_levels) VALUES ($1, $2, $3, $4, $5, $6, $7) ' +
          'ON CONFLICT (id) DO UPDATE SET closed_at = $5, outcome = $6, mixed_levels = $7',
          [s.id, s.faultId, s.channel || '가상의 섬 1채널', new Date(s.openedAt).toISOString(), at, 'solved', !!s.mixed]);
        for (const r of rewards) await t.query('INSERT INTO session_seat (session_id, student_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [s.id, r.id, r.role || 'code']);
        for (const a of s.rounds) {
          const res = a.pass ? null : (a.text.match(/— (코드|연결|부품|출력)에서/) || [])[1];
          const cell = { 코드: 'code', 연결: 'link', 부품: 'parts', 출력: 'output' }[res] || null;
          await t.query('INSERT INTO attempt (session_id, round, pass, stop_cell, why, log_line) VALUES ($1, $2, $3, $4, $5, $6)', [s.id, a.n, a.pass, cell, a.why, a.text]);
        }
        await t.query('INSERT INTO repair_record (id, session_id, solved_at, seconds, attempts) VALUES ($1, $2, $3, $4, $5)', [record.id, s.id, at, record.seconds, record.attempts]);
        if (record.machine === 'wheel' && record.target && record.target.line) {
          await t.query('INSERT INTO light_point (machine_id, season_id, stage_no, line, bulb, record_id) VALUES ($1, $2, 1, $3, $4, $5) ON CONFLICT DO NOTHING',
            ['wheel', SEASON.id, record.target.line, record.target.bulb, record.id]);
        }
        if (s.handoffId) await t.query('UPDATE handoff SET taken_session_id = $1 WHERE id = $2', [s.id, s.handoffId]);
        for (const r of rewards) {
          if (r.capOk) {
            await t.query('INSERT INTO contribution (student_id, season_id, points) VALUES ($1, $2, $3) ON CONFLICT (student_id, season_id) DO UPDATE SET points = contribution.points + $3',
              [r.id, SEASON.id, 10 * record.star]);
            await t.query('INSERT INTO cell_ledger (student_id, delta, reason, ref) VALUES ($1, 30, $2, $3)', [r.id, '판 통과', record.id]);
          }
          if (r.helper) await t.query('INSERT INTO student_title (student_id, title_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [r.id, 'helper']);
          if (s.from && !r.credit) await t.query('INSERT INTO student_title (student_id, title_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [r.id, 'relay']);
        }
      }));
    },
    saveHandoff(h) {
      return later('이어 하기', () => db.tx(async (t) => {
        await upsertStudent(t, h.by);
        await t.query('INSERT INTO handoff (id, template_id, filled_role, left_by, board, left_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
          [h.id, h.faultId, h.role, h.by.id, JSON.stringify(h.st), new Date(h.at).toISOString()]);
      }));
    },
    saveChat(m, channel) {
      return later('채팅', () => db.tx(async (t) => {
        await upsertStudent(t, { id: m.fromId, name: m.from });
        await t.query('INSERT INTO channel (name) VALUES ($1) ON CONFLICT DO NOTHING', [channel]);
        await t.query('INSERT INTO chat_message (id, channel_name, student_id, text_masked, masked, at) VALUES ($1, $2, $3, $4, $5, $6)',
          [m.id, channel, m.fromId, m.text, m.masked, new Date(m.at).toISOString()]);
      }));
    },
    saveProfile(p) {
      return later('배웠어요', () => db.tx(async (t) => {
        await upsertStudent(t, p);
        for (const c of p.learned) {
          const ok = (await t.query('SELECT 1 FROM concept WHERE id = $1', [c])).rows.length;
          if (ok) await t.query("INSERT INTO student_concept (student_id, concept_id, source) VALUES ($1, $2, 'self') ON CONFLICT DO NOTHING", [p.id, c]);
        }
      }));
    },
    saveReport(r) {
      return later('신고', () => db.tx(async (t) => {
        await upsertStudent(t, { id: r.by, name: '신고자' });
        const msg = r.messageId ? (await t.query('SELECT 1 FROM chat_message WHERE id = $1', [r.messageId])).rows.length : 0;
        await t.query('INSERT INTO report (id, reporter_id, target_id, message_id, reason, at) VALUES ($1, $2, $3, $4, $5, $6)',
          [r.id, r.by, r.target, msg ? r.messageId : null, r.reason, new Date(r.at).toISOString()]);
      }));
    },
    // 지표용 사건 (game.log) — 짝 찾기 · 판 열고 닫기
    event(kind, d) {
      return later('사건 ' + kind, () => db.tx(async (t) => {
        if (kind === 'ticketOpen') {
          await upsertStudent(t, { id: d.pid, name: d.name });
          await t.query('INSERT INTO match_ticket (id, student_id, template_id, role_wanted, knows_concept, created_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
            [d.id, d.pid, d.faultId, d.role, !!d.knows, iso(d.at)]);
        } else if (kind === 'ticketDone') {
          await t.query('UPDATE match_ticket SET session_id = $2, waited_ms = $3, expired_at = $4, cancelled = $5 WHERE id = $1',
            [d.id, d.sessionId || null, Math.max(0, Math.round(d.waitedMs || 0)), d.expired ? iso(d.at) : null, !!d.cancelled]);
        } else if (kind === 'sessionOpen') {
          const s = d.s;
          for (const p of d.people) await upsertStudent(t, p);
          await t.query('INSERT INTO channel (name) VALUES ($1) ON CONFLICT DO NOTHING', [s.channel || '가상의 섬 1채널']);
          await t.query('INSERT INTO repair_session (id, template_id, channel_name, opened_at, mixed_levels) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
            [s.id, s.faultId, s.channel || '가상의 섬 1채널', iso(s.openedAt), !!s.mixed]);
          for (const p of d.people) await t.query('INSERT INTO session_seat (session_id, student_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [s.id, p.id, p.role]);
        } else if (kind === 'seatJoin') {
          await upsertStudent(t, d.person);
          await t.query('INSERT INTO session_seat (session_id, student_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [d.s.id, d.person.id, d.person.role]);
          await t.query('UPDATE repair_session SET mixed_levels = $2 WHERE id = $1', [d.s.id, !!d.s.mixed]);
        } else if (kind === 'sessionClose') {
          await t.query('UPDATE repair_session SET closed_at = $2, outcome = $3 WHERE id = $1 AND outcome IS NULL', [d.s.id, iso(d.at), d.outcome]);
        }
      }));
    },
    // 하루 접속: 들어온 때 ~ 나간 때를 그날 체류 시간에 더한다
    visit(p, from, to) {
      return later('접속', () => db.tx(async (t) => {
        await upsertStudent(t, p);
        const day = new Date(from).toISOString().slice(0, 10);
        const sec = Math.max(0, Math.round((to - from) / 1000));
        await t.query('INSERT INTO visit (student_id, day, first_at, last_at, seconds) VALUES ($1, $2, $3, $4, $5) ' +
          'ON CONFLICT (student_id, day) DO UPDATE SET last_at = $4, seconds = visit.seconds + $5', [p.id, day, iso(from), iso(to), sec]);
      }));
    },
    // 지표 5개 (기획/17 11절). 잴 수 없는 건 '못 잼'과 까닭을 함께
    async metrics() {
      await q;
      const one = async (sql) => (await db.query(sql)).rows[0];
      const tk = await one("SELECT count(*) FILTER (WHERE NOT cancelled AND (session_id IS NOT NULL OR expired_at IS NOT NULL))::int AS done, count(*) FILTER (WHERE session_id IS NOT NULL AND (waited_ms IS NULL OR waited_ms <= 30000))::int AS met, count(*) FILTER (WHERE expired_at IS NOT NULL)::int AS timeout FROM match_ticket");
      const ss = await one("SELECT count(*) FILTER (WHERE outcome IS NOT NULL)::int AS closed, count(*) FILTER (WHERE outcome = 'solved')::int AS solved, count(*) FILTER (WHERE outcome = 'handoff')::int AS handoff, count(*) FILTER (WHERE mixed_levels)::int AS mixed, count(*)::int AS opened FROM repair_session");
      const cl = await one('SELECT COALESCE(sum(delta) FILTER (WHERE delta > 0), 0)::int AS earned, COALESCE(-sum(delta) FILTER (WHERE delta < 0), 0)::int AS spent FROM cell_ledger');
      const vs = await one('SELECT count(*)::int AS days, COALESCE(round(avg(seconds)), 0)::int AS avg_sec, count(DISTINCT student_id)::int AS kids FROM visit');
      const nc = await one('SELECT count(*)::int AS known FROM student WHERE class_weekday IS NOT NULL');
      const rate = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
      return {
        '짝 만남': { 정의: '짝 찾기 중 30초 안에 짝이 생긴 비율', 목표: 60, 값: rate(tk.met, tk.done), 분자: tk.met, 분모: tk.done, 시간끝: tk.timeout },
        '한 판 완료율': { 정의: '닫힌 판 중 통과', 목표: 70, 값: rate(ss.solved, ss.closed), 분자: ss.solved, 분모: ss.closed, 이어하기로남김: ss.handoff, 레벨섞기판: ss.mixed },
        '셀 순환': { 정의: '얻은 셀 중 쓴 비율', 목표: 50, 값: cl.earned ? rate(cl.spent, cl.earned) : null, 얻음: cl.earned, 씀: cl.spent, 메모: cl.spent ? null : '못 잼 — 셀 쓰는 곳(꾸미기 상점)이 아직 서버에 안 붙음' },
        '체류': { 정의: '하루 접속 시간 평균(초)', 목표: '600~1200', 값: vs.avg_sec, 접속일: vs.days, 아이: vs.kids },
        '수업 없는 날 접속': { 정의: '주 1회 수업 외 접속일이 주 2일 이상인 아이 비율', 목표: 40, 값: null, 메모: nc.known ? null : '못 잼 — 아이별 수업 요일이 없음 (도로버스 연동 또는 반 시범 때 받음). 접속일은 visit 표에 쌓이는 중' }
      };
    },
    async recentRecords(n = 20) {
      await q;
      const r = await db.query(
        'SELECT rr.id, rs.template_id AS fault, rr.solved_at, rr.seconds, rr.attempts, rs.mixed_levels, ' +
        "string_agg(st.display_name, ' · ' ORDER BY ss.role) AS names FROM repair_record rr " +
        'JOIN repair_session rs ON rs.id = rr.session_id JOIN session_seat ss ON ss.session_id = rs.id JOIN student st ON st.id = ss.student_id ' +
        'GROUP BY rr.id, rs.template_id, rs.mixed_levels ORDER BY rr.solved_at DESC LIMIT $1', [n]);
      return r.rows;
    },
    async close() { await q; await db.close(); }
  };
}

function iso(ms) { return new Date(ms).toISOString(); }

async function upsertStudent(t, p) {
  const lv = Number.isInteger(p.dlsLevel) ? p.dlsLevel : null;
  await t.query('INSERT INTO student (id, display_name, dls_level, last_seen_at) VALUES ($1, $2, $3, now()) ' +
    'ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, dls_level = COALESCE(EXCLUDED.dls_level, student.dls_level), last_seen_at = now()',
    [p.id, p.name || '친구', lv]);
}

async function seed(db, faults) {
  for (const l of CONCEPTS.levels) {
    await db.query('INSERT INTO level (level, track, project, kit) VALUES ($1, $2, $3, $4) ON CONFLICT (level) DO UPDATE SET project = $3, kit = $4', [l.level, l.track, l.project, l.kit]);
    for (const c of l.concepts) await db.query('INSERT INTO concept (id, level, name) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $3, level = $2', [c.id, l.level, c.name]);
  }
  for (const c of CONCEPTS.extra || []) await db.query('INSERT INTO concept (id, level, name) VALUES ($1, NULL, $2) ON CONFLICT (id) DO UPDATE SET name = $2', [c.id, c.name]);
  for (const [id, name, area] of PLACES) await db.query('INSERT INTO place (id, name, area) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $2, area = $3', [id, name, area]);
  for (const [id, name, place] of MACHINES) await db.query('INSERT INTO machine (id, name, place_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $2, place_id = $3', [id, name, place]);
  for (const [id, , , next] of MACHINES) await db.query('UPDATE machine SET next_machine_id = $2 WHERE id = $1', [id, next]);
  await db.query('INSERT INTO season (id, name, starts_on, ends_on) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING', [SEASON.id, SEASON.name, SEASON.starts_on, SEASON.ends_on]);
  for (const [m] of MACHINES) for (const n of [1, 2, 3]) await db.query('INSERT INTO stage (machine_id, season_id, stage_no) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [m, SEASON.id, n]);
  for (const [id, name, rule] of TITLES) await db.query('INSERT INTO title (id, name, rule) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $2, rule = $3', [id, name, rule]);
  for (const f of Object.values(faults)) {
    const def = (globalThis.DL && globalThis.DL.FAULT_DATA || []).find((d) => d.id === f.id) || {};
    await db.query('INSERT INTO fault_template (id, kit, machine_id, concept_id, star, title, definition, source, approved) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true) ' +
      'ON CONFLICT (id) DO UPDATE SET kit = $2, machine_id = $3, concept_id = $4, star = $5, title = $6, definition = $7',
      [f.id, f.kit || 'arduino', f.machine, f.conceptId || null, f.star, f.title, JSON.stringify(def), def.source || 'hand']);
  }
}

function memoryStore() {
  let island = null;
  const records = [];
  return {
    kind: 'memory',
    flush: async () => {},
    loadIsland: async () => island,
    saveIsland(s) { island = JSON.parse(JSON.stringify(s)); },
    saveRecord(r) { records.push(r); },
    saveHandoff() {}, saveChat() {}, saveReport() {}, saveProfile() {}, event() {}, visit() {},
    metrics: async () => ({ 메모: '메모리 저장 — 지표는 PGlite/PostgreSQL 에서' }),
    recentRecords: async (n) => records.slice(-n).reverse(),
    close: async () => {}
  };
}
