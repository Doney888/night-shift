import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, offspring, solve } from './lab.ts';

test('initial archive has six valid, distinct chips', () => {
  const chips = initial();
  assert.equal(chips.length, 6);
  assert.equal(new Set(chips.map(c => c.id)).size, 6);
  for (const c of chips) {
    assert.equal(c.g.length, 4);
    assert.ok(Number.isInteger(c.g[0]) && c.g[0] >= 5 && c.g[0] <= 12);
    assert.ok(c.g.slice(1).every(x => Number.isInteger(x) && x >= 0 && x <= 3));
  }
});

test('Bellman score is diagnosis expectation even when reset wins', () => {
  const chip = { id: 'cost12', g: [12, 0, 3, 1] };
  const noPavel = solve(chip, .6, true, false, true);
  assert.equal(noPavel.score, 56);
  assert.equal(noPavel.action, 'Сброс');
  assert.equal(noPavel.protection, 60);
  const pavel = solve(chip, .6, true, true, true);
  assert.equal(pavel.score, 68);
  assert.equal(pavel.action, 'Диагностика');
  assert.equal(pavel.protocol, 'Изоляция');
  assert.equal(pavel.protection, 65);
});

test('ties select reset and work penalties follow the GDD', () => {
  const tie = solve({ id: 'tie', g: [8, 0, 3, 1] }, .6, false, false, true);
  assert.ok(Math.abs(tie.score - 60) < 1e-9);
  assert.equal(tie.action, 'Сброс');
  assert.equal(tie.protocol, 'Сброс');
  assert.equal(tie.seconds, 40);
  const hot = solve({ id: 'hot', g: [5, 3, 0, 0] }, .6, false, false, false);
  assert.equal(hot.hot, true);
  assert.equal(hot.seconds, 96); // 60 - 12 + 20 + 28; diagnosis wins at cost 5
  assert.equal(hot.heat, 5);
});

test('p is clamped and known-fault diagnosis returns correct protection', () => {
  const chip = { id: 'cheap', g: [5, 0, 3, 3] };
  assert.equal(solve(chip, 2, false, false, true).protection, 90);
  assert.equal(solve(chip, -1, true, false, true).protection, 60);
});

test('GA creates stable complementary children and exactly one legal single-gene mutation', () => {
  const [a,b] = initial();
  const ids = initial().map(c => c.id);
  const kids = offspring(a,b,ids,1);
  assert.deepEqual(kids, offspring(a,b,ids,1));
  assert.deepEqual(kids.map(c => c.id), ['GA-1-01','GA-1-02','GA-1-03']);
  const expected1 = [a.g[0],a.g[1],b.g[2],b.g[3]], expected2 = [b.g[0],b.g[1],a.g[2],a.g[3]];
  const changedFirstTwo = kids[0].g.filter((v,i)=>v!==expected1[i]).length + kids[1].g.filter((v,i)=>v!==expected2[i]).length;
  assert.ok(changedFirstTwo <= 1);
  const third = kids[2].g;
  const bases = [[a.g[0],b.g[1],b.g[2],b.g[3]],[b.g[0],a.g[1],a.g[2],a.g[3]],[a.g[0],a.g[1],a.g[2],b.g[3]],[b.g[0],b.g[1],b.g[2],a.g[3]]];
  assert.ok(bases.some(expected => third.filter((v,i)=>v!==expected[i]).length<=1));
  assert.equal(changedFirstTwo + Math.min(...bases.map(expected=>third.filter((v,i)=>v!==expected[i]).length)), 1);
  assert.ok(third.every((v,i)=>Number.isInteger(v)&&v>=(i===0?5:0)&&v<=(i===0?12:3)));
  assert.deepEqual(offspring(a,b,[...ids,...kids.map(c=>c.id)],2).map(c=>c.id), ['GA-2-01','GA-2-02','GA-2-03']);
});

test('GDD example protection and speed weights produce expected fitness values', () => {
  const a = { id:'A', g:[5,0,3,1] }, b = { id:'B', g:[12,1,3,1] };
  const trial = (c,attack,limit) => solve(c,.6,attack,false,true);
  const S = c => ([trial(c,false,50),trial(c,false,65),trial(c,true,65)].reduce((n,r)=>n+r.protection/100,0)/3);
  const T = c => ([trial(c,false,50),trial(c,false,65),trial(c,true,65)].filter((r,i)=>r.seconds<=[50,65,65][i]).length/3);
  assert.ok(Math.abs((.25*S(a)+.60*T(a)+.15)-.7292)<.0001);
  assert.ok(Math.abs((.25*S(b)+.60*T(b)+.15)-.9000)<.0001);
  assert.ok(Math.abs((.8*S(a)+.1*T(a)+.1)-.7400)<.0001);
  assert.ok(Math.abs((.8*S(b)+.1*T(b)+.1)-.6800)<.0001);
});


test('offspring identifiers remain distinct across generations after exclusions', () => {
  const base = initial();
  const first = offspring(base[0], base[1], base.map(c => c.id), 1);
  const snapshot = structuredClone(first);
  const nextArchive = [...base.slice(0, 5), first[0]];
  const next = offspring(nextArchive[0], nextArchive[1], nextArchive.map(c => c.id), 2);
  assert.ok(next.every(c => !first.some(old => old.id === c.id)));
  assert.deepEqual(first, snapshot);
});
import { labTrials, gradeChip } from './lab.ts';

test('current generation uses exactly three independent laboratory scenarios', () => {
  const first = labTrials(1);
  assert.deepEqual(first, [{p:.8,attack:false,pavel:false,profile:true,limit:55},{p:.56,attack:true,pavel:false,profile:true,limit:55},{p:.25,attack:true,pavel:true,profile:false,limit:75}]);
  first[0].p = 0;
  assert.equal(labTrials(1)[0].p, .8);
  assert.deepEqual(labTrials(2), [{p:.75,attack:false,pavel:false,profile:true,limit:55},{p:.56,attack:true,pavel:false,profile:true,limit:55},{p:.2,attack:true,pavel:true,profile:false,limit:75}]);
});

test('fitness includes actual cooling, and speed limits are inclusive', () => {
  const chip = {id:'hot',g:[5,3,0,0]};
  const trials = [{p:.6,attack:false,pavel:false,profile:true,limit:68}];
  const result = gradeChip(chip, trials, [.5,.35,.15]);
  assert.equal(result.results[0].seconds,68);
  assert.equal(result.S,.9);
  assert.equal(result.T,1);
  assert.equal(result.H,0);
  assert.ok(Math.abs(result.F-.8)<1e-12);
  assert.equal(gradeChip(chip,trials,[0,0,1]).F,0);
});

test('contrast trials expose a real protection, workload and heat tradeoff',()=>{
 const slow=gradeChip(initial()[0],labTrials(1),[.5,.35,.15]);
 const fast=gradeChip(initial()[4],labTrials(1),[.5,.35,.15]);
 assert.equal(slow.results[0].protection,fast.results[0].protection);
 assert.ok(slow.results[0].seconds<fast.results[0].seconds);
 assert.equal(slow.results[0].hot,false);
 assert.equal(fast.results[0].hot,true);
 assert.deepEqual([slow.results[1].protection,fast.results[1].protection],[35,60]);
 assert.ok(fast.results[1].seconds<slow.results[1].seconds);
 assert.ok(fast.S>slow.S&&fast.T>slow.T&&fast.H<slow.H);
 assert.notEqual(fast.F,slow.F);
 assert.ok(gradeChip(initial()[0],labTrials(1),[0,0,1]).F>gradeChip(initial()[4],labTrials(1),[0,0,1]).F);
});
