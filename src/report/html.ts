import type { DrillResult, StepResult } from '../core/result.js';
import { findings } from './advice.js';
import { accountUrl, contractUrl, txUrl } from './links.js';

const STYLE = `
:root{color-scheme:light dark;--bg:#f7f7f5;--card:#fff;--ink:#17202a;--mute:#5d6875;--line:#dfe2e6;--ok:#137a4b;--bad:#b3261e;--warn:#8a5a00;--band:#e8eef7;--link:#1757a6}
@media(prefers-color-scheme:dark){:root{--bg:#101418;--card:#181e24;--ink:#e8edf2;--mute:#9aa6b2;--line:#2c353f;--ok:#4cc38a;--bad:#ff8a80;--warn:#f0b64e;--band:#232d3a;--link:#8ab8ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:980px;margin:0 auto;padding:24px 16px 64px}h1{margin:0 0 4px;font-size:26px}h2{margin:0;font-size:19px}h3{margin:22px 0 8px;font-size:15px}
a{color:var(--link)}.mute{color:var(--mute)}.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:18px;margin-top:18px}
.stats{display:flex;flex-wrap:wrap;gap:12px;margin-top:18px}.stat{flex:1 1 170px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
.stat b{display:block;font-size:24px}.pill{display:inline-block;border:1px solid currentColor;border-radius:99px;padding:0 9px;font-size:12px;font-weight:600}
.ok{color:var(--ok)}.bad{color:var(--bad)}.warn{color:var(--warn)}.head{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13.5px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mute);font-weight:600}code{font:12.5px ui-monospace,Consolas,monospace;word-break:break-all}ul{padding-left:18px;margin:6px 0}
svg text{fill:var(--ink);font:12px system-ui,sans-serif}svg .axis{fill:var(--mute)}
`;

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function link(text: string, url: string | null): string {
  return url === null ? esc(text) : `<a href="${esc(url)}">${esc(text)}</a>`;
}

function short(value: string): string {
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function tx(result: DrillResult, hash: string | null): string {
  return hash === null ? '—' : link(`${hash.slice(0, 8)}…`, txUrl(result.mode, hash));
}

function verdict(pass: boolean, fail = 'FAIL'): string {
  return pass ? '<span class="pill ok">PASS</span>' : `<span class="pill bad">${fail}</span>`;
}

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const head = headers.map((header) => `<th>${header}</th>`).join('');
  const body = rows.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('');
  return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function stepState(step: StepResult): string {
  if (step.status === 'skipped') {
    return 'SKIPPED';
  }
  return step.status === 'failed' ? 'FAILED' : 'LATE';
}

// Ledgers relative to the incident. Each control shows its allowed window as a band and the ledger it landed in.
function timeline(result: DrillResult): string {
  const incident = result.incident;
  if (incident === null || result.detection === null) {
    return '<p class="mute">No timeline: the drill did not get as far as an alert.</p>';
  }
  const rows = result.steps.map((step) => ({
    step,
    start: step.baseLedger - incident.ledger,
    end: step.baseLedger - incident.ledger + step.within,
    at: step.landedLedger === null ? null : step.landedLedger - incident.ledger,
  }));
  const last = Math.max(1, ...rows.map((row) => Math.max(row.end, row.at ?? 0)));
  const left = 150;
  const width = 900;
  const unit = (width - left - 20) / last;
  const x = (ledger: number): number => Math.round((left + ledger * unit) * 10) / 10;
  const height = 30 + (rows.length + 1) * 26;
  const step = Math.max(1, Math.ceil(last / 16));
  const parts: string[] = [];
  for (let ledger = 0; ledger <= last; ledger += step) {
    parts.push(
      `<line x1="${x(ledger)}" y1="20" x2="${x(ledger)}" y2="${height}" stroke="var(--line)"/>`,
      `<text class="axis" x="${x(ledger)}" y="14" text-anchor="middle">+${ledger}</text>`,
    );
  }
  const detected = result.detection.ledgersToDetect;
  parts.push(
    '<text x="0" y="41">incident, then alert</text>',
    `<circle cx="${x(0)}" cy="37" r="6" fill="var(--bad)"><title>incident, ledger ${incident.ledger}</title></circle>`,
    `<path d="M${x(detected)} 30l7 7-7 7-7-7z" fill="none" stroke="var(--warn)" stroke-width="2"><title>alert, +${detected} ledgers</title></path>`,
  );
  rows.forEach((row, index) => {
    const y = 56 + index * 26;
    const colour = row.step.pass ? 'var(--ok)' : 'var(--bad)';
    parts.push(
      `<text x="0" y="${y + 11}">${esc(row.step.id)}</text>`,
      `<rect x="${x(row.start)}" y="${y}" width="${Math.max(2, x(row.end) - x(row.start))}" height="14" rx="4" fill="var(--band)"><title>allowed: +${row.start} to +${row.end}</title></rect>`,
      row.at === null
        ? `<text x="${x(row.start) + 6}" y="${y + 11}" style="fill:var(--bad)">${stepState(row.step)}</text>`
        : `<circle cx="${x(row.at)}" cy="${y + 7}" r="7" fill="${colour}"><title>${esc(row.step.description)}: landed +${row.at} ledgers</title></circle>`,
    );
  });
  return `<div class="scroll"><svg viewBox="0 0 ${width} ${height}" width="100%" style="min-width:640px" role="img" aria-label="Control timeline in ledgers after the incident">${parts.join('')}</svg></div><p class="mute">Ledgers after the incident (about 5 s each). Band: allowed window. Dot: when the control landed. Diamond: when the alert fired.</p>`;
}

function fixList(result: DrillResult): string {
  const found = findings(result);
  if (found.length === 0) {
    return '<p>Nothing to fix from this run.</p>';
  }
  return `<ul>${found
    .map(
      (finding) =>
        `<li><span class="pill ${finding.level === 'fix' ? 'bad' : 'warn'}">${finding.level === 'fix' ? 'FIX' : 'WATCH'}</span> <b>${esc(finding.title)}.</b> ${esc(finding.detail)}</li>`,
    )
    .join('')}</ul>`;
}

function duration(value: DrillResult['timeToContain'], none: string): string {
  return value === null ? none : `${value.ledgers} ledgers (${value.seconds} s)`;
}

function drill(result: DrillResult): string {
  const detection = result.detection;
  const alert =
    detection === null
      ? 'no alert'
      : `alert ${detection.ledgersToDetect} ledgers after it: ${esc(detection.amount)} ${esc(result.symbol)} left ${link(short(detection.sender), accountUrl(result.mode, detection.sender))} for ${link(short(detection.recipient), accountUrl(result.mode, detection.recipient))} (threshold ${esc(detection.threshold)})`;
  const incident =
    result.incident === null ? 'not run' : `${esc(result.incident.label)}, ledger ${result.incident.ledger}, tx ${tx(result, result.incident.hash)}`;
  const restores = result.steps.some((step) => step.phase === 'restore');
  return `<section class="card" id="${esc(result.playbookId)}">
<div class="head"><h2>${esc(result.title)}</h2>${verdict(result.verdict === 'PASS')}</div>
<p>${esc(result.narrative)}</p>
<p class="mute">Incident: ${incident}<br>Detection: ${alert}<br>Time to contain: <b>${duration(result.timeToContain, 'not contained')}</b>${restores ? ` · time to restore: <b>${duration(result.timeToRestore, 'not restored')}</b>` : ''}</p>
<h3>Timeline</h3>${timeline(result)}
<h3>What to fix</h3>${fixList(result)}
<h3>Controls</h3>${table(
    ['control', 'what it did', 'role', 'signer', 'limit', 'landed', 'tx', 'result'],
    result.steps.map((step) => [
      `<code>${esc(step.id)}</code>`,
      esc(step.description) + (step.error === null ? '' : `<br><span class="bad">${esc(step.error)}</span>`),
      esc(step.role),
      link(short(step.signer), accountUrl(result.mode, step.signer)),
      `+${step.within}`,
      step.ledgersFromBase === null ? '—' : `+${step.ledgersFromBase}`,
      tx(result, step.txHash),
      verdict(step.pass, stepState(step)),
    ]),
  )}
<h3>Proof that it is contained</h3>${table(
    ['after', 'must be true', 'observed', 'ledger', 'result'],
    result.checks.map((check) => [
      check.phase === 'contained' ? 'containment' : 'restore',
      esc(check.description),
      esc(check.observed),
      String(check.atLedger),
      verdict(check.pass),
    ]),
  )}
<p class="mute">${result.mode === 'testnet' ? 'Checks are reads and simulated transfers against testnet state at that ledger.' : 'Checks ran against the in-memory model.'} Run ${esc(result.startedAt)}. Token <code>${link(result.contracts.token, contractUrl(result.mode, result.contracts.token))}</code></p>
</section>`;
}

// One self-contained page (no scripts, no external assets) covering every drill of a run.
export function renderHtml(results: readonly DrillResult[]): string {
  const passed = results.filter((result) => result.verdict === 'PASS').length;
  const times = results.flatMap((result) => (result.timeToContain === null ? [] : [result.timeToContain]));
  const slowest = times.reduce<(typeof times)[number] | null>(
    (worst, time) => (worst === null || time.ledgers > worst.ledgers ? time : worst),
    null,
  );
  const controls = results.flatMap((result) => result.steps);
  const toFix = results.flatMap((result) => findings(result)).filter((finding) => finding.level === 'fix').length;
  const simulated = results.some((result) => result.mode === 'simulated');
  const stat = (label: string, value: string, tone = ''): string =>
    `<div class="stat"><span class="mute">${label}</span><b class="${tone}">${value}</b></div>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Issuer Fire Drill report</title><style>${STYLE}</style></head><body><main>
<h1>Issuer Fire Drill report</h1>
<p class="mute">Did each incident control of this Stellar token work, and how fast? Incidents are staged by the drill on ${simulated ? 'an in-memory model (SIMULATED: nothing here is on-chain)' : 'Stellar testnet; every transaction links to stellar.expert'}.</p>
<div class="stats">
${stat('drills passed', `${passed} of ${results.length}`, passed === results.length ? 'ok' : 'bad')}
${stat('controls in time', `${controls.filter((step) => step.pass).length} of ${controls.length}`)}
${stat('slowest containment', slowest === null ? 'none' : `${slowest.ledgers} ledgers · ${slowest.seconds} s`)}
${stat('items to fix', String(toFix), toFix === 0 ? 'ok' : 'bad')}
</div>
<div class="card">${table(
    ['drill', 'time to contain', 'controls', 'result'],
    results.map((result) => [
      `<a href="#${esc(result.playbookId)}">${esc(result.title)}</a>`,
      duration(result.timeToContain, 'not contained'),
      `${result.steps.filter((step) => step.pass).length} of ${result.steps.length}`,
      verdict(result.verdict === 'PASS'),
    ]),
  )}</div>
${results.map((result) => drill(result)).join('\n')}
<div class="card"><h2>What this does not test</h2><ul>
<li>Real theft detection: the incident is staged, and the alert is a single size threshold over the drill's own wallets.</li>
<li>People: a script fires the controls, so approval and signing delays of a real team are not in these times.</li>
<li>Production identity (KYC), compliance modules, and mainnet.</li></ul></div>
</main></body></html>
`;
}
