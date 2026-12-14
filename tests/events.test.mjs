import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSignals, sourceUrl, displayValue, fieldValue, eventSummary } from '../docs/events.js';

test('filters by type, direction and text together', () => {
 const rows = [{编号:'B01',方向:'底',类型:'单',条件:'估值'}, {编号:'T01',方向:'顶',类型:'组合',条件:'估值'}];
 assert.deepEqual(filterSignals(rows,{query:'估值',type:'单',direction:'底'}), [rows[0]]);
 assert.deepEqual(filterSignals(rows,{query:'B01',type:'组合',direction:'底'}), []);
});
test('source links confine names to public lowfreq files', () => {
 assert.match(sourceUrl('监控表.csv'), /57d3b08d2a60e0d3f1f358eaad9da61c1309f25f\/docs\/lowfreq\/%E7%9B%91/);
 assert.equal(sourceUrl('../secret'), null);
 assert.equal(sourceUrl('a/b'), null);
});
test('missing values stay missing and zero is preserved', () => {
 assert.equal(displayValue(''), '—');
 assert.equal(displayValue(null), '—');
 assert.equal(displayValue('0'), '0');
});

test('financial formatting preserves sample size and missing, with signed returns and no binary flags',()=>{
 assert.equal(fieldValue('当前已到','False'),'否');
 assert.equal(fieldValue('还差','-0.003500000000000003'),'−0.0035');
 assert.equal(fieldValue('整体校正p','0.5342328835582209'),'0.5342');
 assert.equal(fieldValue('n60','18'),'18');
 assert.equal(fieldValue('胜率120', '0.8333333'),'83.33%');
 assert.equal(fieldValue('120日结果',''),'—');
 assert.equal(fieldValue('120日结果','0'),'0.00%');
});
test('the recent monitor separates single bottom, top and combinations',async()=>{
 const {readFile}=await import('node:fs/promises');
 const d=JSON.parse(await readFile(new URL('../docs/data/events.json',import.meta.url)));
 assert.deepEqual(eventSummary(d.monitor),[[13,26],[0,6],[6,13]]);
 assert.equal(d.performance.find(r=>r.编号==='B26').n120,'6');
 assert.equal(d.tracking.find(r=>r.编号==='B26')['120日结果'],'');
});
