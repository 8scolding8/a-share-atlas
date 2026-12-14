/* Run with Node after configuring NODE_PATH for playwright-core and, if needed,
 * CHROME_PATH for a local Chrome executable. No install, server or retry is started.
 * ATLAS_URL may point to another serving of this same public snapshot.
 */
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const BASE = new URL(process.env.ATLAS_URL || 'http://127.0.0.1:7164/a-share-atlas/');
BASE.hash = '';
const CUTOFF = '2026-12-11';
const LOWFREQ = '2026-12-03';
const names = ['', '上行 · 低温', '上行 · 常温', '上行 · 高温', '走平 · 低温', '走平 · 常温', '走平 · 高温', '下行 · 低温', '下行 · 常温', '下行 · 高温'];
const report = { url: BASE.href, cutoff: CUTOFF, lowfreq: LOWFREQ, retries: 0, cases: [] };
let browser, market, library, events;
function url(hash = '') { const u = new URL(BASE); u.hash = hash; return u.href; }
async function textHas(locator, pattern) {
  await locator.filter({ hasText: pattern }).waitFor({ state: 'visible' });
  assert.match(await locator.innerText(), pattern);
}
async function ready(page, view) { await page.locator('#main[data-ready="' + view + '"]').waitFor(); }
async function visit(page, hash, view = hash.split('?')[0]) {
  await page.goto(url(hash), { waitUntil: 'domcontentloaded' });
  await ready(page, view);
}
async function readData(page, name) {
  return page.evaluate(async name => {
    const entry = document.querySelector('script[type="module"][src$="atlas.js"]').src;
    const path = new URL("data/" + name + ".json", entry).href;
    const response = await fetch(path);
    if (!response.ok) throw Error(path + ': HTTP ' + response.status);
    return response.json();
  }, name);
}
async function dayIs(page, date) {
  await page.waitForFunction(d => document.querySelector('input[aria-label="选择交易日"]')?.value === d, date);
  const i = market.date.indexOf(date);
  assert.ok(i >= 0, 'Expected a published market day: ' + date);
  const cross = market.ov[i];
  assert.equal(await page.locator('.lead-container h1').innerText(), cross === 1 ? '恐慌出清' : cross === 2 ? '过热冲顶' : names[market.c[i]]);
  assert.equal(await page.locator('.lead-container .flag').innerText(), cross ? '跨格确认' : [3, 9].includes(market.c[i]) ? '未确认' : '常规格');
  await textHas(page.locator('.lead-text'), new RegExp('第\\s*' + market.c[i] + '\\s*格'));
  const scores = await page.locator('.lead-score .figure b').allTextContents();
  assert.equal(Number(scores[0].replace('−', '-')), market.trend[i]);
  assert.equal(Number(scores[1]), market.temp[i]);
  const label = await page.getByRole('slider', { name: /交易日读数/ }).getAttribute('aria-valuetext');
  assert.ok(label.startsWith(date + '，'), `${label} must start with ${date}`);
}
async function test(name, fn, mobile = false) {
  const entry = { name, status: 'RUNNING', browserErrors: [], httpErrors: [] };
  report.cases.push(entry);
  const context = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on('requestfailed', request => {
    if (new URL(request.url()).origin === BASE.origin && request.failure()?.errorText !== 'net::ERR_ABORTED')
      entry.httpErrors.push({url:request.url(),status:request.failure()?.errorText});
  });
  page.on('pageerror', error => entry.browserErrors.push(error.message));
  page.on('response', response => { if (new URL(response.url()).origin === BASE.origin && response.status() >= 400) entry.httpErrors.push({ url: response.url(), status: response.status() }); });
  const start = Date.now();
  try {
    await fn(page);
    assert.deepEqual(entry.browserErrors, [], 'Uncaught browser errors');
    assert.deepEqual(entry.httpErrors, [], 'Failed same-origin resources');
    entry.status = 'PASS';
  } catch (error) {
    entry.status = 'FAIL';
    entry.error = error.stack || String(error);
    entry.observedUrl = page.url();
    entry.observedText = (await page.locator('#main').innerText().catch(() => '')).slice(0, 4500);
    console.error('FAIL: ' + name + '\n' + entry.error);
  } finally {
    entry.durationMs = Date.now() - start;
    await context.close();
  }
}
(async () => {
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  await require('./binding.cjs')(browser, BASE, report);
  await test('九个语义视图、快照日期与浏览器历史', async page => {
    const views = { today: '市场总览', timeline: '历史复盘', oversold: '超跌分级', lib: '指标库', lowfreq: '低频研究', grid: '状态矩阵', eval: '验证与限制', method: '方法与数据', subitems: '指标拆解' };
    await visit(page, 'today');
    market = await readData(page, 'market');
    library = await readData(page, 'library');
    events = await readData(page, 'events');
    assert.equal(market.date.at(-1), CUTOFF);
    assert.equal(market.date.length, 4807);
    assert.equal(library.asof, CUTOFF);
    assert.equal(events.asof, LOWFREQ);
    for (const [view, title] of Object.entries(views)) {
      await visit(page, view);
      assert.equal(await page.title(), 'A股市场图谱 · ' + title);
      assert.equal(await page.locator('#main [role=alert]').count(), 0, view + ' must not show a load failure');
      assert.ok((await page.locator('#main').innerText()).length > 100, view + ' must contain research content');
    }
    await page.locator('#nav a[data-view=timeline]').click();
    await ready(page, 'timeline');
    await page.locator('a[href="#grid"]').first().click();
    await ready(page, 'grid');
    await page.goBack(); await ready(page, 'timeline');
    await page.goForward(); await ready(page, 'grid');
  });
  await test('截止日状态、日期边界与交易日步进', async page => {
    await visit(page, 'today');
    await dayIs(page, CUTOFF);
    await textHas(page.locator('.lead-text'), /35/);
    await textHas(page.locator('.study-bottom'), /走平候选\s*·\s*2\s*\/\s*5\s*日/);
    await textHas(page.locator('.lead-container'), /23\s*\/\s*138/);
    assert.equal(await page.getByRole('button', { name: '下一交易日', exact: true }).isDisabled(), true);
    await page.getByRole('button', { name: '上一交易日', exact: true }).click();
    await dayIs(page, '2026-12-10');
    await page.getByRole('button', { name: '下一交易日', exact: true }).click();
    await dayIs(page, CUTOFF);
    await page.getByLabel('选择交易日', { exact: true }).fill('2026-12-06');
    await dayIs(page, '2026-12-07');
    await textHas(page.getByRole('status').last(), /休市日已对齐到 2026-12-07/);
    await page.getByRole('button', { name: '回到截止日', exact: true }).click();
    await dayIs(page, CUTOFF);
    const input = page.getByLabel('选择交易日', { exact: true });
    assert.equal(await input.getAttribute('max'), CUTOFF);
    await input.fill('2026-12-14');
    await dayIs(page, CUTOFF);
    await textHas(page.getByRole('status').last(), /请选择快照范围内的日期/);
  });
  await test('图上点选日期、键盘回放及图层开关保持状态', async page => {
    await visit(page, 'today');
    const chart = page.getByRole('slider', { name: /交易日读数/ });
    const box = await chart.boundingBox();
    assert.ok(box && box.width > 200);
    await chart.click({ position: { x: Math.round(box.width / 2), y: 70 } });
    const i = Number(await chart.getAttribute('aria-valuenow')) - 1;
    assert.ok(i >= 0 && i < market.date.length - 1, 'Click should select a historical day');
    await dayIs(page, market.date[i]);
    await page.mouse.move(0, 0);
    await dayIs(page, market.date[i]);
    await chart.focus(); await chart.press('ArrowLeft');
    await dayIs(page, market.date[i - 1]);
    const original = await page.locator('.lead-container').innerText();
    await page.getByRole('button', { name: '图层', exact: true }).click();
    const ew = page.locator('[data-layer=ew][data-mode=sub]');
    await ew.check();
    await page.locator('[data-series=ew]').waitFor();
    assert.equal(await ew.isChecked(), true);
    assert.equal(await page.locator('.lead-container').innerText(), original);
    await ew.uncheck();
    assert.equal(await page.locator('[data-series=ew]').count(), 0);
    await page.locator('[data-heat]').check();
    await page.locator('[data-series=heat]').waitFor();
    await page.locator('[data-series=panic]').waitFor();
    assert.equal(await page.locator('.lead-container').innerText(), original);
    await page.getByRole('button', { name: '恢复默认', exact: true }).click();
    assert.equal(await page.locator('[data-heat]').isChecked(), false);
    assert.equal(await page.locator('.lead-container').innerText(), original);
  });
  await test('历史跨格、事件定位与旧辅助只作观察', async page => {
    await visit(page, 'timeline');
    assert.equal(market.ov.filter(Boolean).length, 75);
    assert.equal(market.cf.filter((v, i) => v === 1 && !market.ov[i]).length, 71);
    assert.equal(await page.locator('[aria-label="历史确认记录"] tbody tr').count(), 146);
    const starts = market.ov.flatMap((v, i) => v && market.ov[i - 1] !== v ? [i] : []);
    await page.locator('[data-action=prev-event]').click();
    await dayIs(page, market.date[starts.at(-1)]);
    await page.locator('[data-action=prev-event]').click();
    await dayIs(page, market.date[starts.at(-2)]);
    await page.locator('[data-action=next-event]').click();
    await dayIs(page, market.date[starts.at(-1)]);
    await page.locator('[data-jump]').selectOption('2024-02-05');
    await dayIs(page, '2024-02-05');
    const legacy = market.cf.findLastIndex((v, i) => v === 1 && !market.ov[i]);
    await page.getByLabel('选择交易日', { exact: true }).fill(market.date[legacy]);
    await dayIs(page, market.date[legacy]);
    await textHas(page.locator('.lead-text'), /普通确认条件满足，仅观察/);
    assert.notEqual(await page.locator('.lead-container .flag').innerText(), '跨格确认');
  });
  await test('28项超跌与试算隔离、连续确认保持现行', async page => {
    await visit(page, 'today');
    const baseline = await page.locator('.lead-container').innerText();
    const confirmation = await page.locator('.study-bottom .confirm').innerText();
    await page.locator('.lead-links a[href="#oversold"]').click(); await ready(page, 'oversold');
    await page.locator('details.roster > summary').click();
    assert.equal(await page.locator('.os-categories a[href^="#lib?id="]').count(), 28);
    await textHas(page.locator('.os-today'), /一级预警/);
    await textHas(page.locator('.os-today'), /至少 5 项进入 1% 尾部/);
    const official = await page.locator('.os-today').innerText();
    for (const [setting, value] of [['tail', '0.1'], ['ext', '0.02'], ['x', '2']]) {
      await page.locator('[data-setting=' + setting + ']').selectOption(value);
      await textHas(page.locator('.trial-status'), /试算中.*不改变现行判定/);
      assert.equal(await page.locator('.os-today').innerText(), official);
    }
    await page.locator('[data-restore]').click();
    await textHas(page.locator('.trial-status'), /现行门槛/);
    assert.equal(await page.locator('[data-setting=x]').inputValue(), '5');
    await page.locator('[data-setting=x]').selectOption('2');
    await page.locator('#nav a[data-view=today]').click(); await ready(page, 'today');
    assert.equal(await page.locator('.lead-container').innerText(), baseline);
    assert.equal(await page.locator('.study-bottom .confirm').innerText(), confirmation);
    await page.locator('#nav a[data-view=oversold]').click(); await ready(page, 'oversold');
    assert.equal(await page.locator('[data-setting=x]').inputValue(), '5');
    await textHas(page.locator('.trial-status'), /现行门槛/);
  });
  await test('指标搜索、极端独立计数、公式和有效样本路径', async page => {
    await visit(page, 'today');
    await page.keyboard.press('/');
    const finder = page.getByRole('dialog', { name: '搜索指标', exact: true });
    await finder.waitFor();
    const input = page.getByRole('searchbox', { name: '输入指标名称或编号' });
    await input.fill('MS-10-01');
    const hit = finder.locator('a[href="#lib?id=MS-10-01"]');
    await hit.waitFor(); await hit.click(); await ready(page, 'lib');
    await textHas(page.getByRole('complementary', { name: '指标详情' }), /公式与来源/);
    await textHas(page.getByRole('complementary', { name: '指标详情' }), /有效日.*独立事件/);
    await textHas(page.getByRole('complementary', { name: '指标详情' }), /未满持有期.*不计入有效样本/);
    await page.locator('[data-field=q]').fill('破净率');
    const codes = await page.locator('.lib-list [data-open]').evaluateAll(nodes => nodes.map(n => n.dataset.open));
    assert.ok(codes.length > 0);
    assert.ok(codes.every(code => library.meta[code].name.includes('破净率')));
    await page.locator('[data-field=q]').fill('ATLAS_NONEXISTENT_98765');
    await textHas(page.getByRole('region', { name: '指标列表', exact: true }), /没有匹配的指标/);
    await page.locator('[data-action=clear]').click();
    await page.locator('[data-field=only]').selectOption('hot');
    await textHas(page.locator('.lib-summary'), /独立 138 项/);
    await textHas(page.locator('.lib-summary'), /极端档 23 个独立指标/);
    const hotCodes = await page.locator('.lib-list [data-open]').evaluateAll(nodes => nodes.map(n => n.dataset.open));
    const expected = Object.entries(library.rows).filter(([, r]) => r.f?.WA_20?.[5] === 2).map(([code]) => code);
    assert.deepEqual([...hotCodes].sort(), expected.sort());
    assert.equal(new Set(hotCodes.map(code => library.rows[code].src || code)).size, 23);
    assert.equal(library.counts.WA_20.hot_lo, 13);
    assert.equal(library.counts.WA_20.hot_hi, 9);
    assert.equal(library.counts.WA_20.hot - 13 - 9, 1);
    await page.locator('[data-field=horizon]').selectOption('60');
    await textHas(page.locator('.lib-summary'), new RegExp('极端档 ' + library.counts.WA_60.hot + ' 个独立指标'));
  });
  await test('低频45项、筛选与未满期样本字段', async page => {
    await visit(page, 'lowfreq');
    await textHas(page.locator('#main'), /2026-12-03/);
    await textHas(page.locator('[data-count]'), /45\s*\/\s*45/);
    assert.equal(await page.locator('[data-list] [data-id]').count(), 45);
    await page.locator('[data-type]').selectOption('组合');
    assert.equal(await page.locator('[data-list] [data-id]').count(), 13);
    await page.locator('[data-reset]').click();
    await page.locator('[data-type]').selectOption('单');
    assert.equal(await page.locator('[data-list] [data-id]').count(), 32);
    await page.locator('[data-direction]').selectOption('顶');
    assert.equal(await page.locator('[data-list] [data-id]').count(), 6);
    await page.locator('[data-reset]').click();
    await page.locator('[data-search]').fill('ATLAS_NONEXISTENT_98765');
    await textHas(page.locator('[data-list]'), /没有匹配的信号/);
    await page.locator('[data-reset]').click();
    await page.locator('[data-search]').fill('B05');
    await page.locator('[data-id=B05]').click();
    const detail = page.locator('[data-detail]');
    await textHas(detail, /中证全指偏离20日线/);
    await textHas(detail, /校正 p 值与样本数/);
    await textHas(detail, /n60\s*18/);
    await textHas(detail, /n120\s*17/);
    await detail.locator('summary').filter({ hasText: '样本外跟踪' }).click();
    const tracking = detail.locator('details').filter({ has: page.locator('summary').filter({ hasText: '样本外跟踪' }) });
    await textHas(tracking, /2026-07-17/);
    const pending = tracking.locator('dt').filter({hasText: /^120日结果$/}).first();
    await pending.waitFor();
    assert.equal((await pending.locator('xpath=following-sibling::dd[1]').innerText()).trim(), '—', 'Unmatured result must remain missing');
    await textHas(page.locator('.ev-caution'), /多重检验校正后结果不显著/);
  });
  await test('手机总览到指标详情与低频样本的信息路径', async page => {
    await visit(page, 'today');
    await dayIs(page, CUTOFF);
    await page.locator('a[href="#lib?filter=hot"]').click(); await ready(page, 'lib');
    await textHas(page.locator('.lib-summary'), /极端档 23 个独立指标/);
    const first = page.locator('.lib-list [data-open]').first();
    const code = await first.getAttribute('data-open');
    await first.click();
    const detail = page.getByRole('complementary', { name: '指标详情' });
    await textHas(detail, /公式与来源/);
    await detail.scrollIntoViewIfNeeded();
    assert.ok((await detail.innerText()).includes(code));
    await page.getByRole('button', { name: '关闭指标详情' }).click();
    await page.locator('#nav a[data-view=lowfreq]').click(); await ready(page, 'lowfreq');
    await page.locator('[data-search]').fill('B05');
    await page.locator('[data-id=B05]').click();
    await page.locator('[data-detail]').scrollIntoViewIfNeeded();
    await textHas(page.locator('[data-detail]'), /n120\s*17/);
    await page.locator('[data-detail] summary').filter({ hasText: '样本外跟踪' }).click();
    await textHas(page.locator('[data-detail]'), /120日结果/);
    const sizes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: innerWidth }));
    assert.ok(sizes.scroll <= sizes.viewport + 1, 'Page overflows horizontally: ' + JSON.stringify(sizes));
    await page.locator('#nav a[data-view=today]').click(); await ready(page, 'today');
    const chart = page.getByRole('slider', { name: /交易日读数/ });
    const rect = await chart.boundingBox();
    await chart.tap({ position: { x: Math.round(rect.width / 2), y: 60 } });
    const i = Number(await chart.getAttribute('aria-valuenow')) - 1;
    assert.ok(i < market.date.length - 1);
    await dayIs(page, market.date[i]);
  }, true);
})().catch(error => { report.fatal = error.stack || String(error); process.exitCode = 1; }).finally(async () => {
  if (browser) {
    const watchdog = setTimeout(() => {
      console.error('Browser shutdown exceeded 90 seconds');
      console.log(JSON.stringify(report, null, 2));
      process.exit(1);
    }, 90000);
    try { await browser.close(); } finally { clearTimeout(watchdog); }
  }
  report.passed = report.cases.filter(c => c.status === 'PASS').length;
  report.failed = report.cases.filter(c => c.status === 'FAIL').length;
  if (report.failed) process.exitCode = 1;
  console.log(JSON.stringify(report, null, 2));
});
