#!/usr/bin/env node
/* db/er.mjs — db/schema.sql 을 읽어 ER 그림(Mermaid erDiagram)을 db/ER.md 의 표시 사이에 다시 쓴다.
 *   node db/er.mjs           그림 다시 쓰기
 *   node db/er.mjs --check   ER.md 의 그림이 schema.sql 과 같은지만 (다르면 1로 끝남)
 * 그림을 손으로 그리지 않는 까닭: 발표 그림과 실제 표가 어긋나지 않게 (기획/20 6단계 "ER = DDL = 서버가 쓰는 표"). */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SQL = readFileSync(join(HERE, 'schema.sql'), 'utf8').replace(/\r\n/g, '\n');  // 윈도 autocrlf 사본
const MD = join(HERE, 'ER.md');
const START = '<!-- ER:START (db/er.mjs 가 만든다. 손으로 고치지 않는다) -->';
const END = '<!-- ER:END -->';

export function parse(sql) {
  const tables = [];
  const re = /CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\);/g;
  let m;
  while ((m = re.exec(sql))) {
    const name = m[1];
    const body = m[2].split('\n').map((l) => l.replace(/--.*$/, '').trim()).filter(Boolean).join(' ');
    // 괄호 깊이를 보며 쉼표로 나눈다
    const parts = []; let depth = 0, cur = '';
    for (const ch of body) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) parts.push(cur.trim());
    const cols = [], fks = [], uniques = [];
    let pk = [];
    for (const p of parts) {
      let mm;
      if ((mm = p.match(/^PRIMARY KEY \(([^)]+)\)/))) { pk = mm[1].split(',').map((s) => s.trim()); continue; }
      if ((mm = p.match(/^FOREIGN KEY \(([^)]+)\) REFERENCES (\w+)/))) { fks.push({ cols: mm[1].split(',').map((s) => s.trim()), ref: mm[2] }); continue; }
      if ((mm = p.match(/^UNIQUE \(([^)]+)\)/))) { uniques.push(mm[1].split(',').map((s) => s.trim())); continue; }   // 표 단위 UNIQUE — 관계가 1:1 인지 볼 때 쓴다
      if (/^(CHECK|CONSTRAINT|EXCLUDE)\b/.test(p)) continue;   // 표 단위 조건 (CHECK · 겹침 막기 EXCLUDE) — 그림에는 안 그린다
      const c = p.match(/^(\w+)\s+(\w+)/);
      if (!c) continue;
      const col = { name: c[1], type: c[2], pk: /PRIMARY KEY/.test(p), notNull: /NOT NULL|PRIMARY KEY/.test(p), unique: /\bUNIQUE\b/.test(p) };
      const r = p.match(/REFERENCES (\w+)/);
      if (r) fks.push({ cols: [col.name], ref: r[1] });
      cols.push(col);
    }
    pk.forEach((k) => { const c = cols.find((x) => x.name === k); if (c) { c.pk = true; c.notNull = true; } });
    tables.push({ name, cols, fks, uniques });
  }
  const views = [...sql.matchAll(/CREATE OR REPLACE VIEW (\w+)/g)].map((v) => v[1]);
  return { tables, views };
}

// 발표용 나눠 보기 — 게임 고리 칸마다 한 장 (기획/34 'DB 장': 고리 한 칸 = 표 묶음 하나). 묶음마다 그 표(칸까지) + 이웃 표(이름만)
export const GROUPS = [
  { title: '① 미니게임 → ② 스킬 → ③ QWER 장착', tables: ['minigame', 'minigame_run', 'skill', 'student_skill', 'loadout'] },
  { title: '④ 월드 보스 · ⑤ 퀴즈 땅', tables: ['boss_month', 'raid', 'raid_member', 'quiz_question', 'quiz_choice', 'quiz_answer'] },
  { title: '⑥ 보상', tables: ['reward_rule', 'cell_ledger', 'mailbox', 'mailbox_item', 'cosmetic', 'student_cosmetic'] },
  { title: '바탕 · 다시 왔나 · 안전 · 칭호 (이어서 쓰는 표)', tables: ['student', 'channel', 'chat_message', 'report', 'report_message', 'report_student', 'visit', 'title', 'student_title'] }
];

export function mermaid({ tables }, only = null) {
  const L = ['erDiagram'];
  if (only) {
    const inGroup = new Set(only);
    const near = new Set();
    for (const t of tables) for (const f of t.fks) {
      if (inGroup.has(t.name) && !inGroup.has(f.ref)) near.add(f.ref);
      if (inGroup.has(f.ref) && !inGroup.has(t.name)) near.add(t.name);
    }
    const keep = tables.filter((t) => inGroup.has(t.name) || near.has(t.name))
      .map((t) => (inGroup.has(t.name) ? t : { ...t, cols: [], stub: true }));
    const names = new Set(keep.map((t) => t.name));
    return mermaid({ tables: keep.map((t) => ({ ...t, fks: (tables.find((x) => x.name === t.name).fks || []).filter((f) => names.has(f.ref) && (inGroup.has(t.name) || inGroup.has(f.ref))), cols: t.stub ? tables.find((x) => x.name === t.name).cols : t.cols, stub: t.stub })) });
  }
  const fkCols = (t) => new Set(t.fks.flatMap((f) => f.cols));
  for (const t of tables) {
    const fk = fkCols(t);
    if (t.stub) continue;   // 이웃 표는 관계 선으로만 (칸 없이 이름만 보인다)
    L.push('  ' + t.name + ' {');
    for (const c of t.cols) {
      const keys = [c.pk ? 'PK' : null, fk.has(c.name) ? 'FK' : null].filter(Boolean).join(', ');
      L.push('    ' + c.type + ' ' + c.name + (keys ? ' ' + keys : ''));
    }
    L.push('  }');
  }
  for (const t of tables) {
    for (const f of t.fks) {
      if (f.ref === t.name && f.cols.length === 1) { L.push('  ' + t.name + ' |o--o| ' + t.name + ' : "' + f.cols[0] + '"'); continue; }
      const cols = f.cols.map((n) => t.cols.find((c) => c.name === n)).filter(Boolean);
      const required = cols.every((c) => c.notNull);
      const same = (u) => u.length === f.cols.length && u.every((n) => f.cols.includes(n));
      const one = (cols.length === 1 && cols[0].unique) || (t.uniques || []).some(same);
      const pkWhole = cols.length && cols.every((c) => c.pk) && t.cols.filter((c) => c.pk).length === cols.length;
      const left = required ? '||' : '|o';
      const right = one || pkWhole ? 'o|' : 'o{';
      L.push('  ' + f.ref + ' ' + left + '--' + right + ' ' + t.name + ' : "' + f.cols.join(', ') + '"');
    }
  }
  return L.join('\n');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const parsed = parse(SQL);
  const covered = GROUPS.flatMap((g) => g.tables);
  const missing = parsed.tables.map((t) => t.name).filter((n) => !covered.includes(n));
  if (missing.length) { console.error('나눠 보기 묶음에 없는 표: ' + missing.join(', ')); process.exit(1); }
  const parts = GROUPS.map((g) => '### ' + g.title + '\n\n```mermaid\n' + mermaid(parsed, g.tables) + '\n```');
  const block = START + '\n\n## 발표용 나눠 보기\n\n' + parts.join('\n\n') + '\n\n## 전체\n\n```mermaid\n' + mermaid(parsed) + '\n```\n\n표 ' + parsed.tables.length + '개 · 뷰 ' + parsed.views.length + '개(' + parsed.views.join(', ') + ') · 관계 ' + parsed.tables.reduce((n, t) => n + t.fks.length, 0) + '개\n\n' + END;
  const md = readFileSync(MD, 'utf8');
  const a = md.indexOf(START), b = md.indexOf(END);
  if (a < 0 || b < 0) { console.error('ER.md 에 표시가 없습니다'); process.exit(1); }
  const next = md.slice(0, a) + block + md.slice(b + END.length);
  if (process.argv.includes('--check')) {
    if (next.replace(/\r\n/g, '\n') !== md.replace(/\r\n/g, '\n')) {  // 윈도 autocrlf 사본도 같게
      console.error('ER.md 그림이 schema.sql 과 다릅니다. node db/er.mjs 를 돌리세요.'); process.exit(1); }
    console.log('ER.md 최신 · 표 ' + parsed.tables.length + '개');
  } else {
    writeFileSync(MD, next);
    console.log('ER.md 다시 씀 · 표 ' + parsed.tables.length + '개 · 관계 ' + parsed.tables.reduce((n, t) => n + t.fks.length, 0) + '개');
  }
}
