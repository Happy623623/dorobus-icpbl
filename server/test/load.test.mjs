// 부하 시험 — 한 채널 30명(채널 정원): 한 아이의 채팅이 나머지 29명에게 1초 안에 닿는가 · 31번째는 2채널 · 채널 채팅은 섞이지 않는다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { startServer } from '../index.mjs';

function client(port, name) {
  const s = connect('http://localhost:' + port, { transports: ['websocket'], forceNew: true });
  const heard = [];
  s.on('chat:post', (p) => heard.push({ p, t: Date.now() }));
  const call = (ev, p) => new Promise((r) => s.emit(ev, p, r));
  return { s, name, heard, call };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('30명 한 채널: 채팅 하나가 나머지 29명에게 1초 안', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const kids = Array.from({ length: 30 }, (_, i) => client(srv.port, '아이' + (i + 1)));
  try {
    const hs = await Promise.all(kids.map((k) => k.call('hello', { name: k.name })));
    assert.ok(hs.every((h) => h.ok));
    assert.ok(hs.every((h) => h.channel === '가상의 섬 1채널'), '30명이 한 채널');
    assert.equal(srv.game.onlineCount(), 30);
    const t0 = Date.now();
    const ack = await kids[0].call('chat:send', { text: '다들 보스 가자' });
    assert.equal(ack.ok, true);
    const deadline = t0 + 1000;
    while (Date.now() < deadline && kids.slice(1).some((k) => !k.heard.length)) await sleep(10);
    const others = kids.slice(1);
    for (const k of others) assert.equal(k.heard.length, 1, k.name + ' 받은 수 ' + k.heard.length);
    const worst = Math.max(...others.map((k) => k.heard[0].t - t0));
    console.log('       29명에게 마지막 도착까지 ' + worst + 'ms (같은 맥)');
    assert.ok(worst < 1000, '마지막 도착 ' + worst + 'ms');
    assert.ok(others.every((k) => k.heard[0].p.text === '다들 보스 가자' && k.heard[0].p.fromId === hs[0].me.id));
  } finally {
    kids.forEach((k) => k.s.close());
    await srv.close();
  }
});

test('31번째 아이는 2채널로, 채널 채팅은 섞이지 않는다', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const kids = Array.from({ length: 31 }, (_, i) => client(srv.port, '아이' + (i + 1)));
  try {
    const hs = await Promise.all(kids.map((k) => k.call('hello', { name: k.name })));
    assert.equal(hs.filter((h) => h.channel === '가상의 섬 2채널').length, 1);
    const late = kids[hs.findIndex((h) => h.channel === '가상의 섬 2채널')];
    const first = kids[hs.findIndex((h) => h.channel === '가상의 섬 1채널')];
    await first.call('chat:send', { text: '1채널 안녕' });
    await late.call('chat:send', { text: '2채널 안녕' });
    await sleep(200);
    assert.deepEqual(late.heard.map((h) => h.p.text), ['2채널 안녕']);
    assert.ok(kids.filter((k) => k !== late).every((k) => k.heard.every((h) => h.p.text === '1채널 안녕')));
  } finally {
    kids.forEach((k) => k.s.close());
    await srv.close();
  }
});
