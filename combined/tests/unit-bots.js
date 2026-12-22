// Expansion Wars — bots: one unit brain plays another, over many battles made the way the world makes them (unit/bridge.js).
// Run with: node tests/unit-bots.js [battles] [brain A] [brain B] [first seed] [tune, as JSON]
// Each pairing is played twice on the same ground, with the brains swapped, so neither side's position counts. The score is
// how much of its army each brain keeps and destroys. 50% is an even match.
'use strict';
const { load, RULES } = require('./load');
const TIERS = ['e', 'v', 't', 'c', 'f'];
// Defenders for each attacker: a ladder of sizes round the close fight on that ground, so that the better brain decides it.
const OPEN = [0.85, 1, 1.15, 1.3, 1.5], WALLED = [0.35, 0.42, 0.5, 0.6, 0.7];

function play(XW, V4, seed, brains, n, m, tier) {
  const w = play.world, a = w.provs.find(p => p.owner === w.you), d = w.provs[a.adj.find(q => w.provs[q].kind === 'province')];
  d.tier = tier; d.gar = m; w.seed = seed; w.difficulty = 'hard';     // neither side is held back
  const req = XW.unit.requestFor(w, a.id, d.id, n, w.you, [], []);
  req.gen.brain = brains;
  const r = V4.runAuto(req);
  return { won: r.winner === 'attacker', left: [r.pool.attacker / n, r.pool.defender / m], secs: r.seconds, how: r.how };
}

function duel(opts) {
  const o = Object.assign({ battles: 60, a: 'captain', b: 'basic', from: 1 }, opts);
  const ctx = load(RULES), XW = ctx.XW, V4 = ctx.V4;
  Object.assign(V4.CONFIG.CAPTAIN, o.tune || {});     // try other numbers for the captains
  play.world = XW.country.newWorld(31);
  const out = { games: 0, wins: 0, keptA: 0, keptB: 0, attack: [0, 0], defend: [0, 0], secs: 0, how: {}, tiers: {}, both: [0, 0] };
  for (let k = o.part || 0; k < o.battles; k += o.parts || 1) {
    const seed = o.from + k, tier = TIERS[k % 5], n = [40, 80, 150, 300][k % 4], m = Math.round(n * (k % 5 < 2 ? OPEN : WALLED)[Math.floor(k / 5) % 5]);
    let won = 0;
    [[o.a, o.b], [o.b, o.a]].forEach((brains, swap) => {
      const r = play(XW, V4, seed, brains, n, m, tier), wonA = r.won === (swap === 0);
      out.games++; out.wins += wonA; won += wonA; out.secs += r.secs;
      const h = out.how[r.how] = out.how[r.how] || [0, 0]; h[wonA ? 0 : 1]++;
      out.keptA += r.left[swap]; out.keptB += r.left[1 - swap];
      const side = swap === 0 ? out.attack : out.defend;
      side[0] += wonA; side[1]++;
      const T = out.tiers[tier] = out.tiers[tier] || [0, 0]; T[0] += wonA; T[1]++;
    });
    if (won === 2) out.both[0]++; else if (won === 0) out.both[1]++;
  }
  return out;
}
// Adds up the results of several duels.
function sum(list) {
  const add = (a, b) => typeof a === 'number' ? a + b : Array.isArray(a) ? a.map((x, i) => x + b[i])
    : Object.keys(Object.assign({}, a, b)).reduce((o, k) => { o[k] = a[k] === undefined ? b[k] : b[k] === undefined ? a[k] : add(a[k], b[k]); return o; }, {});
  return list.reduce(add);
}
module.exports = { duel, sum };

const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
if (!isMainThread) parentPort.postMessage(duel(workerData));
else if (require.main === module) {
  const o = { battles: +(process.argv[2] || 60), a: process.argv[3] || 'captain', b: process.argv[4] || 'basic', from: +(process.argv[5] || 1), tune: JSON.parse(process.argv[6] || '{}') };
  const cores = Math.min(require('os').cpus().length, o.battles), jobs = [];
  for (let i = 0; i < cores; i++) jobs.push(new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData: Object.assign({}, o, { part: i, parts: cores }) });
    w.on('message', ok); w.on('error', no);
  }));
  Promise.all(jobs).then(parts => {
    const r = sum(parts), pct = x => Math.round(100 * x[0] / x[1]) + '%';
    console.log(o.a + ' against ' + o.b + ': wins ' + pct([r.wins, r.games]) + ' of ' + r.games + ' (attacking ' + pct(r.attack) + ', defending ' + pct(r.defend) + '). Both: ' + r.both[0] + ' against ' + r.both[1]);
    console.log('Army left at the end: ' + pct([r.keptA, r.games]) + ' against ' + pct([r.keptB, r.games]) + '. Mean length ' + Math.round(r.secs / r.games) + ' s.');
    console.log('By ground: ' + Object.keys(r.tiers).map(t => t + ' ' + pct(r.tiers[t])).join(', ') + '. How ' + o.a + ' won, lost: ' + JSON.stringify(r.how));
  });
}
