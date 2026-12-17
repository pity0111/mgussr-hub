/**
 * Drives the built app in headless Chrome over the DevTools Protocol and
 * reports any runtime error that fires while playing a round.
 *
 * This exists because three modes rendered fine before the first guess and
 * went blank after it — the failure is in browser runtime, not something the
 * unit tests or a production build can see.
 *
 * Usage: node scripts/e2e-guess.mjs [port]
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = Number(process.argv[2] ?? 4173);
const DEBUG_PORT = 9222;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(path.join(tmpdir(), 'cdp-'));
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  'about:blank',
]);
chrome.stderr.on('data', () => {});

async function targetWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error('Chrome DevTools endpoint never came up');
}

function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const events = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id != null && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  });

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });

  return { ready, send, events, close: () => ws.close() };
}

/**
 * Text to type per scenario. Each is a real entry in the catalogue for that
 * mode — typing a hero name into the ability box is correctly rejected, which
 * would look like a false failure here. Modes listed with a `click` selector in
 * `scenarios` have no text box: their clue is the input.
 */
const WRONG_GUESS = {
  item: 'Tango',
  itemText: 'Tango',
  abilityNumbers: 'Starbreaker',
  dispatcher: 'Starbreaker',
  stats: 'Axe',
  ability: 'Axe',
  quote: 'Axe',
  loadingscreen: 'Axe',
  build: 'Axe',
  addressee: 'Axe',
  silhouette: 'Axe',
  pixel: 'Axe',
  anatomy: 'Axe',
};

const scenarios = [
  { route: '/play/item', kind: 'item' },
  { route: '/play/item-text', kind: 'itemText' },
  { route: '/play/ability-numbers', kind: 'abilityNumbers' },
  { route: '/play/dispatcher', kind: 'dispatcher' },
  { route: '/play/stats', kind: 'stats' },
  { route: '/play/ability', kind: 'ability' },
  { route: '/play/quote', kind: 'quote' },
  { route: '/play/loadingscreen', kind: 'loadingscreen' },
  { route: '/play/build', kind: 'build' },
  { route: '/play/addressee', kind: 'addressee' },
  { route: '/play/intruder', kind: 'intruder', click: '.clue .cards .card:not(:disabled)' },
  { route: '/play/odd-hero', kind: 'oddHero', click: '.clue .cards .card:not(:disabled)' },
  { route: '/play/race', kind: 'race', click: '.clue .options .race-opt:not(:disabled)' },
  // Hangman spends letters, not guesses: there is no `.tries` list to check.
  {
    route: '/play/hangman',
    kind: 'hangman',
    click: '.clue .keyboard .key:not(:disabled)',
    noTries: true,
  },
  { route: '/play/silhouette', kind: 'silhouette' },
  { route: '/play/pixel', kind: 'pixel' },
  { route: '/play/anatomy', kind: 'anatomy' },
];

const client = await connect(await targetWs());
await client.ready;
await client.send('Runtime.enable');
await client.send('Page.enable');
await client.send('Log.enable');

/**
 * Installs collectors before any document script runs, so load-time failures
 * are captured. Runtime.enable alone misses errors thrown while the very first
 * bundle evaluates.
 */
await client.send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__errors = [];
    window.addEventListener('error', (e) => {
      window.__errors.push((e.error && e.error.stack) || e.message || String(e));
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      window.__errors.push('unhandledrejection: ' + ((r && r.stack) || String(r)));
    });
    const origError = console.error;
    console.error = function (...args) {
      window.__errors.push('console.error: ' + args.map((a) => (a && a.stack) || String(a)).join(' '));
      origError.apply(console, args);
    };
  `,
});

async function evalJs(expression) {
  const res = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description ?? 'eval failed');
  }
  return res.result.value;
}

let failures = 0;

for (const { route, kind, click, noTries } of scenarios) {
  client.events.length = 0;

  await client.send('Page.navigate', { url: `http://localhost:${PORT}${route}` });
  await sleep(1200);

  // Type into the guess box the way a player would: set the value, fire the
  // event Vue's v-model listens for, then submit the form. Click modes have no
  // box — the clue is the input, so a card / button / key is clicked instead.
  let typed;
  if (click) {
    typed = await evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(click)});
      if (!el) return 'no target found';
      el.click();
      return 'clicked';
    })()`);
  } else {
    typed = await evalJs(`(() => {
      const input = document.querySelector('.guess-box input');
      if (!input) return 'no input found';
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(WRONG_GUESS[kind])});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return 'typed';
    })()`);

    await sleep(150);
    await evalJs(`(() => {
      const form = document.querySelector('.guess-box form');
      if (!form) return 'no form';
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return 'submitted';
    })()`);
  }

  await sleep(700);

  const rendered = await evalJs(`document.querySelector('#app').innerText.trim().length`);
  const stillHasApp = await evalJs(`!!document.querySelector('.play, .result, .menu')`);

  // Images are the thing that silently fails: a hotlinked loading screen can
  // 404 or fall back to a placeholder and leave the clue box empty.
  const imgs = await evalJs(`(() => {
    const list = [...document.querySelectorAll('img')];
    return JSON.stringify({
      total: list.length,
      loaded: list.filter((i) => i.complete && i.naturalWidth > 0).length,
      broken: list.filter((i) => i.complete && i.naturalWidth === 0).length,
      sources: list.slice(0, 3).map((i) => i.getAttribute('src')),
    });
  })()`)
    .then((s) => JSON.parse(s))
    .catch(() => ({ total: 0, loaded: 0, broken: 0, sources: [] }));

  if (imgs.broken > 0) {
    failures++;
    console.log(`\n=== ${route}  (${typed})`);
    console.log(`    БИТЫХ КАРТИНОК: ${imgs.broken} из ${imgs.total}`);
    for (const s of imgs.sources) console.log(`      ${s}`);
  }

  // A guess that resolves should leave a chip in the attempts list. This
  // catches a silent no-op where the input is accepted but nothing is recorded.
  const tries = await evalJs(`document.querySelectorAll('.tries li').length`);
  if (tries === 0 && !noTries) {
    failures++;
    const detail = await evalJs(`JSON.stringify({
      noMatch: !!document.querySelector('.no-match'),
      suggestions: document.querySelectorAll('.suggestions li').length,
      inputValue: document.querySelector('.guess-box input')?.value ?? null,
      hasResult: !!document.querySelector('.result'),
      resultClass: document.querySelector('.result')?.className ?? null,
      resultText: document.querySelector('.result .verdict')?.innerText?.trim() ?? null,
      hasTriesSection: !!document.querySelector('.tries'),
      triesHtml: document.querySelector('.tries')?.innerHTML?.slice(0, 160) ?? null,
      hasTable: !!document.querySelector('.clue table'),
      clueText: document.querySelector('.clue')?.innerText?.trim().slice(0, 120) ?? null
    })`)
      .then((s) => JSON.parse(s))
      .catch(() => ({}));
    console.log(`\n=== ${route}  (${typed})`);
    console.log(`    ПОПЫТКА НЕ ЗАСЧИТАЛАСЬ`);
    console.log(`    ${JSON.stringify(detail)}`);
    continue;
  }

  const errors = client.events
    .filter((e) => e.method === 'Runtime.exceptionThrown')
    .map((e) => e.params.exceptionDetails?.exception?.description ?? e.params.exceptionDetails?.text);

  const consoleErrors = client.events
    .filter((e) => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
    .map((e) => e.params.args.map((a) => a.value ?? a.description).join(' '));

  const early = await evalJs('JSON.stringify(window.__errors || [])').then((s) => JSON.parse(s)).catch(() => []);

  const all = [...early, ...errors, ...consoleErrors];

  const diag = await evalJs(
    'JSON.stringify({ready: document.readyState, bodyLen: document.body.innerHTML.length, url: location.pathname})'
  ).then((s) => JSON.parse(s)).catch(() => ({}));

  console.log(`\n=== ${route}  (${typed})`);
  console.log(`    readyState=${diag.ready} bodyHTML=${diag.bodyLen} текста=${rendered} разметка=${stillHasApp}`);
  if (all.length) {
    failures++;
    for (const e of all.slice(0, 2)) {
      console.log(`    ОШИБКА:`);
      console.log(
        e
          .split('\n')
          .slice(0, 6)
          .map((l) => `      ${l}`)
          .join('\n')
      );
    }
  } else {
    console.log('    ошибок нет');
  }
}

client.close();
chrome.kill();
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* profile cleanup is best-effort */
}

/* ------------------------------------------------- Russian input, in-browser */

/**
 * Verifies the guess box in the real app accepts a Russian nickname and an
 * English name typed on a Russian keyboard layout. The unit test covers the
 * lookup tables; this proves the wiring reaches the store.
 */
const RU_CASES = [
  { text: 'баратрум', route: '/play/stats', expect: 'Spirit Breaker' },
  { text: 'Яугы', route: '/play/stats', expect: 'Zeus' },
];

const chrome2 = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT + 1}`,
  `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'cdp-ru-'))}`,
  '--no-first-run',
  '--disable-gpu',
  'about:blank',
]);
chrome2.stderr.on('data', () => {});

async function wsUrl(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('no devtools');
}

const ws2 = new WebSocket(await wsUrl(DEBUG_PORT + 1));
let id2 = 0;
const pending2 = new Map();
ws2.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id != null && pending2.has(m.id)) {
    const { resolve, reject } = pending2.get(m.id);
    pending2.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  }
});
await new Promise((r) => ws2.addEventListener('open', r, { once: true }));
const send2 = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const mid = ++id2;
    pending2.set(mid, { resolve, reject });
    ws2.send(JSON.stringify({ id: mid, method, params }));
  });
const eval2 = async (expression) => {
  const r = await send2('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval error');
  return r.result.value;
};

let ruFailures = 0;
for (const { text, route, expect } of RU_CASES) {
  await send2('Page.navigate', { url: `http://localhost:${PORT}${route}` });
  await sleep(1600);

  await eval2(`(() => {
    const input = document.querySelector('.guess-box input');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(text)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.guess-box form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return true;
  })()`);
  await sleep(700);

  // The attempt chip shows the hero the store resolved, and the round ends when
  // it was the right one.
  const got = await eval2(
    `(() => {
      const chip = document.querySelector('.tries li span');
      const won = !!document.querySelector('.result.won');
      return JSON.stringify({ chip: chip ? chip.textContent.trim() : null, won });
    })()`
  ).then((s) => JSON.parse(s));

  // Either it was the answer (round won) or it was recorded as a guess.
  const ok = got.won ? true : got.chip === expect;
  if (!ok) ruFailures++;
  console.log(
    `\n=== русский ввод "${text}" (${route})`
  );
  console.log(`    ожидали: ${expect}  получили: ${got.chip ?? '(раунд выигран)'}  ${ok ? 'ОК' : 'НЕ РАСПОЗНАНО'}`);
}

ws2.close();
chrome2.kill();

console.log(
  failures === 0 && ruFailures === 0
    ? '\nвсе сценарии чистые, русский ввод работает'
    : `\nошибок: сценарии ${failures}, русский ввод ${ruFailures}`
);
process.exit(failures === 0 && ruFailures === 0 ? 0 : 1);