import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPercent, histogramBins, selectedCell } from '../docs/matrix.js';
test('missing percentage remains missing; zero remains zero', () => { assert.equal(formatPercent(null), '—'); assert.equal(formatPercent(0), '0.0%'); });
test('histogram keeps counts and true bin boundaries', () => { assert.deepEqual(histogramBins({lo:-.02,step:.02}, [2,3]), [{lo:-.02,hi:0,count:2},{lo:0,hi:.02,count:3}]); });
test('cell accepts only the nine cells', () => { assert.equal(selectedCell(new URLSearchParams('cell=9')),9); assert.equal(selectedCell(new URLSearchParams('cell=9x')),1); });

test('mount renders the selected cell, old evidence and 20-day sample denominator', async () => {
  const { readFile } = await import('node:fs/promises');
  const { mountMatrix } = await import('../docs/matrix.js');
  const evidence = JSON.parse(await readFile(new URL('../docs/data/evidence.json', import.meta.url)));
  const prior = globalThis.fetch;
  globalThis.fetch = async () => ({ ok:true, json:async()=>evidence });
  const handlers = {};
  const root = { innerHTML:'', addEventListener:(type, fn)=>{handlers[type]=fn}, contains:()=>true, querySelector:()=>null };
  try {
    await mountMatrix(root, new URLSearchParams('cell=9'), {});
    assert.match(root.innerHTML, /9 下行·高温 · 历史样本/);
    assert.match(root.innerHTML, /184/);
    assert.match(root.innerHTML, /前段共|前段/);
    assert.match(root.innerHTML, /77/);
    assert.match(root.innerHTML, /81 天中有 4 天/);
    assert.match(root.innerHTML, /2026-12-11/);
    assert.match(root.innerHTML, /#timeline\?cell=9/);
    await mountMatrix(root, new URLSearchParams('tab=eval'), {});
    assert.match(root.innerHTML, /20 日与 60 日版本/);
    assert.match(root.innerHTML, /cf=1/);
    assert.match(root.innerHTML, /1663/);
  } finally { globalThis.fetch=prior; }
});
test('failed evidence request shows an error instead of zero data', async () => {
  const { mountMatrix } = await import('../docs/matrix.js');
  const prior = globalThis.fetch; globalThis.fetch = async () => ({ok:false,status:404});
  const root={innerHTML:''};
  try { await mountMatrix(root,new URLSearchParams(),{}); assert.match(root.innerHTML,/加载失败.*HTTP 404/); } finally {globalThis.fetch=prior;}
});
