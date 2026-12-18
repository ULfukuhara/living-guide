import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDays, trashToday } from '../../v4/trash-today.js';

// 2026-12-18 is a Friday. Times are given in UTC; the guide uses Japan time.
const jst = (y, m, d, h = 9) => new Date(Date.UTC(y, m - 1, d, h - 9));

test('parses weekly and nth-weekday patterns, rejects the rest', () => {
  assert.deepEqual(parseDays('火曜日・金曜日'), { weekdays: [2, 5] });
  assert.deepEqual(parseDays('月・金曜日'), { weekdays: [1, 5] });
  assert.deepEqual(parseDays('火曜日 金曜日'), { weekdays: [2, 5] });
  assert.deepEqual(parseDays('木曜日'), { weekdays: [4] });
  assert.deepEqual(parseDays('第1・第3水曜日'), { weekdays: [3], nth: [1, 3] });
  assert.deepEqual(parseDays('第２・４月曜日'), { weekdays: [1], nth: [2, 4] });
  for (const text of ['第3金曜日（事前申込み）', '公式カレンダーで確認', '水曜日（コミュニティ回収）', '火・金曜日（朝8時30分まで）', '']) assert.equal(parseDays(text), null, text);
});

const collection = { calendarUrl: 'https://example.jp/cal', schedule: [
  { label: '可燃ごみ', days: '火曜日・金曜日' },
  { label: 'プラスチック製容器包装', days: '月曜日' },
  { label: '資源', days: '第1・第3水曜日' },
  { label: '粗大ごみ', days: '第3金曜日（事前申込み）' }
] };

test('today and the next collection', () => {
  const r = trashToday(collection, jst(2026, 12, 18));
  assert.equal(r.state, 'days');
  assert.deepEqual(r.today, { month: 12, day: 18, weekday: '金', labels: ['可燃ごみ'] });
  assert.deepEqual(r.next, { month: 12, day: 21, weekday: '月', labels: ['プラスチック製容器包装'] });
});

test('no collection today shows the next one only', () => {
  const r = trashToday(collection, jst(2026, 12, 19));
  assert.deepEqual(r.today, { month: 12, day: 19, weekday: '土', labels: [] });
  assert.equal(r.next.day, 21);
});

test('nth weekday counts within the month', () => {
  const r = trashToday(collection, jst(2027, 2, 3)); // first Wednesday of February
  assert.deepEqual(r.today.labels, ['資源']);
});

test('uses Japan time near midnight', () => {
  assert.equal(trashToday(collection, new Date(Date.UTC(2026, 11, 17, 15, 30))).today.day, 18); // 00:30 JST on the 18th
});

test('year-end and new-year period sends people to the calendar', () => {
  for (const [m, d] of [[12, 28], [12, 31], [1, 1], [1, 4]]) assert.equal(trashToday(collection, jst(m === 12 ? 2026 : 2027, m, d)).state, 'calendar', `${m}/${d}`);
  assert.equal(trashToday(collection, jst(2027, 1, 5)).state, 'days');
});

test('a next collection inside the year-end period is not shown', () => {
  const r = trashToday(collection, jst(2026, 12, 26)); // Saturday; next would be Monday 28th
  assert.equal(r.state, 'days');
  assert.equal(r.next, null);
});

test('no computable rows or no collection', () => {
  assert.equal(trashToday({ schedule: [{ label: '燃やすごみ', days: '公式カレンダーで確認' }] }, jst(2026, 12, 18)), null);
  assert.equal(trashToday(null, jst(2026, 12, 18)), null);
});
