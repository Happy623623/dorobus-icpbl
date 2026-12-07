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
  ['harmonia', '하모니아', placeOf('harmonia'), null],
  ['sign', '전광판', placeOf('sign'), null]
];
const TITLES = [
  ['helper', '도우미', '그 자리 분야 Lv.5 이상으로, 그 분야가 아직 낮은 짝과 함께 통과'],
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
      const r = await db.query('SELECT machines, bulb_names, bulb_grades, handoffs FROM island_snapshot WHERE id = 1');
      const row = r.rows[0];
      return row ? { machines: row.machines, bulbNames: row.bulb_names, bulbGrades: row.bulb_grades || {}, handoffs: row.handoffs } : null;
    },
    saveIsland(state) {
      return later('섬 상태', () => db.query(
        'INSERT INTO island_snapshot (id, machines, bulb_names, bulb_grades, handoffs, saved_at) VALUES (1, $1, $2, $3, $4, now()) ' +
        'ON CONFLICT (id) DO UPDATE SET machines = $1, bulb_names = $2, bulb_grades = $3, handoffs = $4, saved_at = now()',
        [JSON.stringify(state.machines), JSON.stringify(state.bulbNames || {}), JSON.stringify(state.bulbGrades || {}), JSON.stringify(state.handoffs || [])]));
    },
    saveRecord(record, s, rewards) {
      return later('기록', () => db.tx(async (t) => {
        for (const r of rewards) await upsertStudent(t, r);
        const at = new Date(record.at).toISOString();
        await t.query('INSERT INTO channel (name) VALUES ($1) ON CONFLICT DO NOTHING', [s.channel || '가상의 섬 1채널']);
        await t.query('INSERT INTO repair_session (id, template_id, channel_name, opened_at, closed_at, outcome) VALUES ($1, $2, $3, $4, $5, $6) ' +
          'ON CONFLICT (id) DO UPDATE SET closed_at = $5, outcome = $6',
          [s.id, s.faultId, s.channel || '가상의 섬 1채널', new Date(s.openedAt).toISOString(), at, 'solved']);
        // 자리마다 힌트 수 · 등급 (사람마다 따로). 이어 하기로 이름만 남은 앞사람은 등급 없음
        for (const r of rewards) {
          await t.query('INSERT INTO session_seat (session_id, student_id, role, hints, grade) VALUES ($1, $2, $3, $4, $5) ' +
            'ON CONFLICT (session_id, student_id) DO UPDATE SET hints = $4, grade = $5',
            [s.id, r.id, r.role || 'code', r.hints || 0, r.grade || null]);
        }
        for (const a of s.rounds) {
          const res = a.pass ? null : (a.text.match(/— (코드|연결|부품|출력)에서/) || [])[1];
          const cell = { 코드: 'code', 연결: 'link', 부품: 'parts', 출력: 'output' }[res] || null;
          await t.query('INSERT INTO attempt (session_id, round, pass, stop_cell, why, log_line) VALUES ($1, $2, $3, $4, $5, $6)', [s.id, a.n, a.pass, cell, a.why, a.text]);
        }
        await t.query('INSERT INTO repair_record (id, session_id, solved_at, seconds, attempts) VALUES ($1, $2, $3, $4, $5)', [record.id, s.id, at, record.seconds, record.attempts]);
        if (record.machine === 'wheel' && record.target && record.target.line) {
          const g = record.grade || 'B';
          if (record.upgrade) {
            // 다시 고쳐 빛을 올렸다 — 더 높을 때만 바꾼다 (내려가지 않음)
            await t.query("UPDATE light_point SET grade = $5 WHERE machine_id = $1 AND season_id = $2 AND stage_no = 1 AND line = $3 AND bulb = $4 " +
              "AND (CASE grade WHEN 'S' THEN 3 WHEN 'A' THEN 2 ELSE 1 END) < (CASE $5::text WHEN 'S' THEN 3 WHEN 'A' THEN 2 ELSE 1 END)",
              ['wheel', SEASON.id, record.target.line, record.target.bulb, g]);
          } else {
            await t.query('INSERT INTO light_point (machine_id, season_id, stage_no, line, bulb, record_id, grade) VALUES ($1, $2, 1, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
              ['wheel', SEASON.id, record.target.line, record.target.bulb, record.id, g]);
          }
        }
        if (s.handoffId) await t.query('INSERT INTO handoff_take (handoff_id, session_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [s.handoffId, s.id]);
        for (const r of rewards) {
          // 능력치: 그 자리 분야 경험치 · 빛 조각 (하루 제한 없음). 서버가 가진 값(시연 처음 값 포함)을 그대로 적는다
          if (r.field && r.xpTotal != null) {
            await t.query('INSERT INTO player_stat (player_id, field, xp) VALUES ($1, $2, $3) ON CONFLICT (player_id, field) DO UPDATE SET xp = $3',
              [r.id, r.field, r.xpTotal]);
          }
          if (r.shardsTotal != null) await t.query('UPDATE student SET shards = $2 WHERE id = $1', [r.id, r.shardsTotal]);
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
    saveReport(r) {
      return later('신고', () => db.tx(async (t) => {
        await upsertStudent(t, { id: r.by, name: '신고자' });
        const msg = r.messageId ? (await t.query('SELECT 1 FROM chat_message WHERE id = $1', [r.messageId])).rows.length : 0;
        await t.query('INSERT INTO report (id, reporter_id, reason, at) VALUES ($1, $2, $3, $4)', [r.id, r.by, r.reason, new Date(r.at).toISOString()]);
        // 대상은 메시지 또는 사람 중 하나 (BCNF 로 나눈 표). 메시지 신고면 작성자는 chat_message 에서 나온다
        if (msg) await t.query('INSERT INTO report_message (report_id, message_id) VALUES ($1, $2)', [r.id, r.messageId]);
        else if (r.target) {
          await t.query("INSERT INTO student (id, display_name) VALUES ($1, '신고 대상') ON CONFLICT DO NOTHING", [r.target]);
          await t.query('INSERT INTO report_student (report_id, student_id) VALUES ($1, $2)', [r.id, r.target]);
        }
      }));
    },
    // 지표용 사건 (game.log) — 짝 찾기 · 판 열고 닫기
    event(kind, d) {
      return later('사건 ' + kind, () => db.tx(async (t) => {
        if (kind === 'ticketOpen') {
          await upsertStudent(t, { id: d.pid, name: d.name });
          await t.query('INSERT INTO match_ticket (id, student_id, template_id, role_wanted, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
            [d.id, d.pid, d.faultId, d.role, iso(d.at)]);
        } else if (kind === 'ticketDone') {
          await t.query('INSERT INTO match_result (ticket_id, session_id, waited_ms, expired_at, cancelled) VALUES ($1, $2, $3, $4, $5) ' +
            'ON CONFLICT (ticket_id) DO UPDATE SET session_id = EXCLUDED.session_id, waited_ms = EXCLUDED.waited_ms, expired_at = EXCLUDED.expired_at, cancelled = EXCLUDED.cancelled',
            [d.id, d.sessionId || null, Math.max(0, Math.round(d.waitedMs || 0)), d.expired ? iso(d.at) : null, !!d.cancelled]);
        } else if (kind === 'sessionOpen') {
          const s = d.s;
          for (const p of d.people) await upsertStudent(t, p);
          await t.query('INSERT INTO channel (name) VALUES ($1) ON CONFLICT DO NOTHING', [s.channel || '가상의 섬 1채널']);
          await t.query('INSERT INTO repair_session (id, template_id, channel_name, opened_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
            [s.id, s.faultId, s.channel || '가상의 섬 1채널', iso(s.openedAt)]);
          for (const p of d.people) await t.query('INSERT INTO session_seat (session_id, student_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [s.id, p.id, p.role]);
        } else if (kind === 'seatJoin') {
          await upsertStudent(t, d.person);
          await t.query('INSERT INTO session_seat (session_id, student_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [d.s.id, d.person.id, d.person.role]);
        } else if (kind === 'sessionClose') {
          await t.query('UPDATE repair_session SET closed_at = $2, outcome = $3 WHERE id = $1 AND outcome IS NULL', [d.s.id, iso(d.at), d.outcome]);
        }
      }));
    },
    // 하루 접속: 들어온 때 ~ 나간 때를 그날 체류 시간에 더한다
    visit(p, from, to) {
      return later('접속', () => db.tx(async (t) => {
        await upsertStudent(t, p);
        const sec = Math.max(0, Math.round((to - from) / 1000));
        // 하루 한 줄: 날짜는 칸이 아니라 first_at 의 UTC 날짜 (schema.sql visit_student_day_idx)
        await t.query('INSERT INTO visit (student_id, first_at, last_at, seconds) VALUES ($1, $2, $3, $4) ' +
          "ON CONFLICT (student_id, ((first_at AT TIME ZONE 'UTC')::date)) DO UPDATE SET last_at = EXCLUDED.last_at, seconds = visit.seconds + EXCLUDED.seconds", [p.id, iso(from), iso(to), sec]);
      }));
    },
    // 지표 5개 (기획/17 11절). 잴 수 없는 건 '못 잼'과 까닭을 함께
    async metrics() {
      await q;
      const one = async (sql) => (await db.query(sql)).rows[0];
      const tk = await one("SELECT count(*) FILTER (WHERE NOT cancelled AND (session_id IS NOT NULL OR expired_at IS NOT NULL))::int AS done, count(*) FILTER (WHERE session_id IS NOT NULL AND (waited_ms IS NULL OR waited_ms <= 30000))::int AS met, count(*) FILTER (WHERE expired_at IS NOT NULL)::int AS timeout FROM match_result");
      const ss = await one("SELECT count(*) FILTER (WHERE outcome IS NOT NULL)::int AS closed, count(*) FILTER (WHERE outcome = 'solved')::int AS solved, count(*) FILTER (WHERE outcome = 'handoff')::int AS handoff, count(*)::int AS opened FROM repair_session");
      const gr = await one("SELECT count(*) FILTER (WHERE grade = 'S')::int AS s, count(*) FILTER (WHERE grade = 'A')::int AS a, count(*) FILTER (WHERE grade = 'B')::int AS b FROM session_seat");
      const cl = await one('SELECT COALESCE(sum(delta) FILTER (WHERE delta > 0), 0)::int AS earned, COALESCE(-sum(delta) FILTER (WHERE delta < 0), 0)::int AS spent FROM cell_ledger');
      const vs = await one('SELECT count(*)::int AS days, COALESCE(round(avg(seconds)), 0)::int AS avg_sec, count(DISTINCT student_id)::int AS kids FROM visit_day');
      // 최근 7일(기록된 마지막 날 기준) 안에 2일 이상 들어온 아이 비율
      const wk = await one('SELECT count(*)::int AS kids, count(*) FILTER (WHERE d >= 2)::int AS twice FROM (SELECT student_id, count(DISTINCT day) AS d FROM visit_day WHERE day > (SELECT max(day) FROM visit_day) - 7 GROUP BY student_id) x');
      const rate = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
      return {
        '짝 만남': { 정의: '짝 찾기 중 30초 안에 짝이 생긴 비율', 목표: 60, 값: rate(tk.met, tk.done), 분자: tk.met, 분모: tk.done, 시간끝: tk.timeout },
        '한 판 완료율': { 정의: '닫힌 판 중 통과', 목표: 70, 값: rate(ss.solved, ss.closed), 분자: ss.solved, 분모: ss.closed, 이어하기로남김: ss.handoff, 등급: { S: gr.s, A: gr.a, B: gr.b } },
        '셀 순환': { 정의: '얻은 셀 중 쓴 비율', 목표: 50, 값: cl.earned ? rate(cl.spent, cl.earned) : null, 얻음: cl.earned, 씀: cl.spent, 메모: cl.spent ? null : '못 잼 — 셀 쓰는 곳(꾸미기 상점)이 아직 서버에 안 붙음' },
        '체류': { 정의: '하루 접속 시간 평균(초)', 목표: '600~1200', 값: vs.avg_sec, 접속일: vs.days, 아이: vs.kids },
        '주 2일 이상 접속': { 정의: '최근 7일 안에 2일 이상 들어온 아이 비율', 목표: 40, 값: rate(wk.twice, wk.kids), 분자: wk.twice, 분모: wk.kids }
      };
    },
    async recentRecords(n = 20) {
      await q;
      const r = await db.query(
        'SELECT rr.id, rs.template_id AS fault, rr.solved_at, rr.seconds, rr.attempts, ' +
        "string_agg(st.display_name, ' · ' ORDER BY ss.role) AS names, string_agg(COALESCE(ss.grade, '-'), '' ORDER BY ss.role) AS grades FROM repair_record rr " +
        'JOIN repair_session rs ON rs.id = rr.session_id JOIN session_seat ss ON ss.session_id = rs.id JOIN student st ON st.id = ss.student_id ' +
        'GROUP BY rr.id, rs.template_id ORDER BY rr.solved_at DESC LIMIT $1', [n]);
      return r.rows;
    },
    async close() { await q; await db.close(); }
  };
}

function iso(ms) { return new Date(ms).toISOString(); }

async function upsertStudent(t, p) {
  await t.query('INSERT INTO student (id, display_name, last_seen_at) VALUES ($1, $2, now()) ' +
    'ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, last_seen_at = now()',
    [p.id, p.name || '친구']);
}

async function seed(db, faults) {
  // 개념 표: 분야 4칸 묶음 (concepts.json 의 fields)
  for (const [field, list] of Object.entries(CONCEPTS.fields)) {
    for (const c of list) await db.query('INSERT INTO concept (id, field, name) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $3, field = $2', [c.id, field, c.name]);
  }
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
    saveHandoff() {}, saveChat() {}, saveReport() {}, event() {}, visit() {},
    metrics: async () => ({ 메모: '메모리 저장 — 지표는 PGlite/PostgreSQL 에서' }),
    recentRecords: async (n) => records.slice(-n).reverse(),
    close: async () => {}
  };
}
