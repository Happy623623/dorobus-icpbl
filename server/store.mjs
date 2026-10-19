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
        await t.query('INSERT INTO repair_session (id, template_id, channel_name, opened_at, closed_at, outcome, mixed_levels) VALUES ($1, $2, $3, $4, $5, $6, $7)',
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
    saveHandoff() {}, saveChat() {}, saveReport() {}, saveProfile() {},
    recentRecords: async (n) => records.slice(-n).reverse(),
    close: async () => {}
  };
}
