// Acceptance checks for the anonymous, fixed-clock fixture only. Keep expected
// values independent of the component, its sort helper and the data it renders.
import assert from 'node:assert/strict';

export const demoLabel = { fr: 'Données fictives', ar: 'بيانات تجريبية' };
const cases = {
  ready: { plate: '34567-C-8', vehicle: 'Renault Clio 5', fr: [/Youssef Amrani/i, /21\s*(?:nov|\/\s*11)/i, /sans (?:réponse|retour)|injoignable|pas (?:de |répondu)/iu], ar: [/يوسف العمراني/u, /21\s*(?:نونبر|نوفمبر|تشرين الثاني)|(?:نونبر|نوفمبر)\s*21/u, /(?:بلا|دون|بدون) (?:جواب|رد|إجابة)|لم (?:يرد|يجب|يستجب)/u] },
  extreme: { plate: '24680-L-8', vehicle: 'Mercedes-Benz Classe C', fr: [/Abdellah Benjelloun El Idrissi El Ouazzani/i, /contentieux|judiciaire|justice/iu], ar: [/عبد\s?الله بنجلون الإدريسي الوزاني/u, /القضاء|القضائي|المنازعات/u] },
};
const notReturned = {fr:/pas (?:encore )?(?:rendu|restitué)|non (?:rendu|restitué)|ret(?:ard|our).*retard|retard de (?:retour|restitution)/iu, ar:/لم (?:يرجع|يعد|يسلم)|لم ت(?:رجع|عد|سلم)|لم يتم (?:إرجاع|تسليم)|تأخر|متأخر/u};
const today = { fr: /aujourd['’ʼ ]?hui|du jour|ce jour|de la journée|\bauj\./iu, ar: /اليوم/u };
const now = { fr: /maintenant|actuel|à (?:cet|l[’'])\s*instant|en ce moment|immédiat/iu, ar: /الآن|الان|حاليا|فور[اي]|هذه اللحظة/u };
const metrics = [
  { id: 'today-departures', fr: /départs?|sorties?/iu, ar: /مغادر|انطلاق|تسليم/u, when: today, ready: 4, empty: 0 },
  { id: 'today-returns', fr: /retours?|restitutions?/iu, ar: /عود|إرجاع|مرتجع|استرجاع/u, when: today, ready: 2, empty: 0 },
  { id: 'available-now', fr: /disponib|libres?/iu, ar: /متاح|متوفر|جاهز/u, when: now, ready: 3, empty: 3 },
];
const emptyLabel = { fr: /aucun|rien à traiter|pas de (?:dossier|priorité)|tout est (?:à jour|traité)/iu, ar: /لا (?:يوجد|توجد|ملف|حالات|أولوية|شيء)|تمت معالجة|ليس هناك/u };
const unknownReturn = { fr: 'Indisponible', ar: 'غير متاح' };
const retry = { fr: /r[ée]essa[yi]|retenter|recommencer/iu, ar: /المحاولة|حاول (?:مجددا|مرة)/u };
const main = page => page.locator('main#contenu-principal');
const clean = text => text.normalize('NFC').replace(/[؜‎‏‪-‮⁦-⁩]/gu, '').replace(/[٠-٩۰-۹]/gu, c => String(c.charCodeAt(0) & 15)).replace(/[ً-ْٰـ]/gu, '').replace(/\s+/gu, ' ').trim();
// A physical plate can be rendered as text OR as three adjacent badge cells.
const platePattern = plate => new RegExp('(?<!\\d)' + plate.split('-').join('[\\s|·‐‑–—-]*') + '(?!\\d)', 'iu');
const disclosure = (page, lang) => page.getByText(demoLabel[lang], {exact:true}).filter({visible:true}).first();
export const themeControl = (page, lang) => page.getByRole('button', {name:lang === 'ar' ? /المظهر|السمة|الوضع الداكن|الوضع الفاتح/u : /thème|mode (?:clair|sombre)/iu});

async function localeReady(page, lang) {
  await page.waitForFunction(l => document.documentElement.lang.split('-')[0] === l && document.documentElement.dir === (l === 'ar' ? 'rtl' : 'ltr') && getComputedStyle(document.querySelector('main')).direction === document.documentElement.dir, lang);
  await disclosure(page,lang).waitFor();
}
export async function setLocale(page, lang) {
  // The shell may reset OR remember its language on document reload. Read it,
  // don't blindly toggle (especially on the second Arabic hydration round trip).
  await page.waitForFunction(() => /^(ar|fr)(-|$)/i.test(document.documentElement.lang) && document.querySelector('main'));
  if (await page.locator('html').getAttribute('lang').then(l => l.split('-')[0] !== lang)) {
    await page.getByRole('button',{name:lang === 'ar' ? /العربية|arabe/iu : /français|الفرنسية/iu}).click();
  }
  await localeReady(page,lang);
}

// Read ranges at the CURRENT scroll position. Playwright visibility by itself
// accepts off-screen targets, text-overflow:ellipsis, and sticky overlays.
// Keep one record per text node; a clipped node never contributes a fragment
// to the readable copy. A tooltip, aria-label or title is not visual evidence.
function measureText(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const pieces = [];
  for (let node; (node = walker.nextNode());) {
    const el = node.parentElement;
    const text = node.data.trim();
    if (!text || el.closest('svg,script,style,[hidden],.sr-only')) continue;
    const style = getComputedStyle(el);
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || style.color === 'rgba(0, 0, 0, 0)') continue;
    const range = document.createRange();
    const from = node.data.indexOf(text);
    range.setStart(node, from); range.setEnd(node, from + text.length);
    const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0);
    if (!rects.length) continue;
    let left = 0, top = 0, right = document.documentElement.clientWidth, bottom = innerHeight;
    for (let a = el; a; a = a.parentElement) {
      const css = getComputedStyle(a);
      if (css.display === 'inline' || css.display === 'contents') continue;
      const b = a.getBoundingClientRect();
      if (css.overflowX !== 'visible') { left = Math.max(left, b.left + a.clientLeft); right = Math.min(right, b.left + a.clientLeft + a.clientWidth); }
      if (css.overflowY !== 'visible') { top = Math.max(top, b.top + a.clientTop); bottom = Math.min(bottom, b.top + a.clientTop + a.clientHeight); }
    }
    let issue = null;
    // Less than a CSS pixel of tolerance for rounded clientWidth/clientHeight.
    for (const r of rects) {
      if (r.left < left - 0.75 || r.right > right + 0.75 || r.top < top - 0.75 || r.bottom > bottom + 0.75) { issue = 'outside viewport or clipping ancestor'; break; }
      const inset = Math.min(1, r.width / 4);
      // Sample along each line, not just the center of the containing card.
      for (let x = r.left + inset; ; x = Math.min(x + 8, r.right - inset)) {
        const hit = document.elementFromPoint(x, r.top + r.height / 2);
        if (!hit || !(el.contains(hit) || (style.pointerEvents === 'none' && hit.contains(el)))) { issue = 'covered'; break; }
        if (x >= r.right - inset) break;
      }
      if (issue) break;
    }
    pieces.push({ text, issue, lines: rects.map(r => [r.left, r.top, r.right, r.bottom].map(Math.round)) });
  }
  return pieces;
}

async function readable(locator) {
  assert.equal(await locator.count(), 1, `Expected one ${locator}`);
  const pieces = await locator.evaluate(measureText);
  return { text: clean(pieces.map(p => p.issue ? '�' : p.text).join(' ')), pieces };
}

function expectText(record, expected, description) {
  const ok = expected instanceof RegExp ? expected.test(record.text) : record.text.includes(clean(expected));
  assert(ok, `${description} not fully readable: ${JSON.stringify(record.pieces)}`);
}

function expectCount(text, expected, metric, lang) {
  assert.match(text, metric[lang], `${metric.id}: missing readable ${lang} label`);
  assert.match(text, metric.when[lang], `${metric.id}: missing time qualifier in ${text}`);
  // Labels, temporal scope and the exact value must live in the same tile.
  const numbers = text.match(/[+−-]?\d+(?:[.,٫]\d+)?/g) ?? [];
  if (expected === null) {
    assert(text.includes(unknownReturn[lang]), `${metric.id}: missing ${unknownReturn[lang]}`);
    assert.deepEqual(numbers, [], 'partial: unknown is not a count');
  } else assert.deepEqual(numbers, [String(expected)], `${metric.id}: expected ${expected}, got ${text}`);
}

function expectPriority(record, state, lang) {
  assert.deepEqual(record.pieces.filter(p=>p.issue), [], 'some priority text is clipped, covered or below the fold');
  assert.doesNotMatch(record.text, /…|\.\.\./, 'priority copy is abbreviated');
  if (state === 'empty') {
    expectText(record, emptyLabel[lang], 'no-priority state');
    for (const fixture of Object.values(cases)) assert.doesNotMatch(record.text, platePattern(fixture.plate));
  } else {
    const expected = cases[state === 'partial' ? 'ready' : state];
    expectText(record, expected.vehicle, 'full priority vehicle');
    expectText(record, platePattern(expected.plate), 'full priority reference');
    for (const term of [notReturned[lang], ...expected[lang]]) expectText(record, term, 'full priority reason');
  }
}

export async function checkScrollOrigin(page) {
  const coords = await main(page).evaluate(m => [window.scrollX, window.scrollY, m.scrollLeft, m.scrollTop].map(v => v || 0));
  assert.deepEqual(coords, [0,0,0,0], 'expected untouched [windowX,windowY,mainX,mainY]');
  return coords;
}
export async function checkFirstFold(page, state, lang) {
  const initial = await checkScrollOrigin(page);
  const priority = await readable(main(page).getByTestId('priority-case'));
  expectPriority(priority, state, lang);
  const counts = {};
  for (const metric of metrics) {
    const record = await readable(main(page).getByTestId(metric.id));
    expectCount(record.text, state === 'partial' && metric.id === 'today-returns' ? null : state === 'empty' ? metric.empty : metric.ready, metric, lang);
    counts[metric.id] = record;
  }
  const badge = await readable(disclosure(page,lang));
  expectText(badge, demoLabel[lang], 'demo disclosure');
  return { initialScroll: initial, priority, counts, disclosure:badge };
}

export async function checkAfterState(page, state, lang) {
  const region = main(page);
  await region.getByRole('heading', { level: 1 }).waitFor();
  await localeReady(page, lang);
  const priorities = region.getByTestId('priority-case');
  if (state === 'loading' || state === 'error') {
    if (state === 'error') await region.getByRole('button', { name: retry[lang] }).waitFor();
    else {
      // The server Suspense fallback also renders skeletons. This marker
      // belongs to CockpitDemoView after useSearchParams resolves, never the fallback.
      await page.locator('[data-demo-state="loading"]').waitFor({ state: 'attached' });
      await region.locator('[aria-busy="true"], [data-slot="skeleton"]').first().waitFor();
    }
    // Don't let an error or pending request masquerade as a confirmed zero.
    for (const { id } of metrics) {
      const texts = await region.getByTestId(id).allInnerTexts();
      assert(!texts.some(t => /\d/.test(clean(t))), `${state}: fabricated count under ${id}`);
    }
    assert(!(await priorities.allInnerTexts()).some(t => /34567-C-8|24680-L-8/.test(t)), `${state}: unexpected ready case`);
  } else {
    await priorities.waitFor();
    for (const { id } of metrics) await region.getByTestId(id).waitFor();
    if (state === 'partial') {
      // Only todayCounts.returns failed. A generic banner, a dash, zero, or a
      // count inferred from movement rows are all incorrect substitutes.
      const returns = region.getByTestId('today-returns');
      await returns.getByText(unknownReturn[lang], {exact:true}).waitFor();
      assert(!/\p{Nd}/u.test(clean(await returns.innerText())), 'partial: numeric value under unknown returns');
      for (const metric of metrics.filter(m => m.id !== 'today-returns')) expectCount(clean(await region.getByTestId(metric.id).innerText()), metric.ready, metric, lang);
      assert(clean(await priorities.innerText()).includes(cases.ready[lang]), 'partial: lost priority reason');
    } else {
      assert(['empty', 'ready', 'extreme'].includes(state));
      const text = clean(await priorities.innerText());
      if (state === 'empty') assert.match(text, emptyLabel[lang]);
      else assert(text.includes(cases[state].reference), `wrong highest priority in ${state}`);
    }
  }
  const motion = await page.evaluate(() => ({
    reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
    running: document.getAnimations().filter(a => {
      const duration = a.effect?.getComputedTiming().activeDuration;
      return a.playState === 'running' && Number(duration) > 1;
    }).map(a => a.animationName ?? a.transitionProperty ?? 'animation'),
  }));
  assert(motion.reduce, 'reduced-motion media preference not applied');
  assert.deepEqual(motion.running, [], 'nontrivial animation running under reduced motion');
}

// A server Suspense fallback can render the same skeleton. Verify the hydrated
// fixture through translated content INSIDE main, not just the shell control.
export async function checkLoadingHydration(page, requestedLang) {
  const heading = { fr:'Tableau de bord', ar:'لوحة التحكم' };
  const toggle = { fr:'Français', ar:'العربية' };
  const other = requestedLang === 'fr' ? 'ar' : 'fr';
  const observed = [];
  for (const lang of [requestedLang, other, requestedLang]) {
    if (observed.length) await page.getByRole('button', { name:toggle[lang], exact:true }).click();
    const h1 = main(page).getByRole('heading', { name:heading[lang], level:1, exact:true });
    await h1.waitFor();
    await main(page).locator('[data-slot="skeleton"]').filter({visible:true}).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get('state'), 'loading');
    await checkAfterState(page, 'loading', lang);
    observed.push(await h1.innerText());
  }
  return observed;
}

const tabNames = { departures: {fr:/départs?/iu, ar:/مغادر|انطلاق/u}, returns: {fr:/retours?/iu, ar:/عود|إرجاع|مرتجع/u} };
async function movementRows(page, type, lang, activate) {
  const tab = main(page).getByRole('tab', {name:tabNames[type][lang]});
  if (activate) await tab.press('Enter');
  assert.equal(await tab.getAttribute('aria-selected'), 'true', `${type}: tab not active`);
  // Never search main for plates: the same vehicles also occur in planning.
  const scope = tab.locator('xpath=ancestor::section[1]');
  const rows = scope.locator('li:visible, tr:visible, [role="row"]:visible');
  const expected = type === 'returns' ? [['Dacia Logan','12345-A-6'], ['Renault Kangoo','08642-N-1']] : [['Dacia Sandero','23456-B-7']];
  for (const [vehicle, plate] of expected) await rows.filter({hasText:vehicle}).filter({hasText:plate}).first().waitFor();
}

// Values are sums of the independent dated reservation lots at the runner's
// fixed Casablanca instant (Dec 1, 11:00). They are NOT cash collected.
const periods = {
  month: { amount: 6840, delta: -91, fr: 'vs le mois dernier à date', ar: 'مقابل نفس الفترة من الشهر الماضي' },
  previous: { amount: 352160, delta: 50, fr: 'vs le mois complet précédent', ar: 'مقابل الشهر الكامل الذي سبقه' },
  week: { amount: 32040, delta: -61, fr: 'vs les 7 jours précédents', ar: 'مقابل الأيام السبعة السابقة' },
};
async function periodChecks(page, lang) {
  const select = main(page).getByTestId('dashboard-period');
  assert.deepEqual((await select.locator('option').evaluateAll(opts => opts.map(o => o.value))).sort(), ['month', 'previous', 'week']);
  assert.equal(await select.inputValue(), 'month');
  const seen = {};
  for (const key of ['month', 'previous', 'week', 'month']) {
    if (await select.inputValue() !== key) await select.selectOption(key);
    const expected = periods[key];
    const amountText = String(expected.amount).replace(/\B(?=(\d{3})+(?!\d))/g, '[\\s\\u066c,.]*');
    const amount = new RegExp(`(?<!\\d)${amountText}(?!\\d)`);
    const comparison = main(page).getByText(expected[lang], { exact: true }).filter({ visible: true }).first();
    await comparison.waitFor();
    // Walk up from the comparison only until reaching its KPI, not the entire
    // page: the amount and delta must belong to that same comparison.
    const kpi = await comparison.evaluate(node => {
      for (let el = node.parentElement; el && el.tagName !== 'MAIN'; el = el.parentElement) {
        const text = el.innerText;
        if (/(?:Montant des réservations|مبلغ الحجوزات)/iu.test(text)) return text;
      }
      return '';
    });
    const text = clean(kpi);
    assert.match(text, amount, `${key} TTC amount not shown`);
    assert.match(text, new RegExp(`${expected.delta < 0 ? '[-−]' : '\\+'}\\s*${Math.abs(expected.delta)}\\s*[%٪]`), `${key} comparison delta`);
    const url = new URL(page.url());
    assert.equal(url.pathname, '/cockpit');
    assert.equal(await select.inputValue(), key, 'Selected period diverged from the displayed comparison');
    if (url.searchParams.has('period')) assert.equal(url.searchParams.get('period'), key, 'URL and selection disagree');
    for (const metric of metrics) expectCount(clean(await main(page).getByTestId(metric.id).innerText()), metric.ready, metric, lang);
    seen[key] = { amount: expected.amount, delta: expected.delta, comparison: expected[lang], url: url.pathname + url.search };
  }
  return seen;
}

export async function checkAfterInteractions(page, state, lang, theme) {
  // These are after the untouched viewport evidence, in fresh contexts. Fail
  // the run on a broken interaction rather than logging an unconditional pass.
  if (state === 'error') {
    const before = page.url();
    await Promise.all([page.waitForEvent('domcontentloaded'), main(page).getByRole('button', { name: retry[lang] }).click()]);
    assert.equal(page.url(), before);
    // Reloading may legitimately restore the fixture's default language.
    await main(page).getByRole('button', { name: /réessayer|إعادة المحاولة/iu }).waitFor();
    return { retryReloadsErrorFixture: 'pass' };
  }
  if (state !== 'ready') return {};
  const result = {};
  // Start from the page's initial keyboard position, not the theme switch or
  // an element axe may have focused. Only the untouched light/FR case qualifies.
  if (lang === 'fr' && theme === 'light') {
    await page.keyboard.press('Tab');
    assert(await page.locator('a[href="#contenu-principal"]').evaluate(el => el === document.activeElement), 'skip link is not first');
    await page.keyboard.press('Enter');
    assert(await main(page).evaluate(el => el === document.activeElement), 'skip link did not focus main');
    result.skipLink = 'pass';
  }
  const trigger = page.getByRole('button', { name: lang === 'fr' ? 'Basculer le thème' : 'تغيير المظهر', exact: true });
  await trigger.focus();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('textbox');
  await input.waitFor();
  await input.fill('34567');
  await dialog.getByRole('option', { name: /Renault Clio 5/ }).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert(await trigger.evaluate(el => el === document.activeElement), 'palette did not restore focus');
  result.commandPalette = 'pass';
  result.periods = await periodChecks(page, lang);
  return result;
}
