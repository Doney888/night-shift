import assert from 'node:assert/strict';
import { initial, solve, offspringDetails, gradeChip, labTrials } from '../source/lab.ts';
const [anton,pavel,vera] = initial();
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, String(a)+' != '+String(b));
const rows=[];
for(const [p,def,chip,score,protocol] of [
 [.6,false,vera,60,'Сброс'],[.8,false,vera,71,'Калибровка'],
 [.6,true,vera,72,'Калибровка'],[.6,false,{id:'example',g:[7,2,1,2]},61,'Калибровка']
]){
 const r=solve(chip,p,false,def,true);
 close(r.score,score);assert.equal(r.protocol,protocol);
 rows.push({p,pavel:def,chip:chip.id,D:r.score,protocol:r.protocol,protection:r.protection,seconds:r.seconds});
}
assert.equal(rows[1].seconds,72);assert.equal(rows[0].seconds,52);
console.table(rows);
const group=offspringDetails(anton,vera,initial().map(t=>t.id),1);
assert.deepEqual(group.chips.map(t=>t.g),[[5,0,1,2],[8,3,3,1],[8,2,1,1]]);
for(const t of group.chips){assert.ok(t.g.every(Number.isInteger));assert.ok(t.g[0]>=5&&t.g[0]<=12);assert.ok(t.g.slice(1).every(x=>x>=0&&x<=3));}
const trial=labTrials(1), baby=group.chips[1];
const score=gradeChip(baby,trial,[.5,.35,.15]);
assert.deepEqual(score.results.map(x=>x.protection),[90,60,65]);assert.deepEqual(score.results.map(x=>x.seconds),[68,28,96]);assert.deepEqual(score.results.map(x=>x.hot),[true,false,true]);
close(score.S,215/300);close(score.T,1/3);close(score.H,1/3);close(score.F,.525);
close(gradeChip(baby,trial,[.4,.2,.4]).F,.4866666666666667);
console.table(score.results.map((r,i)=>({trial:i+1,p:trial[i].p,score:r.score,protection:r.protection,seconds:r.seconds,limit:trial[i].limit,hot:r.hot})));
console.log('GA-1-02',baby.g, 'S/T/H/F',score.S,score.T,score.H,score.F);
const comparison=[anton,vera].map(chip=>({id:chip.id,default:gradeChip(chip,trial,[.5,.35,.15]).F,cooling:gradeChip(chip,trial,[.25,.15,.6]).F}));
close(comparison[0].default,.4666666666666667);close(comparison[1].default,.475);
close(comparison[0].cooling,.7583333333333333);close(comparison[1].cooling,.2291666666666667);
console.table(comparison);console.log('OK: manual examples and gene bounds verified');
