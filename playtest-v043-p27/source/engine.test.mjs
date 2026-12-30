import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift, shiftBriefing } from './engine.ts';
import { initial } from './lab.ts';

const fresh = day => new Shift(day, 50, 0, false, initial().slice(0, 3));
test('briefing exposes only aggregate schedule and infrastructure forecasts',()=>{
 const keys=['day','primaryCount','profileCounts','arrivalWindow','clinicArrivalWindow','clinicDegraded','blackout','blackoutTravelPenalty','minStartGap','maxStartGap'];
 for(let day=1;day<=3;day++)for(const blackout of [false,true])for(const degraded of [false,true]){
  const briefing=shiftBriefing(day,blackout,degraded);
  const shift=new Shift(day,50,0,blackout,initial().slice(0,3),degraded);
  const counts=[0,0,0];for(const call of shift.calls)counts[call.profile]++;
  const gaps=shift.calls.slice(1).map((call,i)=>call.start-shift.calls[i].start);
  assert.deepEqual(Object.keys(briefing).sort(),keys.slice().sort());
  assert.equal(briefing.day,day);assert.equal(briefing.primaryCount,shift.calls.length);
  assert.deepEqual(briefing.profileCounts,counts);
  assert.equal(briefing.minStartGap,Math.min(...gaps));assert.equal(briefing.maxStartGap,Math.max(...gaps));
  assert.equal(briefing.blackout,blackout);assert.equal(briefing.clinicDegraded,degraded);
  for(const call of shift.calls)assert.equal(call.deadline-call.start,call.node==='clinic'?briefing.clinicArrivalWindow:briefing.arrivalWindow);
  const clinic=shift.calls.find(call=>call.node==='clinic');
  const clean=new Shift(day,50,0,false,initial().slice(0,3));
  if(clinic)assert.equal(shift.preview(clinic.id,0).seconds-clean.preview(clinic.id,0).seconds,briefing.blackoutTravelPenalty);
  briefing.profileCounts[0]=999;assert.deepEqual(shiftBriefing(day,blackout,degraded).profileCounts,counts);
 }
 assert.deepEqual(shiftBriefing(1),shiftBriefing(1,false,false));
 assert.equal(shiftBriefing(1,true,true).clinicArrivalWindow,shiftBriefing(1).arrivalWindow-12);
 for(const day of [0,4,1.5,NaN,Infinity])assert.throws(()=>shiftBriefing(day));
});
test('three overlapping distinct shifts are reachable', () => {
 for (let day=1;day<=3;day++) {
  const s=fresh(day); assert.equal(s.calls.length,8); assert.equal(new Set(s.calls.map(c=>c.title)).size,8);
  while(!s.finished && s.time < 500){
   for(const c of s.calls.filter(c=>c.status==='open')){
    if(c.parentId!==undefined){s.decline(c.id);continue;} // Baseline primary-only campaign.
    const candidates=s.staff.map((x,i)=>({i,eta:s.preview(c.id,i).seconds,available:x.busy===null})).filter(x=>x.available && s.time+x.eta<=c.deadline).sort((a,b)=>a.eta-b.eta);
    if(candidates.length){s.ask(c.id);s.send(c.id,candidates[0].i,null)}
   }
   s.tick(1);
  }
  assert.equal(s.finished,true,`day ${day} unfinished`); assert.ok(s.served>=5,`day ${day}: ${s.served}`);assert.equal(s.lost,false);assert.ok(s.time>=180 && s.time<=292,`day ${day}: ${s.time}`);
 }
});
test('crew uses current locations, waits for last arrival and remains busy',()=>{
 const s=fresh(1);s.send(0,0,null);let j=s.preview(0,0);s.tick(j.seconds+100);assert.equal(s.staff[0].node,'clinic');
 const c=s.calls.find(c=>c.status==='open');assert.ok(c);const p=s.preview(c.id,0);assert.deepEqual(p.path[0],[199,416]);
 const other=s.preview(c.id,1);s.send(c.id,0,1);if(c.status==='drive'){s.tick(Math.min(p.seconds,other.seconds));assert.equal(s.staff[0].busy,c.id);assert.equal(s.staff[1].busy,c.id);}
});
test('questions retain hidden cause and invalid decisions do not mutate state',()=>{
 const a=fresh(1),b=fresh(1);const before=a.calls[0].p;a.ask(0);assert.notEqual(a.calls[0].p,before);a.send(0,0,null);b.send(0,0,null);a.tick(150);b.tick(150);assert.match(a.log.find(x=>x.includes('причина')),/локальный сбой/);assert.match(b.log.find(x=>x.includes('причина')),/локальный сбой/);
 const t=fresh(1);t.send(0,0,0);assert.equal(t.calls[0].status,'open');assert.equal(t.staff[0].busy,null);
});
test('deadline, losses and report',()=>{const s=fresh(1);s.tick(300);assert.equal(s.served,0);assert.equal(s.lost,true);assert.equal(s.trust,18);assert.match(s.log.at(-1),/Отчёт/)});
test('substation attack distinguishes chips and power failure adds twelve seconds',()=>{
 const fast=fresh(1), safe=fresh(1);fast.tick(78);safe.tick(78);
 const c=fast.calls[4];assert.equal(c.status,'open');fast.ask(4);safe.ask(4);assert.equal(c.p,.56);
 safe.staff[0].chip=initial()[1];
 fast.send(4,0,null);safe.send(4,0,null);fast.tick(200);safe.tick(200);
 assert.equal(fast.blackout,true);assert.equal(safe.blackout,false);
 assert.match(fast.log.find(x=>x.includes('Беллман:') && x.includes('подстанция')),/защита 35%/i);
 assert.match(safe.log.find(x=>x.includes('Беллман:') && x.includes('подстанция')),/защита 60%/i);
 assert.equal(fast.preview(0,0).seconds-safe.preview(0,0).seconds,12);
});
test('all four protection outcomes credit the same rewards to results, cash and trust once', () => {
 const cases=[
  {id:4,chip:0,partner:null,protection:35,cashDelta:0,trustDelta:-4},
  {id:4,chip:1,partner:null,protection:60,cashDelta:80,trustDelta:3},
  {id:4,chip:0,partner:1,protection:65,cashDelta:80,trustDelta:3},
  {id:0,chip:0,partner:null,protection:90,cashDelta:180,trustDelta:10},
 ];
 for(const {id,chip,partner,protection,cashDelta,trustDelta} of cases){
  const shift=fresh(1);
  shift.staff[0].chip=initial()[chip];
  shift.tick(shift.calls[id].start);
  shift.ask(id);
  shift.send(id,0,partner);
  shift.tick(300);
  const [result]=shift.results;
  assert.equal(shift.results.length,1);
  assert.deepEqual([result.protection,result.cashDelta,result.trustDelta],[protection,cashDelta,trustDelta]);
  assert.equal(shift.cash,cashDelta);
  assert.equal(shift.trust,50-7*4+trustDelta);
  assert.equal(shift.served,1);
  const trustText=trustDelta<0?`−${-trustDelta}`:`+${trustDelta}`;
  assert.ok(shift.log.some(line=>line.includes(`защита ${protection}%; +${cashDelta} $, доверие ${trustText}`)));
  shift.tick(300);
  assert.equal(shift.cash,cashDelta);
  assert.equal(shift.results.length,1);
 }
});

test('reserve payment applies to the next shift and leaves current travel penalties active', () => {
 const chips=initial().slice(0,3);
 const shift=new Shift(1,50,200,true,chips);
 const unpoweredClinic=shift.preview(0,0);
 const neutralRoute=shift.preview(1,0);
 assert.equal(shift.blackoutNextShift,true);
 assert.equal(shift.buyReserve(),true);
 assert.equal(shift.reservePurchased,true);
 assert.equal(shift.buyReserve(),false);
 assert.equal(shift.cash,0);
 assert.equal(shift.blackout,true);
 assert.deepEqual(shift.preview(0,0),unpoweredClinic);
 assert.deepEqual(shift.preview(1,0),neutralRoute);
 assert.equal(shift.log.filter(line=>line.startsWith('Резерв питания:')).length,1);
 const next=new Shift(2,shift.trust,shift.cash,shift.blackoutNextShift,chips);
 assert.equal(next.blackout,false);
 assert.equal(next.reservePurchased,false);
 assert.equal(next.preview(2,0).seconds,unpoweredClinic.seconds-12);
 assert.equal(next.trust,shift.trust);
 assert.equal(next.cash,shift.cash);
 assert.equal(new Shift(1,50,199,true,chips).buyReserve(),false);
 assert.equal(new Shift(1,50,200,false,chips).buyReserve(),false);
});

test('arrival deadline is inclusive and fractional lateness blocks dispatch', () => {
 for(const offset of [-.25,0,.25]){
  const shift=fresh(1);
  const call=shift.calls[0];
  shift.tick(call.deadline-shift.preview(0,0).seconds+offset);
  shift.send(0,0,null);
  assert.equal(call.status,offset>0?'open':'drive');
  if(offset<=0){
   shift.tick(call.deadline-shift.time);
   assert.equal(call.status,'work');
   assert.equal(shift.served,0);
  }
 }
});

test('reaching zero trust stops processing other expirations at the same instant', () => {
 const shift=new Shift(1,4,0,false,initial().slice(0,3));
 shift.calls[1].deadline=shift.calls[0].deadline;
 shift.tick(300);
 assert.equal(shift.time,65);
 assert.equal(shift.trust,0);
 assert.equal(shift.lost,true);
 assert.equal(shift.finished,true);
 assert.equal(shift.calls[0].status,'missed');
 assert.equal(shift.calls[1].status,'open');
 assert.equal(shift.log.filter(line=>line.includes('срок истёк')).length,1);
 assert.equal(shift.cash,0);
});

test('travel ETA includes both decisions and does not depend on the hidden cause', () => {
 const fault=fresh(1), attack=fresh(1);
 attack.causes[0]=true;
 const arrival=Math.max(fault.preview(0,0).seconds,fault.preview(0,2).seconds);
 fault.send(0,0,2);
 attack.send(0,0,2);
 assert.deepEqual(fault.availability(0),{phase:'drive',arrivalSeconds:arrival,freeMinSeconds:arrival+40,freeMaxSeconds:arrival+60});
 assert.deepEqual(fault.availability(0),attack.availability(0));
 assert.deepEqual(fault.availability(2),fault.availability(0));
 fault.tick(arrival);
 assert.deepEqual(fault.availability(0),{phase:'work',arrivalSeconds:0,freeMinSeconds:60,freeMaxSeconds:60});
 fault.tick(60);
 assert.deepEqual(fault.availability(0),{phase:'free',arrivalSeconds:0,freeMinSeconds:0,freeMaxSeconds:0});
});

test('questions cost shift time after the tutorial and do not resolve past expiration', () => {
 const tutorial=fresh(1);
 tutorial.ask(0);
 tutorial.tick(18);
 tutorial.ask(1);
 assert.equal(tutorial.time,18);
 assert.ok(tutorial.calls[1].asked);
 tutorial.tick(19);
 tutorial.ask(2);
 tutorial.ask(2);
 assert.equal(tutorial.time,41);
 assert.equal(tutorial.calls[2].p,.8);

 const later=fresh(2);
 assert.equal(later.questionCost(0),4);
 later.tick(63);
 later.ask(0);
 assert.equal(later.time,67);
 assert.equal(later.calls[0].status,'missed');
 assert.equal(later.calls[0].p,.55);
 assert.equal(later.calls[0].asked,false);
 assert.equal(later.trust,46);
 assert.ok(!later.log.some(line=>line.includes('уточнение')));
});

test('completed work records the inputs, outcome and rewards', () => {
 const shift=fresh(1);
 shift.ask(0);
 shift.send(0,0,null);
 assert.deepEqual(shift.results,[]);
 shift.tick(150);
 assert.deepEqual(shift.results,[{
  id:0,title:'Погасли мониторы',p:.8,cost:5,diagnosisScore:74,resetScore:60,
  action:'Диагностика',protocol:'Калибровка',cause:'локальный сбой',heat:1,cooling:3,hot:false,
  seconds:88,protection:90,trustDelta:10,team:[0],leader:0,chipId:'NS-01',cashDelta:180,blackout:false,outcome:'resolved',networkRisk:false,
  debrief:{dispatchAt:0,arrivalAt:32,deadline:65,finishAt:120,openedAt:0,requiredProfile:2,profileMatch:false,genes:[5,0,3,1],leaderName:'Антон',crew:[{name:'Антон',roleId:0}]},
 }]);
});

test('outcomes distinguish the actual protocol and cause, not just completed work',()=>{
 const scenarios=[
  {id:0,chip:0,partner:null,expected:'resolved'},
  {id:4,chip:0,partner:1,expected:'resolved'},
  {id:4,chip:0,partner:null,expected:'unresolved'},
  {id:4,chip:1,partner:null,expected:'stabilized'},
 ];
 for(const {id,chip,partner,expected} of scenarios){
  const s=fresh(1);
  s.staff[0].chip=initial()[chip];s.tick(s.calls[id].start);s.ask(id);s.send(id,0,partner);s.tick(300);
  assert.equal(s.results[0].outcome,expected);
  assert.equal(s.outcomes[expected],1);
  assert.equal(s.outcomes.unprocessed,7);
  assert.equal(s.served,1);
 }
});

test('temporary substation reset creates a linked next-shift outage unless reserve is bought',()=>{
 function reset(){
  const s=new Shift(1,50,200,false,initial().slice(0,3));
  s.staff[0].chip=initial()[1];s.tick(78);s.ask(4);s.send(4,0,null);s.tick(300);
  return s;
 }
 const risky=reset(), buffered=reset();
 assert.equal(risky.results[0].protection,60);
 assert.equal(risky.results[0].networkRisk,true);
 assert.equal(risky.blackout,false,'current shift retains temporary power');
 assert.equal(risky.blackoutNextShift,true);
 assert.equal(risky.canBuyReserve,true);
 const cash=buffered.cash;
 assert.equal(buffered.buyReserve(),true);
 assert.equal(buffered.cash,cash-200);
 assert.equal(buffered.buyReserve(),false);
 assert.equal(buffered.blackoutNextShift,false);
 const chips=initial().slice(0,3);
 const a=new Shift(2,risky.trust,risky.cash,risky.blackoutNextShift,chips);
 const b=new Shift(2,buffered.trust,buffered.cash,buffered.blackoutNextShift,chips);
 assert.equal(a.preview(2,0).seconds-b.preview(2,0).seconds,12,'clinic depends on power supply');
 assert.equal(a.preview(1,0).seconds,b.preview(1,0).seconds,'unrelated route unchanged');
 const resolved=new Shift(1,50,200,false,chips);
 resolved.tick(78);resolved.ask(4);resolved.send(4,0,1);resolved.tick(300);
 assert.equal(resolved.results[0].outcome,'resolved');
 assert.equal(resolved.networkRisk,false);
 assert.equal(resolved.blackoutNextShift,false);
 assert.equal(resolved.canBuyReserve,false);
 // A local reset still frees the crew and does not create a network outage.
 const local=new Shift(1,50,200,false,chips);
 local.staff[0].chip=chips[1];local.send(0,0,null);
 while(!local.results.length)local.tick(1);
 assert.equal(local.results[0].outcome,'stabilized');
 assert.equal(local.results[0].networkRisk,false);
 assert.equal(local.blackoutNextShift,false);
 // There is no playable fourth shift; do not sell a reserve that cannot help.
 const finalNight=new Shift(3,50,200,false,chips);
 finalNight.staff[0].chip=chips[1];finalNight.tick(finalNight.calls[6].start);finalNight.ask(6);finalNight.send(6,0,null);finalNight.tick(300);
 assert.equal(finalNight.results[0].networkRisk,true);
 assert.equal(finalNight.canBuyReserve,false);
 assert.equal(finalNight.buyReserve(),false);
});

function completePrimaryForReturn(day,id,chip,ask=true){
 const s=new Shift(day,50,0,false,initial().slice(0,3));
 s.staff[0].chip=initial()[chip];s.tick(s.calls[id].start);if(ask)s.ask(id);s.send(id,0,null);
 while(!s.results.some(r=>r.id===id)&&!s.finished)s.tick(1);
 const repeat=s.calls.find(c=>c.parentId===id);
 assert.ok(repeat,'critical result should create one repeat while the shift window remains');
 return {s,repeat};
}

test('return after weak isolation repairs the power network without a second primary credit',()=>{
 const {s,repeat}=completePrimaryForReturn(1,4,0);
 assert.equal(s.results[0].outcome,'unresolved');assert.equal(s.blackout,true);
 assert.equal(repeat.id,8);assert.equal(repeat.status,'open');assert.equal(s.served,1);
 assert.equal(repeat.node,s.calls[4].node);assert.equal(repeat.deadline-repeat.start,65);
 const before=s.preview(0,0).seconds;
 s.ask(repeat.id);s.send(repeat.id,0,1);
 assert.ok(['drive','work'].includes(repeat.status));
 assert.equal(s.staff[0].busy,repeat.id);assert.equal(s.staff[1].busy,repeat.id);
 s.tick(300);
 assert.equal(s.results.length,2);
 assert.equal(s.results[1].outcome,'resolved');assert.equal(s.results[1].protection,65);
 assert.equal(s.results[1].cashDelta,80);assert.equal(s.results[1].trustDelta,7);
 assert.equal(s.cash,80);assert.equal(s.trust,50-7*4+3);assert.equal(s.served,1);
 assert.deepEqual(s.outcomes,{resolved:1,stabilized:0,unresolved:0,unprocessed:7});
 assert.deepEqual(s.followups,{offered:1,completed:1,resolved:1,skipped:0});
 assert.equal(s.blackout,false);assert.equal(s.blackoutNextShift,false);
 assert.equal(s.preview(0,0).seconds,before-12);
 assert.equal(s.calls.length,9);
});

test('accepting risk, expiry and failed return never generate duplicate credits or recursive calls',()=>{
 for(const mode of ['decline','expire','fail']){
  const {s,repeat}=completePrimaryForReturn(1,4,0);
  if(mode==='decline'){const trust=s.trust;s.decline(repeat.id);assert.equal(s.trust,trust);}
  if(mode==='fail'){s.ask(repeat.id);s.send(repeat.id,0,null);}
  s.tick(300);
  assert.equal(s.served,1);assert.equal(s.cash,0);assert.equal(s.trust,50-7*4-4);
  assert.equal(s.blackout,true);assert.equal(s.outcomes.unresolved,1);assert.equal(s.outcomes.unprocessed,7);
  assert.equal(s.calls.length,9);assert.equal(s.results.length,mode==='fail'?2:1);
  assert.equal(s.followups.skipped,mode==='fail'?0:1);
  if(mode==='fail')assert.deepEqual([s.results[1].cashDelta,s.results[1].trustDelta],[0,0]);
  s.send(repeat.id,1,null);s.decline(repeat.id);s.tick(300);assert.equal(s.cash,0);
 }
});

test('a successful return after temporary reset removes risk but pays only the outstanding amount',()=>{
 const {s,repeat}=completePrimaryForReturn(1,4,1);
 assert.equal(s.results[0].outcome,'stabilized');assert.equal(s.networkRisk,true);assert.equal(s.blackout,false);
 s.ask(repeat.id);s.send(repeat.id,0,1);s.tick(300);
 assert.equal(s.results[1].outcome,'resolved');assert.equal(s.results[1].cashDelta,0);assert.equal(s.results[1].trustDelta,0);
 assert.equal(s.cash,80);assert.equal(s.served,1);assert.equal(s.outcomes.resolved,1);
 assert.equal(s.networkRisk,false);assert.equal(s.blackoutNextShift,false);
});

test('clinic return can recover unpaid balance and trust without affecting the power network',()=>{
 const {s,repeat}=completePrimaryForReturn(1,0,1,false);
 assert.equal(s.results[0].outcome,'stabilized');
 s.ask(repeat.id);s.send(repeat.id,2,null);s.tick(300);
 assert.equal(s.results[1].outcome,'resolved');assert.equal(s.results[1].protection,90);
 assert.equal(s.results[1].cashDelta,100);assert.equal(s.results[1].trustDelta,7);
 assert.equal(s.cash,180);assert.equal(s.trust,50-7*4+10);assert.equal(s.served,1);assert.equal(s.outcomes.resolved,1);
 // The later primary station expired during the clinic correction. Repairing
 // the clinic must not clear the unrelated outage.
 assert.equal(s.calls[4].status,'missed');
 assert.equal(s.results[1].blackout,false);
 assert.equal(s.blackoutNextShift,true);
});

test('no repeat after successful operation or after all primary work closes',()=>{
 const a=fresh(1);a.ask(0);a.send(0,0,null);a.tick(300);assert.equal(a.calls.length,8);
 const b=fresh(2);b.tick(175);b.ask(7);b.send(7,0,null);b.tick(300);
 assert.equal(b.results[0].outcome,'stabilized');assert.equal(b.calls.length,8);
});

test('closing the primary shift dismisses an unstarted return but lets an active one finish',()=>{
 const ignored=completePrimaryForReturn(1,4,0);
 ignored.s.tick(208-ignored.s.time);
 assert.equal(ignored.s.finished,true);assert.equal(ignored.repeat.status,'missed');
 assert.ok(ignored.s.time<ignored.repeat.deadline);assert.equal(ignored.s.followups.skipped,1);
 const accepted=completePrimaryForReturn(1,4,0);
 const {s,repeat}=accepted;
 s.tick(190-s.time);s.ask(repeat.id);s.send(repeat.id,0,1);
 assert.ok(['drive','work'].includes(repeat.status));
 s.tick(208-s.time);
 assert.equal(s.finished,false);assert.equal(s.served,1);
 assert.ok(['drive','work'].includes(repeat.status));
 s.tick(300);assert.equal(s.finished,true);assert.equal(s.outcomes.resolved,1);assert.equal(s.blackout,false);
});

test('blackout does not add road travel to a crew already at the repeat location',()=>{
 const s=new Shift(1,50,0,true,initial().slice(0,3));
 s.staff[0].node='clinic';
 assert.equal(s.preview(0,0).seconds,0);
 assert.ok(s.preview(0,1).seconds>0);
});

test('P1.4 untreated primary station causes the same blackout on refusal or deadline in all shifts',()=>{
 for(const day of [1,2,3]){
  for(const mode of ['decline','miss']){
   const s=new Shift(day,50,200,false,initial().slice(0,3));
   const station=s.calls.find(c=>c.node==='southEast');
   const clinic=s.calls.find(c=>c.node==='clinic');
   const neutral=s.calls.find(c=>c.node!=='clinic'&&c.node!=='southEast');
   s.tick(station.start);
   const beforeClinic=s.preview(clinic.id,0).seconds, beforeNeutral=s.preview(neutral.id,0).seconds;
   assert.equal(s.blackout,false);
   if(mode==='miss'){
    s.tick(station.deadline-s.time-1);
    assert.equal(s.blackout,false);
    s.tick(1);
   }else{
    const trust=s.trust;
    s.decline(station.id);
    assert.equal(s.trust,trust-4);
   }
   assert.equal(station.status,mode==='miss'?'missed':'declined');
   assert.equal(s.blackout,true);
   assert.equal(s.blackoutNextShift,true);
   assert.equal(s.preview(clinic.id,0).seconds,beforeClinic+12);
   assert.equal(s.preview(neutral.id,0).seconds,beforeNeutral);
   assert.equal(s.results.length,0);
   assert.equal(s.served,0);
   assert.equal(s.calls.length,8);
   assert.equal(s.cash,200);
   assert.equal(s.log.filter(l=>l.startsWith(station.title+':')&&l.includes('отключение сети')).length,1);
   const trust=s.trust;s.decline(station.id);assert.equal(s.trust,trust);
   if(day<3){
    assert.equal(s.buyReserve(),true);
    assert.equal(s.blackout,true);
    assert.equal(s.blackoutNextShift,false);
    assert.equal(s.cash,0);
    const next=new Shift(day+1,s.trust,s.cash,s.blackoutNextShift,initial().slice(0,3));
    assert.equal(next.blackout,false);
   }else assert.equal(s.buyReserve(),false);
  }
 }
});

test('P1.4 a primary reset restores an inherited outage for this shift only',()=>{
 const s=new Shift(2,50,200,true,initial().slice(0,3));
 const station=s.calls.find(c=>c.node==='southEast');
 const clinic=s.calls.find(c=>c.node==='clinic');
 const before=s.preview(clinic.id,2).seconds;
 s.staff[0].chip=initial()[1];
 s.tick(station.start);s.ask(station.id);s.send(station.id,0,null);s.tick(300);
 assert.equal(s.results[0].protection,60);
 assert.equal(s.blackout,false);
 assert.equal(s.networkRisk,true);
 assert.equal(s.blackoutNextShift,true);
 assert.equal(s.preview(clinic.id,2).seconds,before-12);
 assert.equal(s.buyReserve(),true);
 assert.equal(s.blackoutNextShift,false);
});

test('P1.4 refusing a noncritical primary does not cut network power',()=>{
 const s=fresh(1);s.decline(0);
 assert.equal(s.blackout,false);assert.equal(s.networkRisk,false);assert.equal(s.blackoutNextShift,false);
 assert.equal(s.trust,46);assert.equal(s.served,0);
});

test('clinic readiness carries to the next shift and shortens only primary clinic deadlines',()=>{
 const chips=initial().slice(0,3);
 for(const day of [1,2,3]){
  const healthy=new Shift(day,50,0,false,chips), degraded=new Shift(day,50,0,false,chips,true);
  assert.equal(healthy.clinicDegraded,false);assert.equal(degraded.clinicInheritedDegraded,true);
  for(const c of healthy.calls){
   const other=degraded.calls[c.id];
   assert.equal(other.start,c.start);
   assert.equal(other.deadline,c.deadline-(c.node==='clinic'?12:0));
  }
  assert.ok(degraded.log.some(x=>x.includes('сокращены на 12 с')));
 }
 const previous=fresh(1);previous.decline(0);
 assert.equal(previous.clinicDegraded,true);assert.equal(previous.clinicInheritedDegraded,false);
 const next=new Shift(2,previous.trust,previous.cash,previous.blackoutNextShift,chips,previous.clinicDegraded);
 assert.equal(next.calls.find(c=>c.node==='clinic').deadline-next.calls.find(c=>c.node==='clinic').start,53);
 assert.equal(next.blackout,false);
});

test('clinic skip, reset and correction update readiness without extra rewards or station changes',()=>{
 for(const mode of ['decline','miss']){
  const s=fresh(1);if(mode==='decline')s.decline(0);else s.tick(65);
  assert.equal(s.clinicDegraded,true);assert.equal(s.blackout,false);assert.equal(s.cash,0);assert.equal(s.served,0);
  assert.ok(s.log.some(x=>x.includes('готовность клиники снижена')));
 }
 const {s,repeat}=completePrimaryForReturn(1,0,1,false);
 assert.equal(s.clinicDegraded,true);assert.equal(repeat.deadline-repeat.start,65);
 const skipped=completePrimaryForReturn(1,0,1,false);
 skipped.s.decline(skipped.repeat.id);assert.equal(skipped.s.clinicDegraded,true);
 s.ask(repeat.id);s.send(repeat.id,2,null);s.tick(300);
 assert.equal(s.clinicDegraded,false);assert.equal(s.clinicInheritedDegraded,false);
 assert.equal(s.results[1].outcome,'resolved');assert.equal(s.cash,180);assert.equal(s.served,1);
 assert.ok(s.log.some(x=>x.includes('готовность клиники восстановлена')));
 const inherited=new Shift(1,50,0,false,initial().slice(0,3),true);
 inherited.ask(0);inherited.send(0,0,null);inherited.tick(150);
 assert.equal(inherited.clinicDegraded,false);assert.equal(inherited.clinicInheritedDegraded,true);
 assert.equal(inherited.results[0].cashDelta,180);assert.equal(inherited.results[0].trustDelta,10);
});


test('clinic readiness can change feasibility of the same otherwise legal dispatch',()=>{
 const chips=initial().slice(0,3);
 const healthy=new Shift(2,100,0,false,chips), degraded=new Shift(2,100,0,false,chips,true);
 const id=healthy.calls.find(c=>c.node==='clinic').id;
 const eta=healthy.preview(id,0).seconds;
 const now=healthy.calls[id].deadline-eta-6;
 healthy.tick(now);degraded.tick(now);
 assert.equal(healthy.calls[id].status,'open');
 assert.equal(degraded.calls[id].status,'open');
 assert.equal(healthy.preview(id,0).seconds,degraded.preview(id,0).seconds);
 healthy.send(id,0,null);degraded.send(id,0,null);
 assert.equal(healthy.calls[id].status,'drive');
 assert.equal(degraded.calls[id].status,'open');
 assert.equal(degraded.staff[0].busy,null);
});


test('next briefing respects purchased network reserve without masking clinic degradation',()=>{
 const s=new Shift(1,100,200,false,initial().slice(0,3));
 s.decline(0);s.tick(s.calls[4].start);s.decline(4);
 const risk=shiftBriefing(2,s.blackoutNextShift,s.clinicDegraded);
 assert.equal(risk.blackoutTravelPenalty,12);
 assert.equal(risk.clinicArrivalWindow,53);
 assert.equal(s.buyReserve(),true);
 const buffered=shiftBriefing(2,s.blackoutNextShift,s.clinicDegraded);
 assert.equal(buffered.blackoutTravelPenalty,0);
 assert.equal(buffered.blackout,false);
 assert.equal(buffered.clinicArrivalWindow,53);
 assert.deepEqual(buffered.profileCounts,risk.profileCounts);
});
