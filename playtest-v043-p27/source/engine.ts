import { route, nodes } from './roads.ts';
import { operationDuration, solve, type Chip } from './lab.ts';

export type RoleId = 0|1|2;
export const roleNames = ['инженер','защита','медик'] as const;
type Staff = {name:string;role:string;roleId:RoleId;node:string;busy:number|null;chip:Chip};
export type StaffSpec = {name:string;roleId:RoleId};
export const initialStaff:readonly StaffSpec[]=[{name:'Антон',roleId:0},{name:'Павел',roleId:1},{name:'Вера',roleId:2}];
export const contractors:readonly StaffSpec[]=[{name:'Леонид',roleId:0},{name:'Максим',roleId:1},{name:'Ника',roleId:2}];
export function staffRoster(contractRole:RoleId|null=null):readonly StaffSpec[] {
 if(contractRole===null)return initialStaff;
 const recruit=contractors.find(x=>x.roleId===contractRole);if(!recruit)throw new Error('Неизвестный профиль сотрудника');
 return [...initialStaff,recruit];
}
type Point = [number, number];
type Status = 'future'|'open'|'drive'|'work'|'done'|'missed'|'declined';
type Call = { id:number; title:string; place:string; node:string; text:string; question:string; answer:string; asked:boolean; p:number; profile:RoleId; start:number; deadline:number; status:Status; parentId?:number };
type DebriefSnapshot = {dispatchAt:number;arrivalAt:number;deadline:number;finishAt:number;openedAt:number;requiredProfile:RoleId;profileMatch:boolean;genes:Chip['g'];leaderName:string;crew:StaffSpec[]};
type Job = { leader:number; team:number[]; chip:Chip; paths:Point[][]; arrivals:number[]; departure:number; finish:number; result:ReturnType<typeof solve>; attack:boolean; debrief:DebriefSnapshot };
type Availability = { phase:'free'|'drive'|'work'; arrivalSeconds:number; freeMinSeconds:number; freeMaxSeconds:number };
export type ObjectOutcome = 'resolved'|'stabilized'|'unresolved';
export const outcomeLabel:Record<ObjectOutcome,string>={resolved:'Устранено',stabilized:'Временно стабилизировано',unresolved:'Не устранено'};
type OperationResult = {
 id:number; title:string; p:number; cost:number; diagnosisScore:number; resetScore:number;
 action:string; protocol:string; cause:'атака'|'локальный сбой'; heat:number; cooling:number; hot:boolean;
 seconds:number; protection:number; trustDelta:number; team:number[]; leader:number; chipId:string;
 cashDelta:number; blackout:boolean; outcome:ObjectOutcome; networkRisk:boolean;
 debrief:DebriefSnapshot;
};
const stories: [string,string,string,string,string,string,number,number,boolean,RoleId][] = [
 ['Погасли мониторы','Клиника','clinic','В реанимации погасли мониторы, я считаю пульс вручную.','Вся клиника без связи?','Только западное крыло. На этаж ниже всё работает.',.6,.8,false,2],
 ['Искры на рельсах','Восточный узел','east','Поезд стоит, под панелью искрит.','Есть следы постороннего доступа?','На экране чужая команда блокировки.',.55,.25,true,0],
 ['Дрожь импланта','Жилая башня','northEast','После замены батареи рука не слушается.','Сбой у соседей тоже?','Нет, только у меня.',.55,.8,false,2],
 ['Чужой сигнал','Северное кольцо','northRing','Двери подъезда сами закрываются.','Кто управляет замками?','На панели появляется неизвестный оператор.',.5,.2,true,1],
 ['Тёмная подстанция','Подстанция','southEast','Огни на линии гаснут один за другим.','Защита станции отвечает?','Журнал показывает подозрительные команды, но причина пока не ясна.',.6,.56,true,0],
 ['Пульс у площади','Площадь','plaza','Человек потерял сознание возле остановки.','Имплант подаёт сигнал?','Датчик показывает сбой питания.',.55,.75,false,2],
 ['Застрявший шлюз','Северные ворота','gate','Грузовой шлюз перекрыл путь скорой.','Панель повреждена?','Мотор перегрелся после скачка.',.6,.8,false,0],
 ['Взлом на рынке','Южный рынок','southMarket','Терминалы списывают деньги без покупателей.','Все терминалы одинаково себя ведут?','Да, на каждом одна чужая сессия.',.5,.2,true,1],
 ['Сбой протеза','Северный квартал','northHarbor','Рабочий не может остановить протез.','Был ли удар?','Да, контакт разошёлся после падения.',.55,.8,false,2],
 ['Ложные пропуска','Южные ворота','southGate','Пропуска открывают ворота без владельцев.','Есть записи входа?','В системе появился неизвестный ключ.',.55,.25,true,1],
 ['Холодильник вакцин','Клиника','clinic','Хранилище нагревается, резерв молчит.','Свет есть?','Да, перегорел контроллер холодильника.',.6,.85,false,0],
 ['Окно без сигнала','Северо-запад','northWest','В доме пропала телеметрия пациентов.','Соседний дом на связи?','Да, только наш маршрутизатор молчит.',.55,.75,false,2],
 ['Перехват светофора','Восточный узел','east','На перекрёстке одновременно зелёный.','Кто менял программу?','Обнаружена удалённая сессия.',.5,.2,true,1],
 ['Насос остановился','Южный рынок','southMarket','Рынок затапливает из-за остановки насоса.','Мотор цел?','Заклинил подшипник.',.6,.85,false,0],
 ['Приступ в толпе','Площадь','plaza','У пассажира сбоит кардиомодуль.','Есть ли травма?','Нет, он недавно заменил батарею.',.55,.75,false,2],
 ['Узел под нагрузкой','Подстанция','southEast','Защита сети отключает квартал.','Журнал чист?','Нет, кто-то отправил команды извне.',.45,.2,true,0],
 ['Сорванный маршрут','Северное кольцо','northRing','Автобусы получают чужие маршруты.','Диспетчер менял расписание?','Нет, в системе неизвестный пользователь.',.5,.2,true,1],
 ['Ожог разъёма','Западный берег','gate','Погрузчик обесточен, водитель ранен.','Проводка повреждена?','Разъём оплавился после короткого замыкания.',.55,.8,false,2],
 ['Слепые камеры','Северный квартал','northHarbor','Камеры показывают вчерашнюю запись.','Есть внешнее подключение?','Да, обнаружен чужой сеанс.',.5,.2,true,1],
 ['Ночной диализ','Клиника','clinic','Аппарат остановился во время процедуры.','Резерв питания включился?','Да, неисправен сам аппарат.',.6,.8,false,2],
 ['Отказ лифта','Северо-восток','northEast','Пассажиры застряли между этажами.','Двигатель работает?','Нет, сработала тепловая защита.',.55,.8,false,0],
 ['Подмена оплаты','Южные ворота','southGate','Терминал требует повторную оплату.','Кто-то вошёл в настройки?','Да, виден чужой вход.',.5,.2,true,1],
 ['Перегрузка линии','Подстанция','southEast','Сеть снова теряет напряжение.','На пульте посторонние команды?','Есть подозрительные команды, но причина пока не ясна.',.6,.56,true,0],
 ['Последний рейс','Площадь','plaza','Пассажиру стало плохо на остановке.','Его имплант отвечает?','Да, но датчик питания сообщает ошибку.',.55,.75,false,2],
];
const times=[0,18,37,57,78,99,121,143];
const reserveCost=200;
const primaryCount=times.length;
const arrivalWindow=65;
const infrastructurePenalty=12;
export type ShiftBriefing = {day:number; primaryCount:number; profileCounts:[number,number,number]; arrivalWindow:number; clinicArrivalWindow:number; clinicDegraded:boolean; blackout:boolean; blackoutTravelPenalty:number; minStartGap:number; maxStartGap:number};
export function shiftBriefing(day:number, blackout:boolean=false, clinicDegraded:boolean=false):ShiftBriefing {
 if(!Number.isInteger(day)||day<1||day>3)throw new Error('Нужен день 1–3');
 const profileCounts:[number,number,number]=[0,0,0];
 for(const story of stories.slice((day-1)*primaryCount,day*primaryCount))profileCounts[story[9]]++;
 const gaps=times.slice(1).map((time,i)=>time-times[i]);
 return {day,primaryCount,profileCounts,arrivalWindow,clinicArrivalWindow:arrivalWindow-(clinicDegraded?infrastructurePenalty:0),clinicDegraded,blackout,blackoutTravelPenalty:blackout?infrastructurePenalty:0,minStartGap:Math.min(...gaps),maxStartGap:Math.max(...gaps)};
}
const length=(p:Point[])=>p.slice(1).reduce((n,q,i)=>n+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
function point(p:Point[], f:number):Point { let d=length(p)*Math.min(1,Math.max(0,f)); for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],n=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d<=n)return [a[0]+(b[0]-a[0])*d/n,a[1]+(b[1]-a[1])*d/n];d-=n}return [...p[p.length-1]]; }
export class Shift {
 time=0; trust:number; cash:number; blackout:boolean; served=0; finished=false; lost=false;
 private pendingReserve=false;
 private residualNetworkRisk=false;
 private currentClinicDegraded:boolean;
 readonly clinicInheritedDegraded:boolean;
 calls:Call[]; staff:Staff[]; log:string[]=[];
 results:OperationResult[]=[];
 private jobs=new Map<number,Job>(); private causes:boolean[]; private refined:number[]; private readonly day:number;
 constructor(day:number,trust:number,cash:number,blackout:boolean,chips:Chip[],clinicDegraded:boolean=false,contractRole:RoleId|null=null) {
  const roster=staffRoster(contractRole);
  if(!Number.isInteger(day)||day<1||day>3||(contractRole!==null&&(day===1||new Set(chips.map(c=>c.id)).size!==4))||chips.length!==roster.length) throw new Error(contractRole===null?'Нужны день 1–3 и три чипа':'Контракт возможен в смену 2 или 3 и требует четыре чипа');
  this.day=day; this.trust=trust; this.cash=cash; this.blackout=blackout;
  this.clinicInheritedDegraded=clinicDegraded; this.currentClinicDegraded=clinicDegraded;
  const data=stories.slice((day-1)*8,day*8);this.causes=data.map(x=>x[8]);this.refined=data.map(x=>x[7]);
  this.calls=data.map((x,id)=>({id,title:x[0],place:x[1],node:x[2],text:x[3],question:x[4],answer:x[5],p:x[6],profile:x[9],asked:false,start:times[id],deadline:times[id]+arrivalWindow-(clinicDegraded&&x[2]==='clinic'?infrastructurePenalty:0),status:id===0?'open':'future'}));
  this.staff=roster.map(({name,roleId},i)=>({name,role:roleNames[roleId],roleId,node:'depot',busy:null,chip:chips[i]}));
  this.log.push(`Смена ${day}: доверие ${trust}, средства ${cash} $.`); if(clinicDegraded)this.log.push('Клиника: резерв безопасности исчерпан; сроки прибытия на первичные вызовы клиники сокращены на 12 с.'); if(trust<=0){this.finished=true;this.lost=true;this.log.push('Поражение: доверие исчерпано.');}
 }
 // Team entries are staff indices; profile entries are role IDs.
 hasRole(team:readonly number[],roleId:RoleId):boolean {return team.some(i=>this.staff[i]?.roleId===roleId);}
 get shiftNumber(){return this.day;}
 get clinicDegraded(){return this.currentClinicDegraded;}
 get reservePurchased(){return this.pendingReserve;}
 get networkRisk(){return this.residualNetworkRisk;}
 get canBuyReserve(){return this.day<3&&(this.blackout||this.networkRisk)&&!this.pendingReserve&&this.cash>=reserveCost;}
 get blackoutNextShift(){return (this.blackout||this.networkRisk)&&!this.pendingReserve;}
 get outcomes(){
  const latest=new Map<number,OperationResult>();
  for(const r of this.results)latest.set(this.calls[r.id].parentId??r.id,r);
  const values=[...latest.values()];
  return {resolved:values.filter(r=>r.outcome==='resolved').length,
   stabilized:values.filter(r=>r.outcome==='stabilized').length,
   unresolved:values.filter(r=>r.outcome==='unresolved').length,
   unprocessed:this.calls.slice(0,primaryCount).filter(c=>c.status==='missed'||c.status==='declined').length};
 }
 get followups(){
  const calls=this.calls.filter(c=>c.parentId!==undefined);
  return {offered:calls.length,completed:calls.filter(c=>c.status==='done').length,
   resolved:this.results.filter(r=>this.calls[r.id].parentId!==undefined&&r.outcome==='resolved').length,
   skipped:calls.filter(c=>c.status==='missed'||c.status==='declined').length};
 }
 buyReserve(){
  if(!this.canBuyReserve)return false;
  this.cash-=reserveCost;
  this.pendingReserve=true;
  this.log.push(`Резерв питания: −$${reserveCost}. К следующей смене питание клиники и депо обеспечено.`);
  return true;
 }
 preview(id:number,person:number):{path:Point[];seconds:number} { const c=this.calls[id],s=this.staff[person];if(!c||!s)throw new Error('Неизвестный вызов или сотрудник');const path=route(s.node,c.node);return {path,seconds:Math.ceil(length(path)/32)+(this.blackout&&s.node!==c.node&&(c.node==='clinic'||c.node==='depot')?infrastructurePenalty:0)}; }
 position(person:number):Point { const s=this.staff[person];if(!s)throw new Error('Неизвестный сотрудник');if(s.busy!==null){const j=this.jobs.get(s.busy);if(j){const i=j.team.indexOf(person),duration=j.arrivals[i]-j.departure;return point(j.paths[i],duration?((this.time-j.departure)/duration):1)}}return [...nodes[s.node]]; }
 availability(person:number):Availability {
  const staff=this.staff[person];
  if(!staff)throw new Error('Неизвестный сотрудник');
  const job=staff.busy===null?undefined:this.jobs.get(staff.busy);
  if(!job || staff.busy===null)return {phase:'free',arrivalSeconds:0,freeMinSeconds:0,freeMaxSeconds:0};

  const call=this.calls[staff.busy];
  if(call.status==='work'){
   const remaining=Math.ceil(job.finish-this.time);
   return {phase:'work',arrivalSeconds:0,freeMinSeconds:remaining,freeMaxSeconds:remaining};
  }
  const arrivalSeconds=Math.ceil(Math.max(...job.arrivals)-this.time);
  const profile=this.hasRole(job.team,call.profile);
  const reset=operationDuration(job.chip,call.p,false,profile).seconds;
  const diagnose=operationDuration(job.chip,call.p,true,profile).seconds;
  return {phase:'drive',arrivalSeconds,freeMinSeconds:arrivalSeconds+reset,freeMaxSeconds:arrivalSeconds+diagnose};
 }
 questionCost(id:number):number {return this.day===1&&(id===0||id===1)?0:4;}
 ask(id:number) {
  const call=this.calls[id];
  if(!call||call.status!=='open'||call.asked||this.finished)return;
  this.tick(this.questionCost(id));
  if(call.status!=='open'||this.finished)return;
  call.asked=true;
  call.p=this.refined[id];
  this.log.push(`${call.title}: уточнение — ${call.answer} p=${call.p.toFixed(2)}.`);
 }
 // Infrastructure consequences depend on the condition of the object, not on
 // whether a dispatch was made. A declined/expired primary is untreated.
 private updateStation(call:Call,outcome:ObjectOutcome){
  if(call.node!=='southEast')return;
  this.blackout=outcome==='unresolved';
  this.residualNetworkRisk=outcome==='stabilized';
 }
 private updateClinic(call:Call,outcome:ObjectOutcome){
  if(call.node!=='clinic')return;
  const degraded=outcome!=='resolved';
  if(degraded!==this.currentClinicDegraded){
   this.currentClinicDegraded=degraded;
   this.log.push(`${call.title}: готовность клиники ${degraded?'снижена':'восстановлена'}.`);
  }
 }
 private skip(call:Call,status:'missed'|'declined'){
  call.status=status;
  const repeat=call.parentId!==undefined;
  if(!repeat){
   this.trust-=4;
   this.updateStation(call,'unresolved');
   this.updateClinic(call,'unresolved');
  }
  const reason=repeat?(status==='declined'?'повторный выезд отклонён, прежний риск принят':'окно повторного выезда истекло, прежний риск сохраняется'):(status==='declined'?'отказ, доверие −4':'срок истёк, доверие −4');
  this.log.push(`${call.title}: ${reason}.`);
  if(!repeat&&call.node==='southEast')this.log.push(`${call.title}: подстанция осталась без вмешательства, отключение сети. Новые выезды к клинике и депо +12 с.`);
 }
 decline(id:number) {const c=this.calls[id];if(!c||c.status!=='open'||this.finished)return;this.skip(c,'declined');this.check();}
 send(id:number,leader:number,partner:number|null) {const c=this.calls[id];const team=partner===null?[leader]:[leader,partner];if(this.finished||!c||c.status!=='open'||new Set(team).size!==team.length||team.some(i=>!Number.isInteger(i)||!this.staff[i]||this.staff[i].busy!==null))return;
  const previews=team.map(i=>this.preview(id,i));const arrivals=previews.map(x=>this.time+x.seconds);if(Math.max(...arrivals)>c.deadline)return;
  const chip=this.staff[leader].chip;
  const result=solve(chip,c.p,this.causes[id],this.hasRole(team,1),this.hasRole(team,c.profile));
  const arrivalAt=Math.max(...arrivals);
  const debrief:DebriefSnapshot={dispatchAt:this.time,arrivalAt,deadline:c.deadline,finishAt:arrivalAt+result.seconds,openedAt:c.start,requiredProfile:c.profile,profileMatch:this.hasRole(team,c.profile),genes:[...chip.g],leaderName:this.staff[leader].name,crew:team.map(i=>({name:this.staff[i].name,roleId:this.staff[i].roleId}))};
  const job:Job={leader,team,chip,paths:previews.map(x=>x.path),arrivals,departure:this.time,finish:Math.max(...arrivals)+result.seconds,result,attack:this.causes[id],debrief};this.jobs.set(id,job);for(const i of team)this.staff[i].busy=id;c.status='drive';this.log.push(`${c.title}: отправлены ${team.map(i=>this.staff[i].name).join(' и ')}, последнее прибытие через ${Math.ceil(Math.max(...arrivals)-this.time)} с.`);this.tick(0);
 }
 tick(seconds:number) {if(this.finished||!Number.isFinite(seconds)||seconds<0)return;const end=this.time+seconds;
  while(!this.finished){let next=end;for(const c of this.calls){if(c.status==='future'&&c.start>this.time)next=Math.min(next,c.start);if(c.status==='open'&&c.deadline>=this.time)next=Math.min(next,c.deadline);const j=this.jobs.get(c.id);if(j&&c.status==='drive')next=Math.min(next,Math.max(...j.arrivals));if(j&&c.status==='work')next=Math.min(next,j.finish)}this.time=next;
   for(const c of this.calls){if(c.status==='future'&&c.start<=this.time){c.status='open';this.log.push(`${c.title}: новый вызов, прибытие до ${c.deadline} с.`)}
    if(c.status==='open'&&c.deadline<=this.time){this.skip(c,'missed');if(this.trust<=0)break;}
    const j=this.jobs.get(c.id);if(j&&c.status==='drive'&&Math.max(...j.arrivals)<=this.time){c.status='work';for(const i of j.team)this.staff[i].node=c.node;this.log.push(`${c.title}: бригада прибыла, начаты работы.`)}
    if(j&&c.status==='work'&&j.finish<=this.time){this.complete(c,j);if(this.trust<=0)break;}
   }this.check();if(this.finished||this.time>=end)break;
  }
 }
 private complete(call:Call,job:Job){
  const {result,chip,team,leader,attack}=job;
  let {cashDelta,trustDelta}=result.protection<60?{cashDelta:0,trustDelta:-4}
   :result.protection>=90?{cashDelta:180,trustDelta:10}
   :{cashDelta:80,trustDelta:3};
  const blackout=call.node==='southEast'&&result.protection<60;
  const outcome:ObjectOutcome=result.protocol==='Сброс'?'stabilized':
   (!attack&&result.protocol==='Калибровка')||(attack&&result.protocol==='Изоляция'&&result.protection>=65)?'resolved':'unresolved';
  // A reset restores service but leaves the hostile session in the power controller.
  // Between shifts it can cut the shared supply unless the reserve has been deployed.
  const networkRisk=call.node==='southEast'&&attack&&outcome==='stabilized';
  const repeat=call.parentId!==undefined;
  // A return is corrective work, not a second paid incident.
  if(repeat){
   const original=this.results.find(r=>r.id===call.parentId)!;
   cashDelta=outcome==='resolved'?Math.max(0,cashDelta-original.cashDelta):0;
   trustDelta=outcome==='resolved'?Math.max(0,trustDelta-original.trustDelta):0;
  }
  const feedback:OperationResult={
   id:call.id,title:call.title,p:call.p,cost:chip.g[0],diagnosisScore:result.score,resetScore:60,
   action:result.action,protocol:result.protocol,cause:attack?'атака':'локальный сбой',
   heat:result.heat,cooling:chip.g[2],hot:result.hot,seconds:result.seconds,protection:result.protection,
   trustDelta,team:[...team],leader,chipId:chip.id,cashDelta,blackout,outcome,networkRisk,
   debrief:job.debrief,
  };
  call.status='done';
  if(!repeat)this.served++;
  for(const person of team){
   this.staff[person].node=call.node;
   this.staff[person].busy=null;
  }
  this.cash+=feedback.cashDelta;
  this.trust+=trustDelta;
  // The same state transition applies to primary and corrective work:
  // a reset restores current power temporarily, a repair clears future risk.
  // Earlier reserve purchases are not refunded.
  this.updateStation(call,outcome);
  this.updateClinic(call,outcome);
  this.results.push(feedback);
  const trustText=trustDelta<0?`−${-trustDelta}`:trustDelta>0?`+${trustDelta}`:'0';
  this.log.push(`${call.title}: причина — ${feedback.cause}, p=${feedback.p.toFixed(2)}. Беллман: диагностика ${feedback.diagnosisScore.toFixed(1)} балла (стоимость чипа ${feedback.cost}), сброс ${feedback.resetScore} баллов → ${feedback.action}, ${feedback.protocol}. Чип ${feedback.chipId}, работа ${Math.round(feedback.seconds)} с, нагрев ${feedback.heat} / охлаждение ${feedback.cooling}${feedback.hot?' (перегрев)':''}, защита ${feedback.protection}%; +${feedback.cashDelta} $, доверие ${trustText}${blackout?', отключение сети':''}.`);
  this.log.push(`${call.title}: состояние объекта — ${outcomeLabel[outcome]}.${networkRisk?' Чужая сессия осталась в контроллере.'+(this.day<3?' Без резерва сеть отключится к следующей смене (клиника и депо).':' Риск сохраняется после финальной смены.'):''}`);
  this.jobs.delete(call.id);
  if(!repeat&&outcome!=='resolved')this.offerFollowup(call,attack);
 }
 private offerFollowup(parent:Call,attack:boolean){
  if(this.trust<=0||!['southEast','clinic'].includes(parent.node))return;
  // No new optional work after the primary shift has already ended.
  const active=this.calls.slice(0,primaryCount).some(c=>c.status==='future'||(c.status==='open'&&c.deadline>this.time)||(['drive','work'].includes(c.status)&&(this.jobs.get(c.id)?.finish??0)>this.time));
  if(!active)return;
  const station=parent.node==='southEast';
  const id=this.calls.length;
  // Fresh symptom information, not a new random cause. The residual fault or
  // hostile session remains; evidence cannot distinguish it from a new fault.
  this.causes[id]=attack;this.refined[id]=station?.56:.8;
  const title=`Повтор: ${parent.title}`;
  this.calls.push({id,parentId:parent.id,title,place:parent.place,node:parent.node,
   text:station?'Контроллер снова нестабилен. Нужно устранить оставшуюся причину, пока окно смены не закрылось.':'Система клиники вновь подаёт сигнал сбоя. Временная мера не устранила причину.',
   question:station?'Что показывает контроллер?':'Что именно отказало снова?',
   answer:station?'Сессия и сбои контроллера остаются в журнале; пока неясно, что вызвало новый сигнал.':'Повторяется ошибка того же оборудования; остальные узлы работают.',
   p:station?.5:.6,profile:parent.profile,asked:false,start:this.time,deadline:this.time+arrivalWindow,status:'open'});
  this.log.push(`${title}: повторный сигнал после ${parent.title}. Выезд необязателен; прибытие до ${this.calls[id].deadline} с. Зачёт основной заявки не изменится.`);
 }
 private check(){if(this.trust<=0){this.lost=true;this.finished=true;this.log.push('Поражение: доверие исчерпано.');return}const terminal=(c:Call)=>['done','missed','declined'].includes(c.status);
  if(this.calls.slice(0,primaryCount).every(terminal)){
   for(const c of this.calls.slice(primaryCount)){
    if(c.status==='open'){c.status='missed';this.log.push(`${c.title}: смена закрывается, повторный выезд не начат; прежний риск сохраняется.`);}
   }
  }
  if(this.calls.every(terminal)){this.finished=true;this.lost=this.served<5;this.log.push(`Отчёт: обслужено ${this.served}/8 (устранено ${this.outcomes.resolved}, временно стабилизировано ${this.outcomes.stabilized}, не устранено ${this.outcomes.unresolved}), повторные выезды ${this.followups.completed}/${this.followups.offered}, доверие ${this.trust}, средства ${this.cash} $. ${this.lost?'Смена провалена.':'Смена завершена.'}`)}}
}



