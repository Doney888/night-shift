import {Shift,staffRoster, type RoleId} from './engine.ts';
import type {Chip} from './lab.ts';

export const CONTRACT_FEE=600; // Reserved for later stages.
export const FIRST_STAGE_HIRING_ENABLED=false;
export function quoteContract(day:number,cash:number,used:boolean,role:RoleId|null){
 if(!Number.isInteger(day)||day<1||day>=3||!Number.isFinite(cash)||cash<0)return null;
 const fee=role===null?0:CONTRACT_FEE;
 if(role!==null&&(!FIRST_STAGE_HIRING_ENABLED||![0,1,2].includes(role)||used||cash<fee))return null;
 return {fee,remaining:cash-fee};
}
const validChip=(chip:Chip)=>!!chip&&typeof chip.id==='string'&&chip.id.length>0&&Array.isArray(chip.g)&&chip.g.length===4&&chip.g.every((g,i)=>Number.isInteger(g)&&g>=(i===0?5:0)&&g<=(i===0?12:3));
export function prepareTransition(previous:Shift,used:boolean,role:RoleId|null,archive:Chip[],ids:string[]){
 if(!previous.finished||previous.lost)return null;
 const quote=quoteContract(previous.shiftNumber,previous.cash,used,role);
 if(!quote)return null;
 const count=staffRoster(role).length;
 if(!Array.isArray(archive)||archive.length!==6||!archive.every(validChip)||new Set(archive.map(c=>c.id)).size!==6||!Array.isArray(ids)||ids.length!==count||new Set(ids).size!==count||!ids.every(id=>archive.some(c=>c.id===id)))return null;
 const nextArchive=archive.map(c=>({id:c.id,g:[...c.g] as Chip['g']}));
 const nextIds=ids.slice();
 const next=new Shift(previous.shiftNumber+1,previous.trust,quote.remaining,previous.blackoutNextShift,nextIds.map(id=>nextArchive.find(c=>c.id===id)!),previous.clinicDegraded,role);
 if(role!==null)next.log.push(`Контракт на одну смену: ${next.staff[3].name} · −$${quote.fee}.`);
 return {next,archive:nextArchive,ids:nextIds,used:used||role!==null};
}
