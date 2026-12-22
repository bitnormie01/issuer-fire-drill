import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const revision = '9386c3693048cb27ef461bfc0931df506d5e36e7';
const ids = ['stolen-tokens', 'lost-key', 'emergency-halt'];
const file = filename => readFileSync(new URL('../' + filename, import.meta.url), 'utf8');
const committed = filename => {
  assert.match(filename, /^reports\/evidence\/(stolen-tokens|lost-key|emergency-halt)\.(md|json)$/);
  const run = spawnSync('git', ['show', revision + ':' + filename], { cwd: root, encoding: 'utf8', timeout: 15_000 });
  assert.equal(run.status, 0, 'committed evidence unavailable');
  return run.stdout;
};
const evidence = ids.map(id => {
  const src = 'reports/evidence/' + id + '.md', report = committed(src);
  const facts = JSON.parse(committed('reports/evidence/' + id + '.json'));
  assert.equal(facts.playbookId, id);
  assert.equal(facts.verdict, 'PASS');
  assert.equal(facts.mode, 'testnet');
  assert.deepEqual(facts.timeToContain, { ledgers: 2, seconds: 10 });
  assert.deepEqual(facts.failures, []);
  assert.match(report, /^Verdict: \*\*PASS\*\* · Mode: testnet/m);
  assert.match(report, /^\| time to contain \| 2 \| 10 \|$/m);
  return { id, src, facts, report };
});
const e = evidence[0], {facts} = e;
assert.equal(facts.incident.ledger, 6353680);
assert.equal(facts.steps.find(s => s.id === 'claw-back')?.landedLedger, 6353681);
assert.equal(facts.steps.find(s => s.id === 'lock-returned')?.landedLedger, 6353682);
assert.ok(facts.steps.every(s => s.pass) && facts.checks.every(c => c.pass));
const offline = JSON.parse(readFileSync(new URL('./build/presentation/offline.json', import.meta.url), 'utf8'));
assert.deepEqual(offline.slice(0, 3).map(s => s.split(' ')[1]), ids);
assert.equal(offline[3], '3/3 playbooks PASS');
assert.ok(offline.slice(0, 3).every(line => /^PASS [a-z-]+ \(contain \d+ ledgers \/ [\d.]+ s\)$/.test(line)));
const readme = file('README.md');
const playbook = file('src/playbooks/stolen-tokens.ts');
const spec = file('docs/superpowers/specs/2026-12-18-issuer-fire-drill-design.md');
const codeTest = file('test/e2e/sim-playbooks.test.ts');
const html = s => String(s).replace(/[&<>"']/g, ch =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const el = (tag, content, cls='') => '<'+tag+(cls?' class="'+cls+'"':'')+'>'+html(content)+'</'+tag+'>';
const panel = (idx, inner) => '<section data-beat="'+idx+'"'+(idx===0?'':' hidden')+'>'+inner+'</section>';
const h = t => el('h1', t);
const sub = t => el('p', t, 'sub');
const code = t => el('pre', t);
const source = t => el('footer', t);
const note = t => el('p', t, 'note');
const stat = (n, label) => '<div class="stat">'+el('strong',n)+el('span',label)+'</div>';
const stats = (...b) => '<div class="stats">'+b.join('')+'</div>';
const table = (heads, rows) => '<table><thead><tr>'+heads.map(x=>el('th',x)).join('')+'</tr></thead><tbody>'+
  rows.map(r=>'<tr>'+r.map(x=>el('td',x)).join('')+'</tr>').join('')+'</tbody></table>';

const css = ':root{color-scheme:dark}*{box-sizing:border-box}html,body{width:100%;height:100%;margin:0;overflow:hidden}'
+ 'body{background:#111625;color:#eef3fc;font:22px system-ui,sans-serif;border-top:6px solid #66ddd0;padding:32px 58px}'
+ '.label{display:inline-block;color:#94f1dd;font-weight:760;letter-spacing:.12em;font-size:18px;padding:9px 13px;border:1px solid #459486;border-radius:6px}'
+ 'h1{font-size:52px;line-height:1.04;margin:24px 0 10px}.sub{margin:0 0 20px;color:#c7d3eb;font-size:24px}.note{color:#c3cde1;font-size:20px}'
+ 'pre{color:#e3f3ff;background:#171f32;border:1px solid #374665;padding:22px 26px;border-radius:12px;font:24px/1.45 Consolas,monospace;white-space:pre-wrap;margin:16px 0}'
+ 'footer{color:#aabbd5;font:17px Consolas,monospace;margin-top:23px;overflow-wrap:anywhere}'
+ '.stats{display:flex;gap:14px;margin:30px 0 24px}.stat{flex:1;background:#182b3a;border:1px solid #3c746d;border-radius:10px;padding:18px 22px}'
+ '.stat strong{font-size:35px;display:block;color:#9df5e2}.stat span{display:block;font-size:20px;margin-top:7px}'
+ 'table{width:100%;border-collapse:collapse;font-size:20px;margin-top:23px}td,th{border-bottom:1px solid #34435d;padding:12px 12px;text-align:left}'
+ 'th{color:#a4f3df;background:#172938}tbody tr:nth-child(even){background:#172033}'
+ '.excerpt{font-size:23px;line-height:1.42;max-width:1100px}.excerpt p{margin:12px 0}[hidden]{display:none !important}';
const view = (banner, ...content) =>
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Issuer Fire Drill | capture view</title><style>'+css+
  '</style></head><body>'+el('div',banner,'label')+content.join('')+'</body></html>';
const label = 'RECORDED TESTNET EVIDENCE';
const overview = readme.split('## What it does\n')[1]?.split('\n\n      ')?.[0];
assert.ok(overview && readme.includes('## How to run'));
const workflowText = overview.trim().split('\n\n').slice(0,2).map(p=>p.replace(/\n/g,' ').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1'));
const containOnly = playbook.split('\n  contain: [')[1]?.split('\n    {\n')[0];
assert.match(containOnly, /claw-back/);
const timingTest = codeTest.split('\n  it(').find(s=>s.startsWith("'fails a copy of stolen-tokens whose lock-returned bound"));
assert.ok(timingTest);
const timingLines = timingTest.split('\n').filter(l=>/result\.verdict|result\.failures|late\?\.pass/.test(l));
assert.ok(timingLines.length >= 3);
const modeLine = spec.split('\n').find(l=>l.includes('fully offline') && l.includes('in-memory model'));
assert.ok(modeLine);
const timings = evidence.map(x=>[x.id,x.facts.verdict,'2 ledgers / 10 seconds']);
const prefix = (report, hash) => {
  assert.match(hash,/^[0-9a-f]{64}$/);
  assert.ok(report.includes('https://stellar.expert/explorer/testnet/tx/'+hash));
  return hash.slice(0,8) + '…';
};
const controls = () => table(['Step','Role','Bound','Confirmed ledger','Receipt','Result'],facts.steps.map(step=>
  [step.id,step.role,'≤ '+step.within,step.landedLedger+' (+'+step.ledgersFromBase+')',prefix(e.report,step.txHash),'PASS']));
const checks = () => table(['Check','Observed','Ledger','Result'],facts.checks.filter(c=>
  /mule is frozen|balance of mule|InsufficientFreeTokens|AddressFrozen/.test(c.description))
  // Only defensive outcomes; never reveal the detailed reproduction instruction.
  .map(c=>[c.description.includes(' fails with ') ? 'Further transfer rejected (simulated)' : c.description,
    c.observed,c.atLedger,c.pass?'PASS':'FAIL']));
const views = new Map([
 ['/',view('RECORDING PRESENTER',panel(0,h('Issuer Fire Drill')+sub('Read-only rehearsal material')))],
 ['/workflow',view('README EXCERPTS',panel(0,h('What it does')+'<div class="excerpt">'+workflowText.map(t=>el('p',t)).join('')+'</div>'+source('README.md · What it does')),
  panel(1,h('How to run')+stats(stat('Offline','Repeatable CI rehearsal'),stat('Testnet','Rehearse on an owned Wizard deployment'))+code('npm run demo:sim')+source('README.md · How to run')))],
 ['/offline',view('OFFLINE / SIMULATED',panel(0,h('Run the offline demo')+code('$ npm run demo:sim')+note('Captured command from this checkout; no testnet transaction.')),
  panel(1,h('Run the offline demo')+code('$ npm run demo:sim\n\n'+offline.join('\n'))+note('Genuine CLI result lines; ancillary report paths omitted.')+source('Command exit: 0 · Node CLI')))],
 ['/testnet/stolen-tokens',view(label,
  panel(0,h('Stolen tokens · PASS')+sub('Saved testnet run · incident ledger 6353680')+stats(stat('2 ledgers','Time to contain'),stat('10 seconds','Time to contain'))+source(e.src)),
  panel(1,h('The containment steps')+sub('600 test tokens returned at +1 ledger; final lock at +2 ledgers.')+controls()+source(e.src+' · Controls')),
  panel(2,h('Containment checks · PASS')+sub('State and simulated rejections against the observed testnet state.')+checks()+source(e.src+' · Containment checks')))],
 ['/playbook',view('CODE EXCERPT / TESTNET REPORT',
  panel(0,h('The Wizard supplies the controls')+sub('Issuer Fire Drill supplies the rehearsal and timing bounds.')+
   code('contain: [\n'+containOnly.trimEnd())+source('src/playbooks/stolen-tokens.ts · first containment steps')),
  panel(1,h('Check the declared timing bounds')+sub('The final lock waits for the return and first balance lock.')+controls()+
    source(e.src+' · Controls · published receipt references on stellar.expert')))],
 ['/testnet/summary',view(label,panel(0,h('Three rehearsals · all PASS')+sub('Measured containment only, not setup, restoration or wall-clock runtime.')+
   table(['Committed report','Verdict','Time to contain'],timings)+source('reports/evidence/ · verdict and timing excerpts')))],
 ['/engineering',view('ENGINEERING NOTES / SOURCE EXCERPTS',
  panel(0,h('One runner, two chain modes')+sub('Practice offline, verify real containment on testnet.')+
   stats(stat('SimChain','In-memory model'),stat('RpcChain','Stellar testnet adapter'))+note('The offline model does not verify identity claim signatures.')+
   source('design spec · Simulated mode and Testing strategy')),
  panel(1,h('Late containment must fail')+sub('The real negative test checks the landing deadline, not just transaction success.')+
   code(timingLines.join('\n'))+note('Source excerpt, not recorded output. Offline mode does not verify identity claim signatures.')+
   source('test/e2e/sim-playbooks.test.ts · negative deadline assertion')))],
]);
const headers = {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"};
export function start() {
  const server = createServer((req,res) => {
    const found = req.method === 'GET' ? views.get(req.url ?? '') : undefined;
    res.writeHead(found ? 200 : 404, headers);
    res.end(found ?? 'Not found');
  });
  return new Promise((resolve,reject)=> server.once('error',reject).listen(4173,'127.0.0.1',()=>resolve(server)));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await start();console.log('Loopback recording presenter is running.');
}
