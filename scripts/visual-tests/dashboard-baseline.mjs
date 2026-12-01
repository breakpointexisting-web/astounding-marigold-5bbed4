// Local production baseline, no login, database access, storage state or uploads.
// Git Bash, from the worktree with its own freshly built standalone server running:
// PLAYWRIGHT_CORE=/absolute/path/to/playwright-core node scripts/visual-tests/dashboard-baseline.mjs after
// Supply a NEW label for each run. Original 'before' evidence is read-only.
// Optional quick pass: BASELINE_WIDTHS=390 BASELINE_STATES=ready,empty BASELINE_THEMES=light
// BASELINE_LANGS=fr,ar BASELINE_SKIP_PERF=1 BASELINE_SKIP_AXE=1. CHROMIUM_EXECUTABLE_PATH
// selects an existing local browser; no downloads, app startup or build in this script.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { checkAfterState, checkFirstFold, checkAfterInteractions, checkFirstTab, checkScrollOrigin, setLocale, themeControl, demoLabel } from './dashboard-after.mjs';

const require = createRequire(import.meta.url);
const pw = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = require(pw);
const root = fileURLToPath(new URL('../../', import.meta.url));
const label = process.argv[2];
assert(label && label !== 'before', 'Supply a new capture label; original before evidence is read-only');
assert.match(label, /^[a-z][a-z0-9-]{0,39}$/);
// `after` and `after-…` select the redesigned fixture; legacy captures keep their original contract.
const after = /^after(?:-|$)/.test(label);
const port = Number(process.env.BASELINE_PORT || 3417);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const origin = `http://127.0.0.1:${port}`;
const out = path.join(root, 'docs/redesign', label);
function subset(name, allowed) {
  const raw = process.env['BASELINE_' + name];
  const values = raw === undefined ? allowed : raw.split(',').map(s=>s.trim());
  assert(values.length && values.every(v=>allowed.includes(v)) && new Set(values).size===values.length, `Invalid BASELINE_${name}; allowed: ${allowed.join(',')}`);
  return values;
}
function flag(name) {
  const value = process.env['BASELINE_SKIP_' + name] ?? '0';
  assert(['0','1'].includes(value), `BASELINE_SKIP_${name} must be 0 or 1`);
  return value === '1';
}
const widths = {1440:900,1024:768,390:844};
const viewports = subset('WIDTHS',['1440','1024','390']).map(w=>({width:Number(w),height:widths[w]}));
const states = subset('STATES',['ready','empty','error','loading',...(after ? ['partial','extreme'] : [])]);
const themes = subset('THEMES',['light','dark']);
const languages = subset('LANGS',after ? ['fr','ar'] : ['fr']);
const skipPerf = flag('PERF'), skipAxe = flag('AXE'), skipInteractions = flag('INTERACTIONS');
const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
if (executablePath) assert(path.isAbsolute(executablePath), 'CHROMIUM_EXECUTABLE_PATH must be an absolute local path');
const fixedTime = '2026-12-01T10:00:00.000Z';
const fleet = '/api/vehicles?status=available';
const routeFor = state => '/cockpit' + (state === 'ready' ? '' : `?state=${state}`);
const save = (name, data) => writeFile(path.join(out, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const round = x => Number.isFinite(x) ? Math.round(x * 10) / 10 : null;

// All forwarded requests are unauthenticated GETs to this loopback fixture.
// Path alone is not sufficient: an image proxy or API ending in .png is not a static asset.
const fixedAssets = new Set(['/favicon.ico','/icon.png','/apple-icon.png','/logo-agence.png','/logo-agence-small.png','/manifest.webmanifest']);
function allowedRequest(u, state) {
  if (u.origin !== origin || u.username || u.password) return false;
  if (u.pathname === '/cockpit') {
    const q = u.searchParams;
    return [...q.keys()].every(k => ['state','period','_rsc'].includes(k) && q.getAll(k).length === 1)
      && (q.get('state') ?? 'ready') === state
      && (!q.has('period') || ['month','week','previous'].includes(q.get('period')))
      && (!q.has('_rsc') || /^[\w-]{1,64}$/.test(q.get('_rsc')));
  }
  return fixedAssets.has(u.pathname) || /^\/(?:_next\/static\/|fonts\/|icons\/)[\w./~@-]+\.(?:js|css|woff2?|ttf|png|ico|webp|svg|jpe?g)$/i.test(u.pathname);
}

async function open(browser, viewport, state, instrument = false, rescue = null) {
  const context = await browser.newContext({ viewport, locale: 'fr-FR', timezoneId: 'Africa/Casablanca', colorScheme: 'light', deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  const audit = { simulatedCatalog: [], documents: [], blocked: [], pageErrors: [], responseErrors: [] };
  page.on('pageerror', error => audit.pageErrors.push(error.name));
  page.on('response', response => {
    const u = new URL(response.url());
    if (response.request().resourceType() === 'document') audit.documents.push({path:u.pathname + u.search, status:response.status()});
    if (response.status() >= 400 && (after || u.pathname + u.search !== fleet)) audit.responseErrors.push({path:u.pathname, status:response.status()});
  });
  // Never continue a request directly: Playwright's route handler is only
  // called for the first URL in a redirect chain. Inspect the first response.
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (!after && req.method() === 'GET' && u.origin === origin && u.pathname + u.search === fleet) {
      // Optional legacy comparison only: synthetic denial, never contact an API.
      audit.simulatedCatalog.push({path:fleet, status:401, synthetic:true});
      return route.fulfill({status:401, contentType:'application/json', body:'{}'});
    }
    if (req.method() !== 'GET' || !allowedRequest(u,state)) {
      audit.blocked.push(req.method() + ' ' + (u.origin === origin ? u.pathname : '[other origin]'));
      return route.abort();
    }
    const response = await route.fetch({maxRedirects:0});
    try {
      if (response.status() >= 300 && response.status() < 400) {
        audit.blocked.push(`redirect from ${u.pathname}`);
        return await route.abort();
      }
      return await route.fulfill({response});
    } finally { await response.dispose(); }
  });
  await context.routeWebSocket('**/*', ws => { audit.blocked.push('WebSocket'); ws.close(); });
  if (!instrument) await page.clock.setFixedTime(new Date(fixedTime));
  // Playwright's clock shim also replaces Performance on this Chromium version.
  // Freeze Date only for timing runs, leaving navigation, paint and resources native.
  if (instrument) await page.addInitScript(iso => {
    const DateImpl = Date;
    const ms = DateImpl.parse(iso);
    window.Date = new Proxy(DateImpl, {
      construct(target, args, newTarget) { return Reflect.construct(target, args.length ? args : [ms], newTarget); },
      apply() { return new DateImpl(ms).toString(); },
      get(target, key, receiver) { return key === 'now' ? () => ms : Reflect.get(target, key, receiver); },
    });
  }, fixedTime);
  if (instrument) await page.addInitScript(({ readyText, redesigned }) => {
    const marks = window.__baseline = { headingMs: null, fixtureReadyMs: null, lcpMs: null, cls: 0 };
    const observer = new MutationObserver(() => {
      const main = document.querySelector('main#contenu-principal');
      if (!main) return;
      if (marks.headingMs === null && main.querySelector('h1')) marks.headingMs = performance.now();
      if (main.textContent.includes(readyText) && (!redesigned || main.querySelector('[data-testid="priority-case"]'))) {
        marks.fixtureReadyMs = performance.now(); observer.disconnect();
      }
    });
    observer.observe(document, { childList:true, subtree:true, characterData:true });
    new PerformanceObserver(list => { for (const e of list.getEntries()) marks.lcpMs = e.startTime; }).observe({type:'largest-contentful-paint',buffered:true});
    let first = -Infinity, last = -Infinity, sum = 0;
    new PerformanceObserver(list => { for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      if (e.startTime - last >= 1000 || e.startTime - first >= 5000) { first=e.startTime; sum=0; }
      last=e.startTime; sum+=e.value; marks.cls=Math.max(marks.cls,sum);
    }}).observe({type:'layout-shift',buffered:true});
  }, { readyText: after ? demoLabel.fr : 'Aperçu hors session', redesigned: after });
  const response = await page.goto(origin + routeFor(state), {waitUntil:'load'});
  assert.equal(response?.status(), 200);
  const main = page.locator('main#contenu-principal');
  if (!after) await main.getByRole('heading', {name:'Tableau de bord',level:1,exact:true}).waitFor();
  if (after) {
    await checkAfterState(page, state, 'fr');
  } else if (state === 'loading') {
    await main.locator('[data-slot="skeleton"]').first().waitFor();
  } else if (state === 'error') {
    await main.getByText('Le tableau de bord n’a pas pu se charger', {exact:true}).waitFor();
    await main.getByRole('button',{name:'Réessayer'}).waitFor();
  } else {
    await main.getByText('Aperçu hors session', {exact:true}).waitFor();
    assert(audit.simulatedCatalog.length, 'Legacy fixture did not request its simulated catalog');
    await main.getByRole('tab',{name:/Retours/}).waitFor();
    if (state === 'empty') {
      await main.getByText('Tout est traité',{exact:true}).waitFor();
      await main.getByText('Aucun retour aujourd’hui',{exact:true}).waitFor();
    } else { assert.equal(await main.getByText('Tout est traité',{exact:true}).count(), 0); }
  }
  assert.deepEqual(audit.blocked, []);
  return {context,page,audit};
}

async function setView(page, theme, lang = 'fr', verifyLoading = false) {
  if (lang === 'ar') await page.getByRole('button',{name:'العربية',exact:true}).click();
  if (after) await page.waitForFunction(l => document.documentElement.lang === l && getComputedStyle(document.querySelector('main')).direction === (l === 'ar' ? 'rtl' : 'ltr'), lang);
  if (theme === 'dark') await page.getByRole('button',{name:lang === 'fr' ? 'Basculer le thème' : 'تغيير المظهر',exact:true}).click();
  await page.waitForFunction(t => document.documentElement.classList.contains(t) && document.documentElement.style.colorScheme === t, theme);
  await page.mouse.move(0,0);
  await page.evaluate(async () => {
    document.querySelector('main').scrollTo(0,0); window.scrollTo(0,0);
    await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function testInteractions(page, state) {
  const results = {};
  async function test(name, fn) {
    try { await fn(); results[name] = 'pass'; }
    catch (err) { results[name] = 'fail: ' + String(err.name); }
  }
  if (state === 'ready') {
    await test('skipLink', async () => {
      await page.keyboard.press('Tab');
      assert(await page.locator('a[href="#contenu-principal"]').evaluate(a => a === document.activeElement));
      await page.keyboard.press('Enter');
      assert(await page.locator('main').evaluate(m => m === document.activeElement));
    });
    await test('movementTabs', async () => {
      for (const name of [/Départs/,/Retours/]) {
        const tab = page.getByRole('tab',{name}); await tab.click(); assert.equal(await tab.getAttribute('aria-selected'),'true');
      }
    });
    await test('commandPalette', async () => {
      const dialog = page.getByRole('dialog');
      await page.keyboard.press('Control+k'); await dialog.waitFor({timeout:3000});
      await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden',timeout:3000});
    });
  } else if (state === 'error') {
    await test('retryReloadsErrorFixture', async () => {
      await Promise.all([page.waitForEvent('domcontentloaded',{timeout:5000}),page.getByRole('button',{name:'Réessayer'}).click()]);
      await page.getByText('Le tableau de bord n’a pas pu se charger',{exact:true}).waitFor({timeout:5000});
    });
  }
  return results;
}

async function axeCheck(page) {
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  return page.evaluate(async () => {
    const {violations, incomplete, passes} = await window.axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
    return { passes:passes.length, violations:violations.map(v => ({id:v.id, impact:v.impact, help:v.help, nodes:v.nodes.map(n => n.target)})), incomplete:incomplete.map(v => ({id:v.id,nodes:v.nodes.length})) };
  });
}

async function measure(browser, viewport) {
  const {context,page,audit} = await open(browser,viewport,'ready',true);
  try {
    await page.evaluate(() => document.fonts.ready);
    // Fixed observation window after the fixture is ready, before user interaction.
    await page.waitForTimeout(500);
    const result = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const assets = performance.getEntriesByType('resource').map(e => ({path:new URL(e.name).pathname, encoded:e.encodedBodySize, decoded:e.decodedBodySize, transfer:e.transferSize})).filter(e => /\.(css|js)$/.test(e.path));
      return {ttfbMs:nav.responseStart, dclMs:nav.domContentLoadedEventEnd, loadMs:nav.loadEventEnd, fcpMs:performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null, ...window.__baseline, assets};
    });
    for (const k of Object.keys(result).filter(k => k.endsWith('Ms'))) result[k]=round(result[k]);
    result.bytes = {};
    for (const ext of ['js','css']) {
      const matches=result.assets.filter(a => a.path.endsWith('.'+ext)); assert(matches.length && matches.every(e=>e.encoded>0));
      result.bytes[ext] = Object.fromEntries(['encoded','decoded','transfer'].map(k => [k,matches.reduce((n,a)=>n+a[k],0)]));
    }
    assert(result.fixtureReadyMs !== null); assert.deepEqual(audit.blocked, []);
    return result;
  } finally { await context.close(); }
}

// No site/root/API preflight: open() records the public fixture document itself.
const selection = { viewports, states, themes, languages, skipAxe, skipInteractions, skipPerf };
const subsetRun = skipAxe || skipInteractions || skipPerf || viewports.length !== 3 || states.length !== (after ? 6 : 4) || themes.length !== 2 || languages.length !== (after ? 2 : 1);
const git = (...args) => execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
const buildId = (await readFile(path.join(root,'.next/standalone/.next/BUILD_ID'),'utf8')).trim();
const revision = process.env.BASELINE_REVISION || git('rev-parse','HEAD');
assert.match(revision,/^[0-9a-f]{40}$/);
const perfOnly = process.argv[3] === '--performance-only';
assert(process.argv.length === (perfOnly ? 4 : 3) && !(perfOnly && skipPerf), 'Invalid arguments or conflicting performance flags');
const matrixFile = lang => lang === 'fr' ? 'matrix.json' : 'matrix.ar.json';
if (perfOnly) {
  const recorded = JSON.parse(await readFile(path.join(out,'scenarios.json'),'utf8'));
  assert.equal(recorded.revision,revision); assert.equal(recorded.buildId,buildId);
  assert.deepEqual(recorded.viewports,viewports); assert.deepEqual(recorded.themes,themes);
  assert.deepEqual(Object.keys(recorded.states),states); assert.deepEqual(recorded.uiLanguages ?? ['fr'],languages);
  for (const lang of languages) assert.equal(JSON.parse(await readFile(path.join(out,matrixFile(lang)),'utf8')).length,viewports.length * themes.length * states.length);
} else { await mkdir(path.dirname(out),{recursive:true}); await mkdir(out); } // EEXIST protects evidence.
const browser = await chromium.launch({headless:true, ...(executablePath && {executablePath})});
try {
  if (!perfOnly) {
  await save('scenarios.json', {
    revision, buildId, mode:'Next standalone production', next:require('next/package.json').version, node:process.version,
    browser:browser.version(), playwright:require(pw+'/package.json').version, axe:skipAxe ? null : require('axe-core/package.json').version,
    measuredAt:new Date().toISOString(), origin, selection, requestedCoverage:subsetRun ? 'subset' : 'full', viewports, themes, uiLanguages:languages,
    states:Object.fromEntries(states.map(s=>[s,routeFor(s)])), fixedTime, timezone:'Africa/Casablanca', locale:'fr-FR', dpr:1, reducedMotion:true,
    scope:'Anonymous local /cockpit fixture and static assets only. No redirects, login, real APIs or root route. Document responses are recorded in each matrix row. Error/loading are explicit rendering states. Each image is the viewport at scrollTop=0.',
    metrics:skipPerf ? 'Skipped by request' : 'Five cold contexts per selected viewport, FR/light/ready only, warm server, 500 ms after ready + fonts. Playwright fetches allowed responses without redirects and fulfills them locally; these lab timings and Resource Timing bytes are not direct-network or historical before timings.',
  });
    for (const lang of languages) {
      const matrix = [];
      for (const viewport of viewports) for (const theme of themes) for (const state of states) {
        const id=`${viewport.width}-${theme}-${state}${lang === 'ar' ? '-ar' : ''}`;
        const row = {id, viewport, theme, state, lang, errors:[]};
        const attempted = async (check, fn) => {
          try { return await fn(); }
          catch (err) {
            const message = String(err.message);
            row.errors.push({check, message});
            console.error(`${id} ${check}: ${message}`);
            process.exitCode = 1;
            return {status:'failed', message};
          }
        };
        await attempted('capture', async () => {
          const {context,page,audit} = await open(browser,viewport,state);
          row.audit = audit;
          try {
            await setView(page,theme,lang);
            if (after) await checkAfterState(page,state,lang);
            // Read the original viewport before axe, focus, scrolling or locator screenshots.
            row.fold = after && ['ready','empty','partial','extreme'].includes(state)
              ? await attempted('firstFold', () => checkFirstFold(page,state,lang)) : {status:'not applicable'};
            row.layout = await page.evaluate(() => {
              const m=document.querySelector('main'), doc=document.documentElement;
              return {documentOverflowX:Math.max(0,doc.scrollWidth-doc.clientWidth),mainOverflowX:Math.max(0,m.scrollWidth-m.clientWidth),mainHeight:m.clientHeight,mainScrollHeight:m.scrollHeight,scrollTop:m.scrollTop,background:getComputedStyle(document.body).backgroundColor};
            });
            const png=await page.screenshot({path:path.join(out,id+'.png'),animations:'disabled',caret:'hide'});
            row.file=id+'.png'; row.sha256=createHash('sha256').update(png).digest('hex');
            row.axe = skipAxe ? {status:'skipped'} : await attempted('axe',()=>axeCheck(page));
            assert.equal(row.layout.scrollTop,0);
            if (after) {
              assert.equal(row.layout.documentOverflowX,0,`${id}: document overflow`);
              assert.equal(row.layout.mainOverflowX,0,`${id}: main overflow`);
            }
          } finally { await context.close(); }
          checkAudit(audit);
        });
        const hasInteraction = after ? ['ready','error','loading'].includes(state) : theme==='light' && ['ready','error'].includes(state);
        if (skipInteractions || !hasInteraction) row.interactions={status:skipInteractions ? 'skipped' : 'not applicable'};
        else row.interactions=await attempted('interactions',async () => {
          // A fresh context keeps axe and theme/language setup in other rows from
          // silently changing initial focus, scroll, local storage or fixture state.
          const {context,page,audit} = await open(browser,viewport,state);
          row.interactionAudit = audit;
          try {
            await setView(page,theme,lang);
            const results = after ? await checkAfterInteractions(page,state,lang,theme) : await testInteractions(page,state);
            checkAudit(audit);
            return results;
          } finally { await context.close(); }
        });
        matrix.push(row);
        console.log(`${id}: ${row.errors.length} failed check(s); axe ${row.axe?.violations?.length ?? row.axe?.status ?? 'not run'}`);
      }
      await save(matrixFile(lang),matrix);
    }
  }
  if (skipPerf) console.log('Performance skipped by request; no samples collected.');
  else {
  const performanceRows=[];
  for (let run=1;run<=5;run++) for (const viewport of viewports) performanceRows.push({width:viewport.width,run,...await measure(browser,viewport)});
  const medians = viewports.map(({width}) => {
    const rows=performanceRows.filter(r=>r.width===width);
    const median=a=>{const items=a.filter(n=>n!=null).sort((a,b)=>a-b);return items.length?items[Math.floor(items.length/2)]:null;};
    return {width, n:rows.length, ...Object.fromEntries(['ttfbMs','dclMs','loadMs','fcpMs','lcpMs','headingMs','fixtureReadyMs','cls'].map(k=>[k,median(rows.map(r=>r[k]))])), bytes:Object.fromEntries(['js','css'].map(ext=>[ext,Object.fromEntries(['encoded','decoded','transfer'].map(k=>[k,median(rows.map(r=>r.bytes[ext][k]))]))]))};
  });
  await save('performance.json',{medians,samples:performanceRows}); console.log(JSON.stringify(medians));
  }
} finally { await browser.close(); }
