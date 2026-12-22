// Expansion Wars — how often you win: battles made the way the world makes them, with your captains left to fight for themselves.
// Run with: node tests/unit-fair.js [battles in each cell] [difficulty, default hard] [HOME as JSON] [battle factor] [fair] [first seed]
// Add `fair` for the fair battles alone, from both sides.
// For each kind of ground: your win rate attacking, at several sizes of the attacking army for each defender.
// A battle is fair at the size where Hard, with equal captains on both sides, is an even match (FAIR below).
'use strict';
const { load, RULES } = require('./load');
const RATIOS = [1.2, 1.5, 1.8, 2.2, 2.7];
const DEFENDERS = [30, 60, 100, 160];
const FAIR = { e: 1.6, v: 1.6, t: 1.8, c: 1.95, f: 2.1 };

// Plays n battles on a kind of ground; you: 0 attacking, 1 defending. Returns how many you win.
function wins(o) {
  const ctx = load(RULES), XW = ctx.XW, V4 = ctx.V4, worlds = [31, 7, 12, 45].map(s => XW.country.newWorld(s));
  Object.assign(V4.CONFIG.HOME, o.home || {});
  if (o.factor) XW.country.CONFIG.DIFFICULTY[o.level].battle = o.factor;
  let won = 0;
  for (let k = 0; k < o.n; k++) {
    // Somewhere else every time: any two neighbours, in one of four worlds.
    const seed = (o.from || 1) + k, w = worlds[seed % 4], land = w.provs.filter(p => p.kind === 'province' && p.adj.some(q => w.provs[q].kind === 'province'));
    const mine = land[(seed * 17) % land.length], near = mine.adj.filter(q => w.provs[q].kind === 'province'), other = w.provs[near[seed % near.length]];
    w.difficulty = o.level; mine.owner = w.you; other.owner = 1;
    const def = DEFENDERS[k % 4], att = Math.round(def * o.ratio), from = o.you === 0 ? mine : other, to = o.you === 0 ? other : mine;
    to.tier = o.tier; to.gar = def; w.seed = seed;
    const req = XW.unit.requestFor(w, from.id, to.id, att, from.owner, [], []);
    if (req.you !== o.you) throw new Error('wrong side');
    const r = XW.unit.finishAuto(V4.createBattle(req, {}));
    won += (r.winner === 'attacker') === (o.you === 0);
  }
  return won;
}
module.exports = { wins, FAIR };

const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
if (!isMainThread) { if (workerData && workerData.fair) parentPort.postMessage(workerData.jobs.map(wins)); }
else if (require.main === module) {
  const n = +(process.argv[2] || 24), level = process.argv[3] || 'hard', home = JSON.parse(process.argv[4] || '{}'), factor = +process.argv[5] || 0;
  const onlyFair = process.argv[6] === 'fair', from = +(process.argv[7] || 1), jobs = [];
  Object.keys(FAIR).forEach(tier => (onlyFair ? [0, 1] : [0]).forEach(you => (onlyFair ? [FAIR[tier]] : RATIOS).forEach(ratio => jobs.push({ tier, you, ratio, n, level, home, factor, from }))));
  const cores = Math.min(4, require('os').cpus().length), out = [];
  Promise.all([...Array(cores).keys()].map(c => new Promise((ok, no) => {
    const idx = jobs.map((_, i) => i).filter(i => i % cores === c);
    const t = new Worker(__filename, { workerData: { fair: true, jobs: idx.map(i => jobs[i]) } });
    t.on('message', r => { r.forEach((x, i) => { out[idx[i]] = x; }); ok(); }); t.on('error', no);
  }))).then(() => {
    const pct = x => (Math.round(100 * x) + '%').padStart(5);
    console.log(level + ', your win rate at so many attackers for each defender:');
    let sum = 0;
    Object.keys(FAIR).forEach(tier => ['attacking', 'defending'].forEach((side, you) => {
      if (!onlyFair && you) return;
      const row = jobs.map((j, i) => [j, out[i]]).filter(([j]) => j.tier === tier && j.you === you);
      sum += row.reduce((s, x) => s + x[1], 0);
      console.log(tier + ' ' + side + ': ' + row.map(([j, x]) => j.ratio + ':' + pct(x / n)).join('  '));
    }));
    if (onlyFair) console.log('All fair battles: ' + pct(sum / (n * jobs.length)) + ' of ' + n * jobs.length);
  });
}
