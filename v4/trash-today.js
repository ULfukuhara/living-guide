// "Today" card for the V4 home: collection days computed from the confirmed weekly schedule.
// Only plain weekly or nth-weekday rows are used; anything with a note, a calendar or an
// application requirement is left to the full table. Holidays are not modelled, so the card
// always points to the official calendar, and the year-end period is never computed.
const WEEKDAYS = '日月火水木金土';
const DIGITS = { '１': '1', '２': '2', '３': '3', '４': '4', '５': '5' };

export function parseDays(text) {
  const value = String(text || '').trim().replace(/[１-５]/g, c => DIGITS[c]);
  let m = value.match(/^第([1-5](?:・第?[1-5])*)([日月火水木金土])曜日$/);
  if (m) return { weekdays: [WEEKDAYS.indexOf(m[2])], nth: m[1].split('・').map(n => Number(n.replace('第', ''))) };
  m = value.match(/^([日月火水木金土](?:曜日)?(?:[・ ][日月火水木金土](?:曜日)?)*)$/);
  if (!m || !value.endsWith('曜日')) return null;
  const days = value.split(/[・ ]/).map(part => part.replace('曜日', ''));
  if (!days.every(day => day.length === 1)) return null;
  return { weekdays: days.map(day => WEEKDAYS.indexOf(day)).sort((a, b) => a - b) };
}

// Japan has no daylight saving time: a fixed +9 hours gives the local calendar date.
const japanDay = (now, offsetDays = 0) => {
  const d = new Date(now.getTime() + 9 * 3600e3 + offsetDays * 86400e3);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
};
const yearEnd = ({ month, day }) => (month === 12 && day >= 28) || (month === 1 && day <= 4);
const matches = (rule, date) => rule.weekdays.includes(date.weekday) && (!rule.nth || rule.nth.includes(Math.ceil(date.day / 7)));
const summary = (date, labels) => ({ month: date.month, day: date.day, weekday: WEEKDAYS[date.weekday], labels });

export function trashToday(collection, now = new Date()) {
  const rows = (collection?.schedule || []).map(row => ({ label: row.label, rule: parseDays(row.days) })).filter(row => row.rule);
  if (!rows.length) return null;
  const today = japanDay(now);
  if (yearEnd(today)) return { state: 'calendar', calendarUrl: collection.calendarUrl || '' };
  const labelsOn = date => rows.filter(row => matches(row.rule, date)).map(row => row.label);
  let next = null;
  for (let offset = 1; offset <= 31; offset++) {
    const date = japanDay(now, offset);
    if (yearEnd(date)) break;
    const labels = labelsOn(date);
    if (labels.length) { next = summary(date, labels); break; }
  }
  return { state: 'days', today: summary(today, labelsOn(today)), next, calendarUrl: collection.calendarUrl || '' };
}
