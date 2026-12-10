const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extractFunction(name) {
  const marker = `function ${name}(`;
  const start = html.indexOf(marker);
  assert.notEqual(start, -1, `Could not find ${name} in index.html`);
  const open = html.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = open; i < html.length; i++) {
    const ch = html[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error(`Unclosed function body: ${name}`);
}

const sameTeam = (a, b) => String(a || '').toLowerCase().replace(/[^a-z0-9]/g, '') ===
  String(b || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const context = { sameTeam, Math, Number, String, Array };
vm.createContext(context);
vm.runInContext(
  extractFunction('poissonProbability') + '\\n' +
  extractFunction('competitionProbabilities') +
  '\\nthis.model = competitionProbabilities;',
  context
);

function historyFor(home, away) {
  const rows = [];
  for (let i = 0; i < 6; i++) {
    rows.push({ state: 'post', home: { name: home, score: String(i % 3) },
      away: { name: away, score: String((i + 1) % 3) } });
    rows.push({ state: 'post', home: { name: 'Other ' + i, score: '1' },
      away: { name: home, score: '0' } });
    rows.push({ state: 'post', home: { name: away, score: '1' },
      away: { name: 'Other away ' + i, score: '1' } });
  }
  return rows;
}

test('1X2 probabilities sum to one and model pick matches the largest outcome', () => {
  const p = context.model('Home FC', 'Away FC', historyFor('Home FC', 'Away FC'));
  assert.ok(p);
  assert.ok(Math.abs(p.ph + p.px + p.pa - 1) < 1e-10);
  const expected = p.ph >= p.px && p.ph >= p.pa ? '1' : p.px >= p.ph && p.px >= p.pa ? 'X' : '2';
  assert.equal(p.pick, expected);
});

test('top exact scores are sorted and their probabilities are normalized probabilities', () => {
  const p = context.model('Home FC', 'Away FC', historyFor('Home FC', 'Away FC'));
  assert.ok(p);
  assert.equal(p.topScores.length, 3);
  assert.ok(p.topScores[0].prob >= p.topScores[1].prob);
  assert.ok(p.topScores[1].prob >= p.topScores[2].prob);
  for (const score of p.topScores) {
    assert.ok(score.prob >= 0 && score.prob <= 1);
  }
  assert.equal(p.bestHome, p.topScores[0].home);
  assert.equal(p.bestAway, p.topScores[0].away);
});

test('insufficient competition history returns no prediction', () => {
  assert.equal(context.model('Home FC', 'Away FC', []), null);
});

test('two appearances per team are required', () => {
  const tooSmall = [
    { state: 'post', home: { name: 'Home FC', score: '1' }, away: { name: 'Away FC', score: '0' } },
    { state: 'post', home: { name: 'Other', score: '1' }, away: { name: 'Home FC', score: '0' } },
    { state: 'post', home: { name: 'Away FC', score: '1' }, away: { name: 'Other 2', score: '0' } },
    { state: 'post', home: { name: 'Other 3', score: '1' }, away: { name: 'Other 4', score: '0' } }
  ];
  assert.equal(context.model('Home FC', 'Away FC', tooSmall), null);
});
