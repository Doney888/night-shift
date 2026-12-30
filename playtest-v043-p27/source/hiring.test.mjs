import test from 'node:test';
import assert from 'node:assert/strict';
import {Shift,staffRoster} from './engine.ts';
import {initial,solve} from './lab.ts';
import {CONTRACT_FEE,FIRST_STAGE_HIRING_ENABLED,quoteContract,prepareTransition} from './hiring.ts';

// Deterministic, public-p-only greedy witness: choose feasible solo by expected
// elimination and time. No injected money, private causes or new game rules.
function play(s){for(let i=0;i<500&&!s.finished;i++){
 for(const c of s.calls.filter(x=>x.status==='open')){
  const available=s.staff.map((x,j)=>({x,j,ETA:s.preview(c.id,j).seconds})).filter(({x,ETA})=>x.busy===null&&s.time+ETA<=c.deadline);
  if(!available.length)continue;if(!c.asked&&c.deadline-s.time>25)s.ask(c.id);if(c.status!=='open')continue;
  const plans=available.map(({j,ETA,x})=>{const z=solve(x.chip,c.p,false,s.hasRole([j],1),s.hasRole([j],c.profile));return {j,ETA,value:(z.action==='Диагностика'?(s.hasRole([j],1)?1:c.p):0)*100-.15*(ETA+z.seconds)+5*Number(s.hasRole([j],c.profile))}}).filter(({ETA})=>s.time+ETA<=c.deadline).sort((a,b)=>b.value-a.value);
  if(plans.length)s.send(c.id,plans[0].j,null);
 }s.tick(1)}assert.equal(s.finished,true);}
const started=()=>new Shift(1,50,0,false,initial().slice(0,3));
function earned(){const s=started();play(s);assert.equal(s.lost,false);assert.equal(s.served,7);assert.equal(s.cash,860);if(s.canBuyReserve)assert.equal(s.buyReserve(),true);assert.equal(s.cash,660);return s;}
const archive=initial(), ids=archive.map(c=>c.id), installs=ids.slice(0,4);

test('first-stage campaign contract is unavailable even with enough funds',()=>{
 assert.equal(FIRST_STAGE_HIRING_ENABLED,false);
 assert.equal(CONTRACT_FEE,600);
 for(const day of [1,2])for(const role of [0,1,2])for(const cash of [600,1000,10000])assert.equal(quoteContract(day,cash,false,role),null);
 assert.deepEqual(quoteContract(1,600,false,null),{fee:0,remaining:600});
 assert.deepEqual(quoteContract(2,50,true,null),{fee:0,remaining:50});
 for(const day of [0,3,4,NaN])assert.equal(quoteContract(day,900,false,null),null);
 assert.equal(quoteContract(1,NaN,false,null),null);
 assert.equal(prepareTransition(started(),false,null,archive,ids.slice(0,3)),null);
 const lost=started();lost.tick(500);assert.equal(lost.lost,true);assert.equal(prepareTransition(lost,false,null,archive,ids.slice(0,3)),null);
});

test('first-stage archive and exactly three installations are validated before any financial or roster change',()=>{
 const s=earned(), snapshot=JSON.stringify(s), a=structuredClone(archive),three=ids.slice(0,3);
 for(const [badArchive,badIds] of [[a.slice(0,5),three],[a,installs],[a,[ids[0],ids[0],ids[2]]],[a,[...three.slice(0,2),'unknown']],[a.map((c,i)=>i===1?{...c,id:a[0].id}:c),three],[a.map((c,i)=>i===0?{...c,g:[99,0,0,0]}:c),three]]){
  assert.equal(prepareTransition(s,false,null,badArchive,badIds),null);assert.equal(JSON.stringify(s),snapshot);
 }
 for(const role of [0,1,2])assert.equal(prepareTransition(s,false,role,a,installs),null);
 const plan=prepareTransition(s,false,null,a,three);assert.ok(plan);assert.equal(JSON.stringify(s),snapshot);
 const original=new Shift(2,s.trust,s.cash,s.blackoutNextShift,archive.slice(0,3),s.clinicDegraded);
 assert.deepEqual(plan.next,original);assert.equal(plan.used,false);
 assert.equal(plan.next.cash,s.cash);assert.equal(plan.next.staff.length,3);assert.equal(plan.archive.length,6);
 a[0].g[0]=10;assert.notEqual(plan.archive[0].g[0],10);
});

test('three shifts and two lab transitions remain possible without any contract or extra cost',()=>{
 const first=earned(),step2=prepareTransition(first,false,null,archive,ids.slice(0,3));assert.ok(step2);
 const second=step2.next;assert.equal(second.shiftNumber,2);assert.equal(second.staff.length,3);assert.equal(second.cash,first.cash);
 play(second);assert.equal(second.lost,false);assert.equal(second.finished,true);
 if(second.canBuyReserve)second.buyReserve();
 for(const role of [0,1,2])assert.equal(prepareTransition(second,false,role,archive,installs),null);
 const step3=prepareTransition(second,false,null,step2.archive,ids.slice(0,3));assert.ok(step3);assert.equal(step3.used,false);
 const third=step3.next;assert.equal(third.shiftNumber,3);assert.equal(third.staff.length,3);assert.equal(third.cash,second.cash);
 play(third);assert.equal(third.finished,true);assert.equal(third.lost,false);
 assert.equal(prepareTransition(third,false,null,step3.archive,ids.slice(0,3)),null);
 assert.equal(quoteContract(third.shiftNumber,third.cash,false,null),null);
 console.log('First-stage S1/S2/S3 witness:',[first,second,third].map(s=>[s.served,s.outcomes.resolved,s.cash]));
});

test('isolated later-stage role fixture: fourth defender may lead or pair; bonus does not stack',()=>{
 for(const team of [[3],[3,1],[0,3]]){
  const s=new Shift(2,100,0,false,[archive[0],archive[1],archive[2],{id:'test-extra',g:[...archive[0].g]}],false,1);
  const call=s.calls[1];s.tick(call.start);s.ask(1);
  const eta=Math.max(...team.map(i=>s.preview(1,i).seconds));
  const exp=solve(s.staff[team[0]].chip,call.p,true,true,true);
  s.send(1,team[0],team[1]??null);s.tick(eta+exp.seconds);const actual=s.results.find(r=>r.id===1);assert.ok(actual);
  assert.equal(actual.protection,65);assert.equal(actual.seconds,exp.seconds);assert.equal(actual.diagnosisScore,exp.score);
 }
});


test('legacy staff-role objects can be studied separately, never acquired through first-stage transition',()=>{
 assert.equal(staffRoster(null).length,3);assert.equal(staffRoster(0).length,4);
 const s1=earned(),s2=prepareTransition(s1,false,null,archive,ids.slice(0,3)).next;play(s2);assert.equal(s2.lost,false);
 const before=JSON.stringify(s2);assert.ok(s2.cash>=CONTRACT_FEE);
 assert.equal(prepareTransition(s2,false,0,archive,installs),null);
 assert.equal(JSON.stringify(s2),before);
});
