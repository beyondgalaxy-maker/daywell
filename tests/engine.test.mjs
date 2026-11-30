import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

const TODAY = '2026-11-16'; // a Monday

const mk = (fields) => E.normalizeTask({ createdAt: Date.parse('2026-11-16T12:00:00'), ...fields }, TODAY);
const state = (tasks, log = []) => ({ tasks, log, meta: {}, shared: {} });
const entry = (task, day, extra = {}) => ({ id: E.uid('l'), task: task.id, day, at: `${day}T12:00:00.000Z`, updatedAt: 1, ...extra });

test('day math', () => {
  assert.equal(E.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(E.addDays('2026-03-08', 1), '2026-03-09'); // US DST change
  assert.equal(E.diffDays('2026-11-16', '2026-11-20'), 4);
  assert.equal(E.weekday(TODAY), 1);
  assert.equal(E.startOfWeek('2026-11-22', 1), '2026-11-16');
  assert.equal(E.startOfWeek('2026-11-22', 0), '2026-11-22');
  assert.equal(E.todayKey(new Date(2026, 10, 17, 2, 30), 4), '2026-11-16');
  assert.equal(E.todayKey(new Date(2026, 10, 17, 5, 0), 4), '2026-11-17');
  assert.ok(E.isKey('2028-02-29'));
  assert.ok(!E.isKey('2026-02-29'));
});

test('formatting', () => {
  assert.equal(E.fmtEst(30, 60), '30–60m');
  assert.equal(E.fmtEst(120, 180), '2–3h');
  assert.equal(E.fmtEst(45, 45), '45m');
  assert.equal(E.fmtEst(90, 90), '1h 30m');
  assert.equal(E.fmtTime('15:30'), '3:30 PM');
  assert.equal(E.fmtRelDay('2026-11-17', TODAY), 'Tomorrow');
  assert.equal(E.fmtRelDay('2026-11-20', TODAY), 'Fri');
  assert.equal(E.describeRepeat({ kind: 'weekly', days: [0, 1, 3] }), 'Every Mon, Wed, Sun');
  assert.equal(E.describeRepeat({ kind: 'interval', every: 14 }), 'Every 2 weeks');
  assert.equal(E.cleanTitle('iPhone repair'), 'iPhone repair');
  assert.equal(E.cleanTitle('cut nails'), 'Cut nails');
});

test('resolveDate', () => {
  assert.equal(E.resolveDate('tomorrow', TODAY), '2026-11-17');
  assert.equal(E.resolveDate('friday', TODAY), '2026-11-20');
  assert.equal(E.resolveDate('monday', TODAY), '2026-11-23');
  assert.equal(E.resolveDate('this monday', TODAY), TODAY);
  assert.equal(E.resolveDate('next friday', TODAY), '2026-11-27');
  assert.equal(E.resolveDate('next week', TODAY), '2026-11-23');
  assert.equal(E.resolveDate('this weekend', TODAY), '2026-11-21');
  assert.equal(E.resolveDate('in 3 days', TODAY), '2026-11-19');
  assert.equal(E.resolveDate('in a few days', TODAY), '2026-11-19');
  assert.equal(E.resolveDate('11/20', TODAY), '2026-11-20');
  assert.equal(E.resolveDate('1/5', TODAY), '2027-01-05');
  assert.equal(E.resolveDate('nov 30th', TODAY), '2026-11-30');
  assert.equal(E.resolveDate('3 dec', TODAY), '2026-12-03');
  assert.equal(E.resolveDate('end of month', TODAY), '2026-11-30');
  assert.equal(E.resolveDate('banana', TODAY), null);
});

test('parseQuick reads trailing details only', () => {
  const p = (s) => E.parseQuick(s, TODAY);
  let r = p('call mom tomorrow at 3pm 15m p2 #family');
  assert.deepEqual([r.title, r.date, r.time, r.estMin, r.priority, r.area], ['Call mom', '2026-11-17', '15:00', 15, 2, 'Family']);
  r = p('Piano every day 30-60m');
  assert.deepEqual([r.title, r.repeat, r.estMin, r.estMax], ['Piano', { kind: 'daily' }, 30, 60]);
  r = p('Step 2-3h');
  assert.deepEqual([r.title, r.estMin, r.estMax], ['Step', 120, 180]);
  r = p('Essay due friday p2');
  assert.deepEqual([r.title, r.deadline, r.priority], ['Essay', '2026-11-20', 2]);
  r = p('Read for 30 min');
  assert.deepEqual([r.title, r.estMin], ['Read', 30]);
  r = p('Laundry 1h 30m');
  assert.equal(r.estMin, 90);
  r = p('Watch 3 hours of lectures');
  assert.deepEqual([r.title, r.estMin], ['Watch 3 hours of lectures', null]);
  r = p('SAT exam prep');
  assert.deepEqual([r.title, r.date], ['SAT exam prep', null]);
  r = p('call mom fri');
  assert.equal(r.date, '2026-11-20');
  r = p('Run every mon, wed and fri');
  assert.deepEqual(r.repeat, { kind: 'weekly', days: [1, 3, 5] });
  r = p('Cut nails every 2 weeks');
  assert.deepEqual(r.repeat, { kind: 'interval', every: 14 });
  r = p('Laundry weekly');
  assert.deepEqual(r.repeat, { kind: 'weekflex' });
  r = p('Pay rent every 1st');
  assert.deepEqual(r.repeat, { kind: 'monthly', dom: 1 });
  r = p('Gym mondays');
  assert.deepEqual(r.repeat, { kind: 'weekly', days: [1] });
  r = p('Call mom tomorrow.');
  assert.deepEqual([r.title, r.date], ['Call mom', '2026-11-17']);
  r = p('tomorrow');
  assert.deepEqual([r.title, r.date], ['Tomorrow', null]);
  r = p('Email professors about projects');
  assert.deepEqual(r.chips, []);
  r = p('School optional');
  assert.equal(r.optional, true);
  r = p('Meet Sam at 3pm on friday');
  assert.deepEqual([r.title, r.time, r.date], ['Meet Sam', '15:00', '2026-11-20']);
});

test('one-time tasks roll over softly; deadlines are hard', () => {
  const a = mk({ title: 'Planned last week', date: '2026-11-10' });
  const b = mk({ title: 'Due yesterday', deadline: '2026-11-15' });
  const c = mk({ title: 'Anytime' });
  const d = mk({ title: 'Friday', date: '2026-11-20' });
  const e = mk({ title: 'Due Friday, no date', deadline: '2026-11-20' });
  const s = state([a, b, c, d, e]);
  const idx = E.buildIndex(s.log);
  const today = E.dayItems(s, idx, TODAY, TODAY);
  assert.deepEqual(today.map((i) => i.t.title).sort(), ['Due yesterday', 'Planned last week']);
  assert.equal(today.find((i) => i.t.title === 'Planned last week').carried, '2026-11-10');
  const fri = E.dayItems(s, idx, '2026-11-20', TODAY);
  assert.deepEqual(fri.map((i) => i.t.title).sort(), ['Due Friday, no date', 'Friday']);
  assert.ok(fri.find((i) => i.t.title === 'Due Friday, no date').dueOnly);
});

test('daily routines: one check per day, misses never stack', () => {
  const t = mk({ title: 'Piano', repeat: { kind: 'daily' }, start: '2026-11-10' });
  const s = state([t], [entry(t, '2026-11-14')]);
  const idx = E.buildIndex(s.log);
  assert.equal(E.dayItems(s, idx, TODAY, TODAY)[0].status, 'open');
  assert.equal(E.dayItems(s, idx, '2026-11-15', TODAY)[0].status, 'miss');
  assert.equal(E.dayItems(s, idx, '2026-11-14', TODAY)[0].status, 'done');
  assert.equal(E.dayItems(s, idx, '2026-11-09', TODAY).length, 0); // before it existed
  assert.equal(E.dayItems(s, idx, '2026-11-25', TODAY)[0].status, 'open');
});

test('weekly on a day carries over until the next occurrence', () => {
  const t = mk({ title: 'Laundry', repeat: { kind: 'weekly', days: [6] }, start: '2026-11-01' }); // Saturdays
  let s = state([t]);
  let idx = E.buildIndex(s.log);
  const it = E.dayItems(s, idx, TODAY, TODAY)[0];
  assert.equal(it.carried, '2026-11-14');
  s = state([t], [entry(t, '2026-11-15')]); // done on Sunday
  idx = E.buildIndex(s.log);
  assert.equal(E.dayItems(s, idx, TODAY, TODAY).length, 0);
  assert.equal(E.dayItems(s, idx, '2026-11-21', TODAY).length, 1);
  assert.equal(E.streak(t, idx, TODAY), 1);
});

test('once-a-week tasks surface late in the week or when planned', () => {
  const t = mk({ title: 'Call grandma', repeat: { kind: 'weekflex' } });
  let s = state([t]);
  let idx = E.buildIndex(s.log);
  assert.equal(E.dayItems(s, idx, TODAY, TODAY).length, 0);
  assert.equal(E.dayItems(s, idx, '2026-11-21', '2026-11-21').length, 1); // Saturday: 1 day left
  t.plan = TODAY;
  assert.equal(E.dayItems(s, idx, TODAY, TODAY).length, 1);
  s = state([t], [entry(t, TODAY)]);
  idx = E.buildIndex(s.log);
  assert.equal(E.dayItems(s, idx, '2026-11-18', '2026-11-18').length, 0);
});

test('every-N-days tasks are due N days after the last time', () => {
  const t = mk({ title: 'Cut nails', repeat: { kind: 'interval', every: 10 }, start: '2026-10-01' });
  const s = state([t], [entry(t, '2026-11-01')]);
  const idx = E.buildIndex(s.log);
  assert.equal(E.intervalDue(t, idx), '2026-11-11');
  const it = E.dayItems(s, idx, TODAY, TODAY)[0];
  assert.equal(it.lateDays, 5);
  const sc = E.scoreTask(t, { today: TODAY, idx });
  assert.equal(sc.reason, 'Last done 2 weeks ago');
  const sug = E.suggestions(state([mk({ title: 'x', repeat: { kind: 'interval', every: 3 }, start: TODAY })], []), E.buildIndex([]), TODAY, new Set());
  assert.equal(sug.length, 1);
});

test('monthly', () => {
  const t = mk({ title: 'Rent', repeat: { kind: 'monthly', dom: 31 }, start: '2026-01-01' });
  assert.ok(E.scheduledOn(t, '2026-11-30'));
  assert.ok(!E.scheduledOn(t, '2026-11-29'));
});

test('suggestions push neglected and due-soon work', () => {
  const old = mk({ title: 'Clean garage', createdAt: Date.parse('2026-10-10T12:00:00') });
  const soon = mk({ title: 'Bio report', deadline: '2026-11-18' });
  const fresh = mk({ title: 'Someday thing', priority: 4 });
  const s = state([old, soon, fresh]);
  const sug = E.suggestions(s, E.buildIndex([]), TODAY, new Set());
  assert.deepEqual(sug.map((x) => x.t.title), ['Bio report', 'Clean garage']);
  assert.equal(sug[1].reason, 'Waiting 5 weeks');
});

test('ordering keeps saved order and lifts urgent newcomers', () => {
  const a = mk({ title: 'A' });
  const b = mk({ title: 'B' });
  const urgent = mk({ title: 'Urgent', priority: 1 });
  const s = { ...state([a, b, urgent]), meta: { order: { [TODAY]: { ids: [b.id, a.id], at: 1 } } } };
  const items = [a, b, urgent].map((t) => ({ t, id: t.id, status: 'open' }));
  const out = E.orderOpen(items, TODAY, s, { today: TODAY, idx: E.buildIndex([]) });
  assert.deepEqual(out.map((i) => i.t.title), ['Urgent', 'B', 'A']);
});

test('free time subtracts calendar events', () => {
  const ev = (s, e) => ({ start: new Date(2026, 10, 16, ...s).toISOString(), end: new Date(2026, 10, 16, ...e).toISOString() });
  const f = E.freeTime({ D: TODAY, dayStart: '08:00', dayEnd: '22:00', events: [ev([10, 0], [11, 0]), ev([10, 30], [12, 0]), { allDay: true, start: '', end: '' }], now: new Date(2026, 10, 16, 9, 0) });
  assert.equal(f.free, 13 * 60 - 120);
  assert.deepEqual(f.gaps[0], [540, 600]);
});

test('streaks', () => {
  const t = mk({ title: 'Anki', repeat: { kind: 'daily' }, start: '2026-11-01' });
  const log = ['2026-11-13', '2026-11-14', '2026-11-15'].map((d) => entry(t, d));
  const idx = E.buildIndex(log);
  assert.equal(E.streak(t, idx, TODAY), 3); // today still open
  const idx2 = E.buildIndex([...log, entry(t, TODAY)]);
  assert.equal(E.streak(t, idx2, TODAY), 4);
});

test('merge keeps the newest edit and converges', () => {
  const base = mk({ title: 'Task', updatedAt: 10 });
  const local = state([{ ...base, title: 'Local edit', updatedAt: 20 }, mk({ id: 'only-local', title: 'L', updatedAt: 5 })]);
  const remote = state([{ ...base, title: 'Remote edit', updatedAt: 15 }, mk({ id: 'only-remote', title: 'R', updatedAt: 5 })]);
  const m1 = E.mergeStates(local, remote);
  const m2 = E.mergeStates(remote, local);
  const titles = (m) => m.tasks.map((t) => `${t.id === base.id ? 'base' : t.id}:${t.title}`).sort();
  assert.deepEqual(titles(m1), titles(m2));
  assert.ok(titles(m1).includes('base:Local edit'));
  // equal timestamps resolve the same way on both sides
  const x = state([{ ...base, title: 'X', updatedAt: 30 }]);
  const y = state([{ ...base, title: 'Y', updatedAt: 30 }]);
  assert.equal(E.mergeStates(x, y).tasks[0].title, E.mergeStates(y, x).tasks[0].title);
  // a deletion (tombstone) wins if newer
  const del = state([{ ...base, deletedAt: 40, updatedAt: 40 }]);
  assert.ok(E.mergeStates(local, del).tasks.find((t) => t.id === base.id).deletedAt);
});

test('normalizeTask repairs input', () => {
  const t = E.normalizeTask({ title: '  water plants ', estMin: 30, estMax: 10, priority: 9, repeat: { kind: 'weekly', days: [] }, date: '2026-11-18' }, TODAY);
  assert.equal(t.title, 'Water plants');
  assert.deepEqual([t.estMin, t.estMax], [10, 30]);
  assert.equal(t.priority, 3);
  assert.deepEqual(t.repeat, { kind: 'weekflex' });
  assert.equal(t.start, '2026-11-18');
  assert.equal(t.date, null);
});

/* ---------- birthdays, habits, backups ---------- */

test('birthdayName reads the ways people write birthdays', () => {
  const cases = {
    "Sam Florek Birthday": 'Sam Florek',
    'Sam Florek bday': 'Sam Florek',
    "Sam Florek's Birthday": 'Sam Florek',
    'Sofi’s birthday 🎂': 'Sofi',
    "Hasan's Birthday (Dana Brother)": 'Hasan',
    'Happy Birthday Sam!': 'Sam',
    'Birthday: Ana': 'Ana',
    'Bday - Sam Florek': 'Sam Florek',
    '🎂 Sam Florek': 'Sam Florek',
    'Sam turns 21 🎉': 'Sam',
    "Mom's 50th birthday": 'Mom',
    "Sam Florek b'day": 'Sam Florek',
    'Birthday party': null,
    "Sam's birthday dinner": null,
    'Wish Sam a happy birthday': null,
    'Buy gift for Sam bday': null,
    'Happy Birthday!': null,
    'My birthday': null,
    'Birthdays': null,
    'Chem exam': null,
  };
  for (const [title, want] of Object.entries(cases)) assert.equal(E.birthdayName(title), want, title);
  assert.equal(E.birthdayName('Sam Florek', { sure: true }), 'Sam Florek');
});

test('your own birthday is recognized and skipped', () => {
  assert.equal(E.isSelfName('Justin Tang', { email: 'justint0003@gmail.com', name: 'Justin' }), true);
  assert.equal(E.isSelfName('Justin Lee', { email: 'justint0003@gmail.com', name: 'Justin' }), false);
  assert.equal(E.isSelfName('Sam Florek', { email: 'justint0003@gmail.com' }), false);
});

test('birthdays you add come around every year, leap days included', () => {
  const b = { 'sam-florek': { name: 'Sam Florek', md: '12-02', at: 1 }, leap: { name: 'Leap', md: '02-29', at: 1 }, old: { name: 'Gone', md: '12-02', gone: true, at: 2 } };
  assert.deepEqual(E.birthdaysOn('2026-12-02', b).map((x) => x.name), ['Sam Florek']);
  assert.equal(E.birthdaysOn('2027-02-28', b).length, 1);
  assert.equal(E.birthdaysOn('2028-02-28', b).length, 0);
  assert.equal(E.nextOccurrence('11-21', '2026-11-21'), '2026-11-21');
  assert.equal(E.nextOccurrence('01-05', '2026-11-21'), '2027-01-05');
  const merged = E.mergeStates({ tasks: [], log: [], meta: { bdays: { a: { name: 'A', md: '01-01', at: 5 } } } }, { tasks: [], log: [], meta: { bdays: { a: { name: 'A', md: '01-01', gone: true, at: 9 }, b: { name: 'B', md: '02-02', at: 1 } } } });
  assert.equal(merged.meta.bdays.a.gone, true);
  assert.equal(merged.meta.bdays.b.name, 'B');
});

test('habitProfile describes when things get done', () => {
  const today = '2026-11-21';
  const tasks = [
    { id: 'step', title: 'Step', repeat: { kind: 'daily' } },
    { id: 'bio', title: 'Biology review' },
  ];
  const log = [];
  for (let k = 0; k < 6; k++) {
    const day = E.addDays(today, -k);
    const at = (h, m) => new Date(`${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).toISOString();
    log.push({ id: `s${k}`, task: 'step', day, at: at(22, 15), est: 120 });
    log.push({ id: `b${k}`, task: 'bio', day, at: at(21, 40), est: 60 });
  }
  const p = E.habitProfile({ tasks, log }, today);
  assert.ok(p);
  assert.match(p.lines.join(' '), /at night \(9pm–midnight, 100%/);
  assert.match(p.lines.join(' '), /“Step” 10:15pm/);
  assert.equal(p.usual.step, 22 * 60 + 15);
  assert.equal(E.habitProfile({ tasks, log: log.slice(0, 3) }, today), null);
});

test('lostBetween and recoverFrom bring back only what is missing', () => {
  const before = {
    tasks: [
      { id: 'a', title: 'Keep me', updatedAt: 1 },
      { id: 'b', title: 'Deleted later', updatedAt: 1 },
      { id: 'c', title: 'Gone from list', updatedAt: 1 },
    ],
    log: [{ id: 'l1', task: 'a', day: '2026-11-20', updatedAt: 1 }],
    meta: { bdays: { sam: { name: 'Sam', md: '12-02', at: 1 } } },
  };
  const now = {
    tasks: [
      { id: 'a', title: 'Keep me (edited)', updatedAt: 5 },
      { id: 'b', title: 'Deleted later', deletedAt: 4, updatedAt: 4 },
      { id: 'd', title: 'New since', updatedAt: 6 },
    ],
    log: [{ id: 'l1', task: 'a', day: '2026-11-20', deleted: true, updatedAt: 4 }],
    meta: { bdays: {} },
  };
  assert.deepEqual(E.lostBetween(before, now), { tasks: ['b', 'c'], log: ['l1'] });
  const r = E.recoverFrom(now, before, 100);
  assert.equal(r.tasks, 2);
  assert.equal(r.log, 1);
  const byId = Object.fromEntries(r.state.tasks.map((t) => [t.id, t]));
  assert.equal(byId.a.title, 'Keep me (edited)');
  assert.equal(byId.b.deletedAt, null);
  assert.equal(byId.b.updatedAt, 100);
  assert.ok(byId.c && byId.d);
  assert.equal(r.state.log[0].deleted, false);
  assert.equal(r.state.meta.bdays.sam.name, 'Sam');
  assert.deepEqual(E.lostBetween(before, r.state), { tasks: [], log: [] });
});

/* ---------- Claude schemas and merges ---------- */
import * as AI from '../js/ai.js';

test('every schema sent to Claude stays flat: no optional fields, no nullable types', () => {
  const walk = (node, path, out) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node.type) || node.anyOf || node.oneOf) out.unions.push(path);
    if (node.type === 'object' && node.properties) {
      const req = new Set(node.required || []);
      for (const k of Object.keys(node.properties)) if (!req.has(k)) out.optional.push(`${path}.${k}`);
      assert.equal(node.additionalProperties, false, `${path} must not allow extra properties`);
      for (const [k, v] of Object.entries(node.properties)) walk(v, `${path}.${k}`, out);
    }
    if (node.items) walk(node.items, `${path}[]`, out);
    return out;
  };
  for (const [name, schema] of Object.entries({ COMMAND_SCHEMA: AI.COMMAND_SCHEMA, PLAN_SCHEMA: AI.PLAN_SCHEMA, SORT_SCHEMA: AI.SORT_SCHEMA })) {
    const r = walk(schema, name, { optional: [], unions: [] });
    assert.deepEqual(r.optional, [], `${name} has optional fields`);
    assert.deepEqual(r.unions, [], `${name} has nullable/union types`);
  }
});

test('Claude field encodings are read safely', () => {
  assert.deepEqual(AI.estFromAI('30'), { estMin: 30, estMax: 30 });
  assert.deepEqual(AI.estFromAI('30-60'), { estMin: 30, estMax: 60 });
  assert.deepEqual(AI.estFromAI('1-2h'), { estMin: 60, estMax: 120 });
  assert.equal(AI.estFromAI(''), null);
  assert.deepEqual(AI.repeatFromAI('weekly:1,3,5'), { kind: 'weekly', days: [1, 3, 5] });
  assert.deepEqual(AI.repeatFromAI('every:14'), { kind: 'interval', every: 14 });
  assert.deepEqual(AI.repeatFromAI('monthly:15'), { kind: 'monthly', dom: 15 });
  assert.equal(AI.repeatFromAI(''), null);
  assert.equal(AI.repeatFromAI('sometimes'), undefined);
  assert.deepEqual(AI.changeFromAI('date', ''), { date: null });
  assert.deepEqual(AI.changeFromAI('date', 'tomorrow'), {}, 'unreadable values change nothing');
  assert.deepEqual(AI.changeFromAI('date', '2026-11-23'), { date: '2026-11-23' });
  assert.deepEqual(AI.changeFromAI('priority', '2'), { priority: 2 });
  assert.deepEqual(AI.changeFromAI('priority', '7'), {});
  assert.deepEqual(AI.changeFromAI('repeat', 'garbage'), {});
  assert.deepEqual(AI.changeFromAI('estimate', ''), { estMin: null, estMax: null });
  const f = AI.taskFieldsFromAI({ ref: 'n1', title: 'Call for appointment', notes: 'First thing in the morning', priority: 3, area: 'Health', est: '10-15', date: '2026-11-23', deadline: '', time: '', repeat: '', optional: false });
  assert.equal(f.date, '2026-11-23');
  assert.equal(f.deadline, null);
  assert.equal(f.repeat, null);
  assert.equal(f.estMin, 10);
});

test('a task you bring up again moves up for two weeks, without changing its priority', () => {
  const today = '2026-11-22';
  const base = E.normalizeTask({ title: 'Figure out ortho thing', priority: 3, createdAt: Date.parse('2026-11-22T12:00:00') }, today);
  const again = E.normalizeTask({ ...base, again: { n: 1, at: Date.parse('2026-11-22T15:00:00') } }, today);
  const idx = E.buildIndex([]);
  const s0 = E.scoreTask(base, { today, idx }).score;
  const s1 = E.scoreTask(again, { today, idx }).score;
  assert.ok(s1 > s0, `${s1} > ${s0}`);
  assert.equal(again.priority, 3);
  assert.equal(E.againCount(again, today), 1);
  assert.equal(E.againCount(again, '2026-12-10'), 0);
});

test('if the API ever refuses a schema, Claude answers without it instead of failing', async () => {
  const sent = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push(body);
    if (body.output_config.format) {
      return { ok: false, status: 400, json: async () => ({ error: { message: "The compiled grammar is too large, which would cause performance issues. Simplify your tool schemas or reduce the number of strict tools." } }) };
    }
    return { ok: true, status: 200, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Here you go: {"reply":"ok","create":[]}' }], usage: {} }) };
  };
  const r = await AI.callClaude({ apiKey: 'sk-ant-test-0000', system: 'S', content: 'C', schema: AI.COMMAND_SCHEMA, fetchImpl });
  assert.equal(r.data.reply, 'ok');
  assert.equal(sent.length, 2);
  assert.ok(!sent[1].output_config.format);
  assert.match(sent[1].system, /JSON schema/);
});

/* ---------- partly done ---------- */
import { markDone, markPart, markUndone, clearPart } from '../js/store.js';

const pState = (tasks, log = []) => ({ v: 1, tasks, log, meta: { order: {}, plans: {}, dismiss: {}, timer: null, seeded: true }, shared: {} });
const ent = (id, task, day, extra = {}) => ({ id, task, day, at: `${day}T12:00:00.000Z`, updatedAt: 1, ...extra });

test('partly done is progress, never completion', () => {
  const today = '2026-11-24';
  const t = E.normalizeTask({ id: 'bio', title: 'Biology review', date: today, estMin: 60, estMax: 120 }, today);
  const step = E.normalizeTask({ id: 'step', title: 'Step', repeat: { kind: 'daily' }, start: '2026-11-01' }, today);
  const s = pState([t, step], [ent('p1', 'bio', today, { part: true }), ent('p2', 'step', '2026-11-23', { part: true }), ent('p3', 'step', today, { part: true })]);
  const idx = E.buildIndex(s.log);
  assert.equal(idx.byTask.size, 0, 'nothing counts as done');
  assert.equal(E.doneCountsByDay(s.log).size, 0);
  assert.equal(E.lastDoneDay(idx, 'step'), null);
  const items = E.dayItems(s, idx, today, today);
  const bio = items.find((i) => i.id === 'bio');
  const st = items.find((i) => i.id === 'step');
  assert.equal(bio.status, 'open');
  assert.equal(bio.part.id, 'p1');
  assert.equal(st.status, 'open');
  assert.equal(st.part.id, 'p3');
  // Yesterday the daily was partly done: that's a record, not a miss.
  const y = E.dayItems(s, idx, '2026-11-23', today).find((i) => i.id === 'step');
  assert.equal(y.status, 'part');
  // A one-off you started yesterday shows as started, and moves up; one partly done today waits.
  const t2 = E.normalizeTask({ id: 'visa', title: 'Visa form', date: today }, today);
  const s2 = pState([t2], [ent('v1', 'visa', '2026-11-23', { part: true })]);
  const idx2 = E.buildIndex(s2.log);
  const it2 = E.dayItems(s2, idx2, today, today)[0];
  assert.equal(it2.part.day, '2026-11-23');
  const base = E.scoreTask(t2, { today, idx: E.buildIndex([]) }).score;
  assert.ok(E.scoreTask(t2, { today, idx: idx2 }).score > base);
  assert.ok(E.scoreTask(t, { today, idx }).score < E.scoreTask(t, { today, idx: E.buildIndex([]) }).score);
  // Yesterday's page keeps the record of working on it.
  assert.equal(E.dayItems(s2, idx2, '2026-11-23', today)[0].status, 'part');
});

test('partly done routines: the trail shows it, the streak neither breaks nor grows', () => {
  const today = '2026-11-24';
  const t = E.normalizeTask({ id: 'piano', title: 'Piano', repeat: { kind: 'daily' }, start: '2026-11-01' }, today);
  const log = [ent('a', 'piano', '2026-11-21'), ent('b', 'piano', '2026-11-22'), ent('c', 'piano', '2026-11-23', { part: true }), ent('d', 'piano', today)];
  const idx = E.buildIndex(log);
  const trail = E.routineTrail(t, idx, today, 4);
  assert.deepEqual(trail.map((x) => x.s), ['done', 'done', 'part', 'done']);
  assert.equal(E.streak(t, idx, today), 3);
  // Weekly: partly doing it doesn't satisfy the week.
  const w = E.normalizeTask({ id: 'laundry', title: 'Laundry', repeat: { kind: 'weekflex' }, start: '2026-11-01' }, today);
  const idxW = E.buildIndex([ent('w1', 'laundry', '2026-11-23', { part: true })]);
  const it = E.dayItems(pState([w]), idxW, '2026-11-29', '2026-11-29')[0];
  assert.equal(it?.status, 'open', 'still due by the end of the week');
  assert.equal(it.part.id, 'w1');
});

test('marking partly done keeps timed minutes adding up to the finish', () => {
  const today = '2026-11-24';
  const t = E.normalizeTask({ id: 'bio', title: 'Biology review', date: today, spent: 40 }, today);
  const s = pState([t]);
  markPart(s, t, today);
  assert.equal(s.log[0].part, true);
  assert.equal(s.log[0].mins, 40);
  t.spent += 25;
  markPart(s, t, today);
  assert.equal(s.log[1].mins, 25, 'only the new minutes');
  markDone(s, t, today);
  assert.equal(s.log[2].mins, 65, 'the finish records the whole time');
  assert.equal(t.spent, 0);
  assert.equal(t.spentLogged, 0);
  // Reopening goes back to partly done instead of wiping the progress.
  markUndone(s, t, today);
  const idx = E.buildIndex(s.log);
  assert.equal(E.partOf(t, idx, today).id, s.log[1].id);
  // Taking it back clears it.
  clearPart(s, t, today);
  assert.equal(E.partOf(t, E.buildIndex(s.log), today), null);
});

test('habits read partly done as working time, not as things finished', () => {
  const today = '2026-11-24';
  const tasks = [{ id: 's', title: 'Step', repeat: { kind: 'daily' } }];
  const log = [];
  for (let k = 0; k < 6; k++) {
    const d = E.addDays(today, -k);
    log.push({ id: `d${k}`, task: 's', day: d, at: new Date(`${d}T22:10:00`).toISOString(), est: 60 });
    log.push({ id: `p${k}`, task: 's', day: d, part: true, at: new Date(`${d}T14:00:00`).toISOString() });
  }
  const p = E.habitProfile({ tasks, log }, today);
  assert.match(p.basedOn, /^6 check-offs/);
  assert.match(p.lines[0], /afternoon/);
});

test('app, service worker and version.json agree on the version', async () => {
  const fs = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const app = Number(fs.readFileSync(new URL('js/app.js', root), 'utf8').match(/const APP_VERSION = (\d+);/)[1]);
  const sw = Number(fs.readFileSync(new URL('sw.js', root), 'utf8').match(/daywell-v(\d+)/)[1]);
  const vj = JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).v;
  assert.equal(sw, app);
  assert.equal(vj, app);
});

test('birthdays come out of a contacts export, and nothing else does', () => {
  const vcf = [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:UofG;Emily;;;', 'FN:Emily UofG', 'TEL;type=CELL:+1 555 555 5555', 'EMAIL:emily@example.com', 'BDAY;X-APPLE-OMIT-YEAR=1604:1604-11-24', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:Sam Florek', 'BDAY;VALUE=date:2004-03-03', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:4.0', 'FN:Ana Lee', 'BDAY:--1209', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Swarup;Adith;;;', 'BDAY:20041122', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:2.1', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 G=C3=B3m=', 'ez', 'BDAY:1999-07-04', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:Long Name That Wraps', '  Over Lines', 'BDAY:2001-05-06', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:Not A Date', 'BDAY:2001-02-30', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:No Birthday', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:Emily UofG', 'BDAY:2004-11-24', 'END:VCARD',
  ].join('\r\n');
  const got = E.birthdaysFromVcf(vcf);
  assert.deepEqual(got, [
    { name: 'Emily UofG', md: '11-24' },
    { name: 'Sam Florek', md: '03-03' },
    { name: 'Ana Lee', md: '12-09' },
    { name: 'Adith Swarup', md: '11-22' },
    { name: 'José Gómez', md: '07-04' },
    { name: 'Long Name That Wraps Over Lines', md: '05-06' },
  ]);
  assert.ok(!JSON.stringify(got).includes('555'), 'no phone numbers or emails kept');
  assert.deepEqual(E.birthdaysFromVcf('not a vcard'), []);
});

import { Store } from '../js/store.js';

test('priority 0 is the top priority, and nothing turns into it by accident', () => {
  assert.equal(E.priorityOf(0), 0);
  assert.equal(E.priorityOf('0'), 0);
  for (const v of [null, undefined, '', false, 5, -1, 'p1', [], '1.5']) assert.equal(E.priorityOf(v), 3, String(v));
  assert.equal(mk({ title: 'x', priority: 0 }).priority, 0);
  assert.equal(mk({ title: 'x', priority: null }).priority, 3);
  assert.equal(mk({ title: 'x' }).priority, 3);
  assert.equal(E.PRIORITY_NAMES[0], 'Top');
  const q = E.parseQuick('Renew passport p0', TODAY);
  assert.equal(q.title, 'Renew passport');
  assert.equal(q.priority, 0);
  assert.ok(q.chips.some((c) => c.label === 'P0'));
  assert.equal(E.parseQuick('!0 Renew passport tomorrow', TODAY).priority, 0);
  assert.equal(E.parseQuick('Renew passport', TODAY).priority, null);
  // What Claude sends, and answers you tap
  assert.deepEqual(AI.changeFromAI('priority', '0'), { priority: 0 });
  assert.deepEqual(AI.changeFromAI('priority', 'P1'), { priority: 1 });
  assert.deepEqual(AI.changeFromAI('priority', ''), {});
  assert.deepEqual(AI.changeFromAI('priority', '7'), {});
  assert.equal(AI.taskFieldsFromAI({ title: 'x', priority: 0 }).priority, 0);
  assert.equal(AI.taskFieldsFromAI({ title: 'x' }).priority, 3);
  assert.deepEqual(AI.answerToChanges('priority', 'Top', TODAY), { priority: 0 });
  assert.deepEqual(AI.answerToChanges('priority', 'P0', TODAY), { priority: 0 });
  assert.deepEqual(AI.answerToChanges('priority', 'Urgent', TODAY), { priority: 1 });
});

test('a top priority scores highest and leads the day, ahead of any saved order', () => {
  const top = mk({ id: 'top', title: 'Visa', priority: 0, date: TODAY });
  const urgent = mk({ id: 'u', title: 'Rent', priority: 1, date: TODAY, deadline: TODAY });
  const a = mk({ id: 'a', title: 'A', date: TODAY });
  const s = { ...state([a, urgent, top]), meta: { order: { [TODAY]: { ids: ['a', 'u', 'top'] } } } };
  const idx = E.buildIndex([]);
  const ctx = { today: TODAY, idx, weekStart: 1 };
  assert.ok(E.scoreTask(top, ctx).score > E.scoreTask(mk({ title: 'x', priority: 1, deadline: TODAY }), ctx).score);
  assert.equal(E.scoreTask(top, ctx).reason, 'Top priority');
  const order = E.orderOpen(E.dayItems(s, idx, TODAY, TODAY).filter((i) => i.status === 'open'), TODAY, s, ctx).map((i) => i.id);
  assert.deepEqual(order, ['top', 'a', 'u']);
});

test('important to-dos go on today when they fit; top priorities always do', () => {
  const day = '2026-11-24';
  const t = (id, f) => E.normalizeTask({ id, title: id, createdAt: Date.parse('2026-11-20T12:00:00'), ...f }, day);
  const base = () => [
    t('today', { date: day, estMin: 60, estMax: 60 }),
    t('top', { priority: 0, estMin: 30, estMax: 30 }),
    t('urgent', { priority: 1, estMin: 60, estMax: 60 }),
    t('high', { priority: 2, estMin: 90, estMax: 90, deadline: '2026-11-27' }),
    t('tooBig', { priority: 2, estMin: 240, estMax: 240 }),
    t('normal', { priority: 3, estMin: 10, estMax: 10 }),
    t('dated', { priority: 1, date: '2026-11-27' }),
    t('optional', { priority: 1, optional: true }),
    t('weekly', { priority: 1, repeat: { kind: 'weekflex' } }),
    t('done', { priority: 1, doneDay: '2026-11-23' }),
  ];
  const mkState = (tasks, dismiss = {}) => ({ tasks, log: [], meta: { dismiss }, shared: {} });
  const idx = E.buildIndex([]);
  const ids = (picks) => picks.map((p) => p.t.id).sort();
  // 300 free minutes: 85% is 255, less the hour already on today leaves 195.
  let picks = E.autoPicks(mkState(base()), idx, day, {}, { free: 300 });
  assert.deepEqual(ids(picks), ['high', 'top', 'urgent']);
  assert.equal(picks[0].t.id, 'top', 'top priorities first');
  const why = Object.fromEntries(picks.map((p) => [p.t.id, [p.kind, p.when, p.why]]));
  assert.deepEqual(why.high, ['due', 'Fri', 'Added: it fits today']);
  assert.deepEqual(why.urgent, ['urgent', null, 'Added: it fits today']);
  assert.deepEqual(why.top, ['top', null, 'Top priority']);
  // A full day: only the top priority goes on.
  assert.deepEqual(ids(E.autoPicks(mkState(base()), idx, day, {}, { free: 60 })), ['top']);
  // A top priority goes on even when it doesn't fit, and then takes up the room.
  const huge = base().map((x) => (x.id === 'top' ? { ...x, estMin: 600, estMax: 600 } : x));
  assert.deepEqual(ids(E.autoPicks(mkState(huge), idx, day, {}, { free: 300 })), ['top']);
  // Taken off today: stays off. A top priority too, unless it was made top priority just now.
  assert.deepEqual(ids(E.autoPicks(mkState(base(), { [day]: ['urgent', 'top'] }), idx, day, {}, { free: 300 })), ['high']);
  assert.deepEqual(ids(E.autoPicks(mkState(base(), { [day]: ['top'] }), idx, day, {}, { free: 300, only: new Set(['top']) })), ['top']);
  // Taken off on two of the last seven days: not added by itself anymore, unless it's due within a day.
  const lately = { '2026-11-20': ['urgent'], '2026-11-22': ['urgent'] };
  assert.ok(!ids(E.autoPicks(mkState(base(), lately), idx, day, {}, { free: 300 })).includes('urgent'));
  const dueSoon = base().map((x) => (x.id === 'urgent' ? { ...x, deadline: '2026-11-25' } : x));
  assert.ok(ids(E.autoPicks(mkState(dueSoon, lately), idx, day, {}, { free: 300 })).includes('urgent'));
  // `only`: just the task you added or raised (plus top priorities, unless `top` is off).
  assert.deepEqual(ids(E.autoPicks(mkState(base()), idx, day, {}, { free: 300, only: new Set(['urgent']) })), ['top', 'urgent']);
  assert.deepEqual(ids(E.autoPicks(mkState(base()), idx, day, {}, { free: 300, only: new Set(['urgent']), top: false })), ['urgent']);
  // At most 3 a day, and no more than 5 to-dos on the day. Unknown free time: only the counts limit it.
  const many = [t('a', { date: day }), ...['p', 'q', 'r', 's', 'u'].map((id) => t(id, { priority: 2, estMin: 10, estMax: 10 }))];
  assert.equal(E.autoPicks(mkState(many), idx, day, {}, { free: null }).length, 3);
  const busy = [...['a', 'b', 'c'].map((id) => t(id, { date: day })), ...['p', 'q', 'r'].map((id) => t(id, { priority: 1, estMin: 10, estMax: 10 }))];
  assert.equal(E.autoPicks(mkState(busy), idx, day, {}, { free: null }).length, 2);
});

test('something taken off today stays off today, even when it is due', () => {
  const day = '2026-11-24';
  const over = E.normalizeTask({ id: 'over', title: 'Overdue', deadline: '2026-11-23' }, day);
  const dated = E.normalizeTask({ id: 'dated', title: 'Dated', date: day, deadline: '2026-11-23' }, day);
  const s = { tasks: [over, dated], log: [], meta: { dismiss: { [day]: ['over', 'dated'] } }, shared: {} };
  assert.deepEqual(E.dayItems(s, E.buildIndex([]), day, day).map((i) => i.id), ['dated'], 'a date of today still counts');
  const next = E.addDays(day, 1);
  assert.deepEqual(E.dayItems(s, E.buildIndex([]), next, next).map((i) => i.id).sort(), ['dated', 'over'], 'back the next day');
});

test('the store remembers what you take off today, and offers new or raised tasks for today', () => {
  const st = new Store();
  const day = st.today;
  let offered = null;
  st.autoPlace = (s, fresh) => {
    offered = [...fresh];
    return [];
  };
  st.addTasks([{ title: 'Visa app', priority: 1 }]);
  const id = st.state.tasks.find((t) => t.title === 'Visa app').id;
  assert.deepEqual(offered, [id], 'a new task is offered');
  st.moveTo(id, day);
  assert.deepEqual(st.state.meta.dismiss[day] || [], []);
  st.moveTo(id, null);
  assert.deepEqual(st.state.meta.dismiss[day], [id], 'taken off today');
  st.undo();
  assert.equal(st.task(id).date, day, 'undo puts it back');
  assert.deepEqual(st.state.meta.dismiss[day] || [], [], 'and forgets the take-off');
  st.updateTask(id, { priority: 0 });
  assert.deepEqual(offered, [id], 'raised: offered again');
  st.updateTask(id, { priority: 3 });
  assert.deepEqual(offered, [], 'lowered: not offered');
  st.complete(id);
  assert.deepEqual(st.state.meta.dismiss[day] || [], [], 'finishing it is not taking it off');
  // What the app places is kept for the app to mention, in the same undoable step.
  st.autoPlace = (s, fresh) => [...fresh].map((x) => ({ id: x }));
  st.addTasks([{ title: 'Rent', priority: 1 }]);
  assert.equal(st.placed.length, 1);
});

test('undoing something that put a task on today takes it off today, so it is not put back', () => {
  const st = new Store();
  const day = st.today;
  st.autoPlace = (s, fresh) => {
    const out = [];
    // Like the app: a top priority goes on today unless it was taken off today, and one made
    // top priority just now goes on regardless.
    for (const t of s.tasks) if (t.priority === 0 && !t.date && (fresh.has(t.id) || !(s.meta.dismiss[day] || []).includes(t.id))) {
      t.date = day;
      out.push({ id: t.id });
    }
    return out;
  };
  st.addTasks([{ title: 'Passport', priority: 3 }]);
  const id = st.state.tasks.find((t) => t.title === 'Passport').id;
  st.updateTask(id, { priority: 0 });
  assert.equal(st.task(id).date, day, 'a P0 goes on today');
  st.undo();
  assert.equal(st.task(id).priority, 3);
  assert.equal(st.task(id).date, null);
  st.updateTask(id, { priority: 0 });
  assert.equal(st.task(id).date, day, 'raised again just now: back on today');
  st.moveTo(id, null);
  st.updateTask(id, { notes: 'x' });
  assert.equal(st.task(id).date, null, 'taken off: the next change does not put it back');
  st.undo();
  st.undo();
  assert.equal(st.task(id).date, day, 'undoing the take-off puts it back');
});

test('a device with an old copy can no longer undo changes made elsewhere', () => {
  // Phone makes a task top priority; a laptop that slept through it plans the day on its old copy.
  const phone = new Store();
  const day = phone.today;
  phone.addTasks([{ title: 'Schedule send research', priority: 3, estMin: 15, estMax: 30 }]);
  const id = phone.state.tasks[0].id;
  const laptop = new Store();
  laptop.replaceState(JSON.parse(JSON.stringify(phone.state)), 'sync');
  phone.updateTask(id, { priority: 0, title: 'Schedule send research to prof' });
  laptop.transact('your day plan', (s) => {
    const t = s.tasks.find((x) => x.id === id);
    t.ai = { note: 'Quick one', day };
    t.date = E.addDays(day, 2);
    t.updatedAt = Date.now() + 5000; // even if its clock runs ahead
  }, { by: 'claude' });
  const a = E.mergeStates(phone.state, laptop.state);
  const b = E.mergeStates(laptop.state, phone.state);
  for (const m of [a, b]) {
    const t = m.tasks.find((x) => x.id === id);
    assert.equal(t.priority, 0, 'the phone’s priority stays');
    assert.equal(t.title, 'Schedule send research to prof', 'and its new title');
    assert.equal(t.date, E.addDays(day, 2), 'the laptop’s move stays too');
    assert.equal(t.ai.note, 'Quick one');
  }
  assert.deepEqual(a.tasks, b.tasks, 'both devices settle on the same thing');
  // Merging again changes nothing.
  assert.deepEqual(E.mergeStates(a, laptop.state).tasks, a.tasks);
});

test('the same part changed on two devices: the later change wins; old saves count as whole', () => {
  const x = { id: 't', title: 'A', priority: 3, updatedAt: 100, fs: { priority: 100, title: 50 } };
  const y = { id: 't', title: 'B', priority: 1, updatedAt: 90, fs: { priority: 90, title: 90 } };
  const m = E.mergeTask(x, y);
  assert.equal(m.priority, 3);
  assert.equal(m.title, 'B');
  assert.ok(m.updatedAt > 100, 'a mix is newer than both');
  // A version saved by an older app has no part stamps: all of it is as new as its save.
  const legacy = { id: 't', title: 'C', priority: 2, updatedAt: 95 };
  const m2 = E.mergeTask(x, legacy);
  assert.equal(m2.priority, 3, 'stamped later than the old save');
  assert.equal(m2.title, 'C', 'the old save changed the title after this one did');
  // Deleted forever beats edits, as before.
  assert.equal(E.mergeTask(x, { id: 't', purged: true, title: '', updatedAt: 120 }).purged, true);
});

test('every change is listed with what it was before, and undo and redo are listed too', () => {
  const st = new Store();
  st.deviceName = 'phone';
  st.addTasks([{ title: 'Send stuff to prof', priority: 0 }]);
  const id = st.state.tasks.find((t) => t.title === 'Send stuff to prof').id;
  st.updateTask(id, { priority: 3 });
  st.deleteTask?.(id) ?? st.transact('Deleted', (s) => { s.tasks.find((t) => t.id === id).deletedAt = Date.now(); });
  st.undo();
  const j = st.state.meta.journal;
  assert.equal(j[0].items[0].kind, 'new');
  assert.equal(j[0].dev, 'phone');
  const pri = j.find((e) => e.items.some((it) => it.ch?.some(([p]) => p === 'priority')));
  assert.deepEqual(pri.items[0].ch.find(([p]) => p === 'priority').slice(1), [{ priority: 0 }, { priority: 3 }]);
  assert.ok(j.some((e) => e.items.some((it) => it.ch?.some(([p, , to]) => p === 'deleted' && to.deletedAt))), 'the delete');
  assert.ok(j.at(-1).label.startsWith('Undid'), 'the undo');
  assert.equal(st.task(id).fs.priority > 0, true, 'parts are stamped');
  // Journals from two devices merge, newest kept.
  const merged = E.mergeStates(st.state, { ...st.state, meta: { ...st.state.meta, journal: [{ id: 'j_x', at: 1, by: 'you', label: 'old', items: [] }] } });
  assert.equal(merged.meta.journal[0].id, 'j_x');
  assert.equal(merged.meta.journal.length, j.length + 1);
});
