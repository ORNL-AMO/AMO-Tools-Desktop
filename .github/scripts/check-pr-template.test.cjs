const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { checkPullRequest } = require('./check-pr-template.cjs');

const script = path.join(__dirname, 'check-pr-template.cjs');
const template = fs.readFileSync(path.join(__dirname, '..', 'pull_request_template.md'), 'utf8');

const build = ({ summary, changes = '- Something behaves differently', first = '#3493' }) =>
  `${first}\n\n## Summary\n${summary}\n\n## Changes\n${changes}\n`;

const good = {
  title: 'Issue 3493: Send flash blowdown to deaerator',
  body: build({ summary: 'Hot water from the flash tank is now reused in the deaerator, so results better match real plants.' }),
};

const rules = warnings => warnings.map(warning => warning.split(' ')[0]);

test('a complete PR has no warnings', () => {
  assert.deepEqual(checkPullRequest(good), []);
});

test('agent PR with a free-form title, empty Changes and no issue number warns T1, S3, I1', () => {
  const warnings = checkPullRequest({
    title: 'Remove unused pneumatic valve calculator code',
    body: `#\n\n## Summary\nDeletes PneumaticValveComponent.\n\n## Changes\n<!-- A bulleted list or concise write-up -->\n`,
  });
  assert.deepEqual(rules(warnings), ['T1', 'S3', 'I1']);
});

test('legacy "Issue <number> - " titles are accepted', () => {
  assert.deepEqual(checkPullRequest({ ...good, title: 'Issue 3493 - Send flash blowdown to deaerator' }), []);
});

test('PRs without an issue use "No issue:" in the title and body', () => {
  const body = build({ summary: 'Brings develop into the epic.', first: 'No issue: Sync epic-phast-upgrade with develop' });
  assert.deepEqual(checkPullRequest({ title: 'No issue: Sync epic-phast-upgrade with develop', body }), []);
  assert.deepEqual(rules(checkPullRequest({ title: 'No issue:', body: build({ summary: 'x', first: 'No issue:' }) })), ['T1', 'I1']);
});

test('the unfilled template warns', () => {
  const warnings = checkPullRequest({ title: 'Fix', body: template });
  assert.deepEqual(rules(warnings), ['T1', 'S1', 'S3', 'I1']);
});

test('summary of 99 words passes and 100 words warns S2', () => {
  const words = count => Array(count).fill('word').join(' ');
  assert.deepEqual(checkPullRequest({ ...good, body: build({ summary: words(99) }) }), []);
  assert.deepEqual(rules(checkPullRequest({ ...good, body: build({ summary: words(100) }) })), ['S2']);
});

test('missing headings warn H1', () => {
  assert.deepEqual(rules(checkPullRequest({ ...good, body: '#3493\n' })), ['H1', 'H1']);
});

test('Changes may be a concise write-up instead of bullets', () => {
  const body = build({ summary: 'Reused heat.', changes: 'Flash-tank water now feeds the deaerator.' });
  assert.deepEqual(checkPullRequest({ ...good, body }), []);
});

test('an optional Details section after Changes does not warn', () => {
  const body = build({ summary: 'Reused heat.', changes: 'Flash-tank water now feeds the deaerator.\n\n## Details\nFull breakdown here.' });
  assert.deepEqual(checkPullRequest({ ...good, body }), []);
});

test('issue number may be the last line instead of the first', () => {
  const body = `${build({ summary: 'Reused heat.', first: '' })}\n#3493\n`;
  assert.deepEqual(checkPullRequest({ ...good, body }), []);
});

test('a trailing agent attribution line does not hide a first-line issue number', () => {
  const body = `${good.body}\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n`;
  assert.deepEqual(checkPullRequest({ ...good, body }), []);
});

test('draft and master PRs are skipped', () => {
  assert.deepEqual(checkPullRequest({ title: 'x', body: '', draft: true }), []);
  assert.deepEqual(checkPullRequest({ title: 'x', body: '', base: 'master' }), []);
});

test('CLI emits warnings to the log and job summary and always exits 0', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'measur-pr-'));
  const file = path.join(dir, 'event.json');
  const summary = path.join(dir, 'summary.md');
  fs.writeFileSync(file, JSON.stringify({ pull_request: { title: 'bad', body: null, base: { ref: 'develop' } } }));
  const result = spawnSync(process.execPath, [script], {
    env: { ...process.env, GITHUB_EVENT_PATH: file, GITHUB_STEP_SUMMARY: summary },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /::warning title=PR template::T1/);
  assert.match(fs.readFileSync(summary, 'utf8'), /^### PR template\n\n- T1 /);
});
