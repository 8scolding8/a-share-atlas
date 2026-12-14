import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as lib from '../docs/library.js';
test('filter uses the selected horizon and preserves missing values', () => {
  const row = {s:'computed', f:{WA_20:[0,50,50,10,2,2],EW_5:[0,50,50,10,0,0]}};
  const meta = {name:'测试',dim:'市场状态',lastP:null};
  assert.equal(lib.matches('MS-01-01',row,meta,{target:'WA',horizon:'20',only:'hot'}), true);
  assert.equal(lib.matches('MS-01-01',row,meta,{target:'EW',horizon:'5',only:'hot'}), false);
  assert.equal(lib.formatPercent(null), '—');
  assert.equal(lib.formatPercent(0), '0.0%');
});
test('search, evidence and status filters follow reference fields', () => {
  const row={s:'substitute',f:{WA_20:[0,1,1,1,2,0]}}; const meta={name:'均线',dim:'市场状态'};
  assert.equal(lib.matches('MS-01-01',row,meta,{target:'WA',horizon:'20',q:'均线',only:'sub',star:'2'}),true);
  assert.equal(lib.matches('MS-01-01',row,meta,{target:'WA',horizon:'20',q:'OS',only:'sub'}),false);
});

test('a missing closing observation is never reported as its last historical bucket', () => {
 const row={s:'partial', f:{WA_20:[2, 45, 47, 8, 1, 0]}};
 const missing={lastV:null,lastP:null,lastD:'2026-11-09'};
 assert.equal(lib.currentBin(row,missing,'WA_20'),null);
 assert.equal(lib.currentBin(row,{lastV:0,lastP:.2},'WA_20'),2);
 assert.equal(lib.currentBin(row,{lastV:0,lastP:.2},'WA_60'),null);
});
