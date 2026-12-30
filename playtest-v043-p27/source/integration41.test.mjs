import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift } from './engine.ts';
import { initial, offspring } from './lab.ts';

// A legal child from actual genetic crossover, installed on a new shift.
const archive=initial();
const child=offspring(archive[0],archive[4],archive.map(c=>c.id),2).find(c=>c.g.join(',')==='7,3,3,1');
// Complementary crossover is seeded; if generation 2 mutates this child,
// generation 1's retained descendant can legitimately be installed in shift 3.
const retainedChild=child??offspring(archive[0],archive[4],archive.map(c=>c.id),1).find(c=>c.g.join(',')==='7,3,3,1');
function execute(day,id,chip,leader=0,partner=null){
 const chips=archive.slice(0,3); chips[leader]=chip;
 const s=new Shift(day,50,0,false,chips);
 s.tick(s.calls[id].start); s.ask(id);
 s.send(id,leader,partner);
 assert.equal(s.calls[id].status,'drive',`call ${id} reachable with ${chip.id}`);
 s.tick(500);
 const r=s.results.find(x=>x.id===id);
 assert.ok(r);return {r,s};
}
test('heritable changes alter the next-shift Bellman decision, resource use and network outcome',()=>{
 assert.ok(retainedChild);
 const a=execute(3,6,archive[0]),b=execute(3,6,retainedChild);
 assert.deepEqual([a.r.action,a.r.protection,a.r.seconds,a.s.blackout],['Диагностика',35,60,true]);
 assert.deepEqual([b.r.action,b.r.protection,b.r.seconds,b.s.blackout],['Сброс',60,28,false]);
 assert.equal(b.r.chipId,retainedChild.id);
 assert.equal(b.r.cashDelta-a.r.cashDelta,80);
});
test('the same descendant is not universally better: at a local fault it overheats and works longer',()=>{
 const a=execute(3,3,archive[0],2),b=execute(3,3,retainedChild,2);
 assert.equal(a.r.protection,90);assert.equal(b.r.protection,90);
 assert.equal(a.r.hot,false);assert.equal(b.r.hot,true);
 assert.equal(b.r.seconds-a.r.seconds,8);
});
test('choosing Pavel can mitigate attack isolation without altering hidden cause',()=>{
 const a=execute(3,6,archive[0]),b=execute(3,6,archive[0],0,1);
 assert.equal(a.r.cause,b.r.cause);
 assert.equal(a.r.protection,35);assert.equal(b.r.protection,65);
 assert.equal(a.s.blackout,true);assert.equal(b.s.blackout,false);
});

test('expired call commands cannot target a different active call',()=>{
 const s=new Shift(1,50,0,false,archive.slice(0,3));
 // Keep a second call alive after the first expires, as in a delayed UI click.
 s.calls[1].deadline=s.calls[0].deadline+40;
 s.tick(s.calls[0].deadline+.25);
 assert.equal(s.calls[0].status,'missed');
 assert.equal(s.calls[1].status,'open');
 const trust=s.trust;
 s.ask(0);s.send(0,0,null);s.decline(0);
 assert.equal(s.trust,trust);
 assert.equal(s.calls[1].status,'open');
 assert.equal(s.calls[1].asked,false);
 assert.ok(s.staff.every(p=>p.busy===null));
});
