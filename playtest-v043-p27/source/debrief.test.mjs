import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift } from './engine.ts';
import { initial } from './lab.ts';
import { operationDebrief } from './debrief.ts';
import { prepareTransition } from './hiring.ts';

const fresh = () => new Shift(1, 50, 0, false, initial().slice(0, 3));

test('debrief is recorded only on completion; reports actual elapsed time and independent chip snapshot', () => {
  const s = fresh();
  s.staff[0].chip = initial()[4];
  s.tick(.25);
  s.ask(0);
  const dispatch = s.time, arrival = dispatch + s.preview(0,0).seconds;
  s.send(0, 0, null);
  assert.deepEqual(s.results, []);
  s.tick(arrival - dispatch);
  assert.deepEqual(s.results, []);
  s.tick(96);
  const [r] = s.results;
  assert.equal(r.outcome, 'resolved');
  assert.deepEqual(r.debrief, {dispatchAt:.25,arrivalAt:32.25,deadline:65,finishAt:128.25,openedAt:0,requiredProfile:2,profileMatch:false,genes:[7,3,0,0],leaderName:'Антон',crew:[{name:'Антон',roleId:0}]});
  assert.equal(r.hot,true);
  assert.equal(r.seconds,96);
  const lines=operationDebrief(r);
  assert.match(lines[0],/локальный сбой.*Калибровка/);
  assert.match(lines[1],/p=0\.80.*72 \+ 7 − 7 = 72.*не фактическая защита/);
  assert.match(lines[2],/0\.25 с.*32 с.*32\.75 с.*96 с.*128 с × 1 чел\. = 128 чел\.-с\./);
  assert.match(lines[3],/медик.*Ведущий — Антон; экипаж — Антон.*\+28 с/);
  assert.match(lines[4],/нагрев = темп \+ помехи \+ 1 за диагностику = 3 \+ 1 \+ 1 = 5.*перегрев \+20 с.*60 − 12 \+ 20 \+ 28 = 96 с/);
  s.staff[0].chip.g[0] = 12;
  assert.deepEqual(r.debrief.genes,[7,3,0,0]);
  assert.deepEqual(operationDebrief(r),lines);
});

test('outcome reasons, probability, Pavel, profile and actual whole-crew occupied time agree with real operations', () => {
  for (const [chip, partner, outcome, reason, score] of [
    [0, null, 'unresolved', /без специалиста защиты.*35%.*не устранена/, 60.8],
    [1, null, 'stabilized', /Сброс.*не устранил причину/, 53.8],
    [0, 1, 'resolved', /специалистом защиты.*65%/, 74],
  ]) {
    const s=fresh();
    s.staff[0].chip=initial()[chip];
    s.tick(s.calls[4].start);
    s.ask(4);
    const dispatch=s.time, crew=partner===null?[0]:[0,partner];
    const expectedArrival=dispatch+Math.max(...crew.map(i=>s.preview(4,i).seconds));
    s.send(4,0,partner);
    s.tick(300);
    const r=s.results[0], lines=operationDebrief(r);
    assert.equal(r.outcome,outcome);
    assert.match(lines[0],reason);
    assert.match(lines[1],/p=0\.56/);
    assert.equal(Number(r.diagnosisScore.toFixed(2)),score);
    assert.equal(r.debrief.arrivalAt, expectedArrival);
    assert.equal(r.debrief.finishAt,expectedArrival+r.seconds);
    assert.match(lines[2],new RegExp(`= ${crew.length*(r.debrief.finishAt-dispatch)} чел\\.-с\\.`));
    assert.match(lines[3],/инженер.*Ведущий — Антон.*нужный специалист в составе/);
    if(partner!==null)assert.match(lines[3],/экипаж — Антон \+ Павел/);
  }
});

test('exact local score tie uses reset and never reports diagnosis', () => {
  const s=fresh();
  s.staff[0].chip=initial()[0];
  s.calls[0].p=6/11; // 35 + 55p - 5 = 60, exact model threshold.
  s.send(0,0,null);
  s.tick(300);
  const r=s.results[0], lines=operationDebrief(r);
  assert.equal(r.action,'Сброс');
  assert.equal(r.diagnosisScore,60);
  assert.match(lines[1],/= 60; сброс = 60.*Не выше порога 60.*сброс/);
  assert.match(lines[4],/0 за сброс/);
});

test('near-threshold local scores retain displayed precision and respect engine tolerance', () => {
  for (const [offset, action, phrase] of [
    [1e-10,'Диагностика',/Выше порога 60 → диагностика/],
    [1e-12,'Сброс',/Практически равно порогу 60.*сброс/],
  ]) {
    const s=fresh();
    s.calls[0].p=6/11+offset;
    s.send(0,0,null);
    s.tick(300);
    const r=s.results[0], line=operationDebrief(r)[1];
    assert.equal(r.action,action);
    assert.match(line,/= 60\.000000.*; сброс = 60/);
    assert.match(line,phrase);
  }
});

test('hired defender as leader or partner gives 65 protection exactly once and is named from dispatch snapshot', () => {
  for (const team of [[3],[3,1],[0,3]]) {
    const chips=initial(),s=new Shift(2,100,0,false,[chips[0],chips[1],chips[2],{id:'HIRE-C',g:[...chips[0].g]}],false,1);
    const c=s.calls[1];s.tick(c.start);s.ask(1);
    const arrival=s.time+Math.max(...team.map(i=>s.preview(1,i).seconds));
    s.send(1,team[0],team[1]??null);
    assert.deepEqual(s.results,[]);
    s.tick(300);
    const r=s.results.find(x=>x.id===1);
    assert.ok(r);assert.equal(r.protection,65);assert.equal(r.outcome,'resolved');
    assert.equal(r.debrief.arrivalAt,arrival);
    assert.equal(r.debrief.profileMatch,true);
    assert.deepEqual(r.debrief.crew,team.map(i=>({name:s.staff[i].name,roleId:s.staff[i].roleId})));
    const lines=operationDebrief(r);
    assert.match(lines[0],/специалистом защиты.*65%/);
    assert.match(lines[1],/\(1−p\)×65/);
    assert.match(lines[1],/Максим/);assert.match(lines[1],/бонус не складывается/);
    assert.match(lines[3],new RegExp('Ведущий — '+s.staff[team[0]].name));
    assert.match(lines[3],/нужный специалист в составе/);
    assert.doesNotMatch(lines.join(' '),/undefined|NaN|без специалиста защиты/);
  }
});

test('hired medic and engineer role IDs affect competency not cyber protection; off-role adds 28 seconds', () => {
  for (const [role,id,matched,name] of [[2,0,true,'Ника'],[0,2,true,'Леонид'],[2,2,false,'Ника']]) {
    const chips=initial(),s=new Shift(2,100,0,false,[chips[0],chips[1],chips[2],{id:'HIRE-C',g:[...chips[0].g]}],false,role);
    const c=s.calls[id];s.tick(c.start);s.ask(id);s.send(id,3,null);s.tick(300);
    const r=s.results.find(x=>x.id===id);assert.ok(r);
    assert.equal(r.debrief.profileMatch,matched);
    assert.deepEqual(r.debrief.crew,[{name,roleId:role}]);
    const lines=operationDebrief(r);
    assert.match(lines[1],/\(1−p\)×35/);
    assert.match(lines[3],new RegExp('Ведущий — '+name));
    assert.match(lines[3],matched?/штрафа нет/:/\+28 с/);
    assert.doesNotMatch(lines.join(' '),/undefined|NaN/);
  }
});

test('a hired defender can repair a repeat and original report is an independent operation snapshot',()=>{
  const chips=initial(),s=new Shift(2,100,1000,false,[chips[1],chips[0],chips[2],chips[3]],false,1);
  const c=s.calls[2];s.tick(c.start);
  const initialArrival=s.preview(c.id,0).seconds;
  s.send(c.id,0,null);s.tick(initialArrival+36);
  const first=s.results.find(r=>r.id===c.id);assert.ok(first);assert.equal(first.outcome,'stabilized');
  const before=structuredClone(first.debrief),lines=operationDebrief(first);
  const repeat=s.calls.find(x=>x.parentId===c.id&&x.status==='open');assert.ok(repeat);
  const crew=[3,0], eta=Math.max(...crew.map(i=>s.preview(repeat.id,i).seconds));
  s.ask(repeat.id);assert.ok(s.time+eta<=repeat.deadline);s.send(repeat.id,3,0);s.tick(300);
  const repair=s.results.find(x=>x.id===repeat.id);assert.ok(repair);assert.equal(repair.outcome,'resolved');
  assert.equal(s.served,1);
  assert.equal(repair.debrief.openedAt,repeat.start);
  assert.equal(repair.debrief.requiredProfile,c.profile);
  assert.deepEqual(repair.debrief.crew,[{name:'Максим',roleId:1},{name:'Антон',roleId:0}]);
  assert.match(operationDebrief(repair)[1],/Максим/);
  assert.deepEqual(first.debrief,before);assert.deepEqual(operationDebrief(first),lines);
});

test('contract expiry never changes prior operation snapshot and debrief when S3 has three staff',()=>{
  const chips=initial(),s=new Shift(2,100,1000,false,chips.slice(0,4),false,2);
  s.ask(0);s.send(0,3,null);
  for(let second=0;second<500&&!s.finished;second++){
    for(const c of s.calls.filter(x=>x.status==='open')){
      if(c.parentId!==undefined){s.decline(c.id);continue;}
      const opt=s.staff.map((x,j)=>({x,j,ETA:s.preview(c.id,j).seconds})).filter(({x,ETA})=>x.busy===null&&s.time+ETA<=c.deadline).sort((a,b)=>a.ETA-b.ETA);
      if(opt.length)s.send(c.id,opt[0].j,null);
    }
    s.tick(1);
  }
  assert.equal(s.lost,false);assert.equal(s.finished,true);
  const old=s.results.find(r=>r.id===0);assert.ok(old);
  const snapshot=structuredClone(old.debrief),before=operationDebrief(old);
  const next=prepareTransition(s,true,null,chips,chips.slice(0,3).map(c=>c.id));
  assert.ok(next);assert.equal(next.next.staff.length,3);assert.equal(next.next.shiftNumber,3);
  assert.deepEqual(snapshot.crew,[{name:'Ника',roleId:2}]);assert.match(before[3],/Ника/);
  assert.deepEqual(old.debrief,snapshot);assert.deepEqual(operationDebrief(old),before);
  // Arrays/objects are copies: they are not aliases to the live roster or chips.
  s.staff[3].name='Изменённое имя';s.staff[3].chip.g[0]=5;
  assert.deepEqual(old.debrief,snapshot);assert.deepEqual(operationDebrief(old),before);
});
