import test from 'node:test';
import assert from 'node:assert/strict';
import {DispatchAtmosphere} from './narrative.ts';
import {Shift} from './engine.ts';
import {initial} from './lab.ts';

function night(day){return new Shift(day,50,0,false,initial().slice(0,3));}

test('campaign recap uses one terminal snapshot per shift, including a real corrective dispatch',()=>{
 const atmosphere=new DispatchAtmosphere(),s=night(1);
 atmosphere.observe(1,s);
 // Actual engine repeat: weak isolation at the station, then successful corrective operation.
 const id=4;s.tick(s.calls[id].start);s.ask(id);s.send(id,0,null);
 while(!s.results.some(r=>r.id===id)&&!s.finished)s.tick(1);
 const repeat=s.calls.find(c=>c.parentId===id);assert.ok(repeat);
 s.ask(repeat.id);s.send(repeat.id,0,1);s.tick(300);
 assert.equal(s.results.length,2);assert.equal(s.served,1);
 assert.deepEqual(s.outcomes,{resolved:1,stabilized:0,unresolved:0,unprocessed:7});
 atmosphere.observe(1,s);atmosphere.observe(1,s);
 const report=atmosphere.report(1,s);
 assert.match(report,/<b>1 \/ 24<\/b>/);
 assert.match(report,/data-outcome="resolved"><span>[^<]+<\/span><b>1<\/b>/);
 assert.match(report,/data-outcome="unprocessed"><span>[^<]+<\/span><b>7<\/b>/);
 assert.match(report,/data-outcome="notplayed"><span>[^<]+<\/span><b>16<\/b>/);
 assert.equal((report.match(/class="campaign-shift"/g)||[]).length,1);
});
test('unfinished calls during trust exhaustion are not counted as missed or resolved',()=>{
 const atmosphere=new DispatchAtmosphere(),s=new Shift(1,1,0,false,initial().slice(0,3));
 atmosphere.observe(1,s);s.decline(0);assert.equal(s.lost,true);
 atmosphere.observe(1,s);const report=atmosphere.report(1,s);
 assert.match(report,/data-outcome="unprocessed"><span>[^<]+<\/span><b>1<\/b>/);
 assert.match(report,/data-outcome="pending"><span>[^<]+<\/span><b>7<\/b>/);
 assert.match(report,/data-outcome="notplayed"><span>[^<]+<\/span><b>16<\/b>/);
 assert.match(report,/<b>0 \/ 24<\/b>/);
});
