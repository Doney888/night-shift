import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift, roleNames } from './engine.ts';
import { initial, solve, operationDuration, offspring } from './lab.ts';

const fresh = (chips = initial().slice(0,3)) => new Shift(1,50,0,false,chips);
const teams = [0,1,2].flatMap(i => [[i],...[0,1,2].filter(j => j!==i).map(j=>[i,j])]);

test('legacy constructor still creates the same three roles, names, chip IDs and order',()=>{
 const s=fresh();
 assert.equal(s.staff.length,3);
 assert.deepEqual(s.staff.map(({name,roleId,role,chip,node,busy})=>[name,roleId,role,chip.id,node,busy]),[
  ['Антон',0,'инженер','NS-01','depot',null],['Павел',1,'защита','NS-02','depot',null],['Вера',2,'медик','NS-03','depot',null]
 ]);
 for(const team of teams)for(const roleId of [0,1,2])assert.equal(s.hasRole(team,roleId),team.includes(roleId));
 assert.deepEqual(roleNames,['инженер','защита','медик']);
 assert.equal(s.hasRole([],1),false);
 assert.equal(s.hasRole([99],1),false);
 assert.throws(()=>fresh(initial().slice(0,4)),/три чипа/);
});

// A permutation is only a unit-test witness that a role is independent of person index.
// This does not expose a gameplay reorder or new hire action.
const permuted = chips => {const s=fresh(chips);s.staff=[s.staff[2],s.staff[0],s.staff[1]];return s;};

test('after permutation, profile membership controls preview-to-release interval for solo and pairs',()=>{
 for(const team of [[0],[1],[1,0],[1,2]]){
  const s=permuted();s.ask(0);
  const c=s.calls[0],leader=team[0],profile=team.includes(0),chip=s.staff[leader].chip;
  assert.equal(s.hasRole(team,c.profile),profile);
  const eta=Math.max(...team.map(i=>s.preview(c.id,i).seconds));
  const reset=operationDuration(chip,c.p,false,profile).seconds;
  const diag=operationDuration(chip,c.p,true,profile).seconds;
  s.send(c.id,leader,team[1]??null);
  for(const person of team)assert.deepEqual(s.availability(person),{phase:'drive',arrivalSeconds:eta,freeMinSeconds:eta+reset,freeMaxSeconds:eta+diag});
  const expected=solve(chip,c.p,false,team.includes(2),profile);
  s.tick(eta+expected.seconds);
  assert.equal(s.results[0].seconds,expected.seconds);
  assert.equal(s.results[0].protection,expected.protection);
  assert.equal(s.results[0].diagnosisScore,expected.score);
 }
});

test('defender moved to index 2 changes cyber protection only when present',()=>{
 for(const [team,protection] of [[[1],35],[[1,2],65]]){
  const s=permuted();s.tick(s.calls[4].start);s.ask(4);
  assert.equal(s.calls[4].profile,0);
  assert.equal(s.hasRole(team,1),team.includes(2));
  s.send(4,team[0],team[1]??null);s.tick(300);
  assert.equal(s.results[0].action,'Диагностика');
  assert.equal(s.results[0].protocol,'Изоляция');
  assert.equal(s.results[0].protection,protection);
 }
});

test('GA offspring remains the leader chip and role bonuses are independent of genotype',()=>{
 const archive=initial(), child=offspring(archive[0],archive[2],archive.map(c=>c.id),1)[1];
 const s=permuted([child,archive[1],archive[2]]);
 s.ask(0);const call=s.calls[0];
 const result=solve(child,call.p,false,true,false);
 s.send(0,1,2);s.tick(150);
 const r=s.results[0];
 assert.equal(r.chipId,child.id);
 assert.equal(r.seconds,result.seconds);assert.equal(r.diagnosisScore,result.score);assert.equal(r.protection,result.protection);
});
