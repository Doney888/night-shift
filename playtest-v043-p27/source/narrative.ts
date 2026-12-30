// Atmosphere is a read-only projection of public game state. Radio phrases
// never inspect hidden causes or change the clock, dispatch, or outcomes.
import type {Shift} from './engine'

type CallStatus = Shift['calls'][number]['status']
type Tone = 'crew'|'alert'|'result'|'brief'
type Line = {speaker: string; detail: string; tone: Tone}
type ShiftRecord = {day:number; served:number; resolved:number; stabilized:number; unresolved:number; unprocessed:number; lost:boolean}
const names = ['Антон','Павел','Вера'] as const
const voices = [
  {dispatch:'Принял адрес. Выезжаю.', arrival:'Я на месте. Начинаю работу.', resolved:'Проверил. Работает, причину устранили.', stabilized:'Работает пока. Причину ещё не убрали.', unresolved:'Не получилось. Объект не в норме.'},
  {dispatch:'Адрес получил. В эфире.', arrival:'На месте, приступаю.', resolved:'Причина устранена. Снова свободен.', stabilized:'Временно стабильно. Закрывать вопрос рано.', unresolved:'На объекте проблема осталась. Доклад принят?'},
  {dispatch:'Приняла адрес. Я в пути.', arrival:'Добралась. Приступаю.', resolved:'Проверка пройдена. Работа восстановлена.', stabilized:'На время помогло. Нужен полноценный ремонт.', unresolved:'Заканчиваю выезд, но проблема осталась.'},
]
const shiftLine = (day:number,s:Shift):Line => day===1
  ? {speaker:names[0], detail:'На базе все трое. Начинаем дежурство.',tone:'brief'}
  : day===2
    ? {speaker:names[2], detail:s.clinicInheritedDegraded?'Клиника вступает в смену со сниженной готовностью. Будьте на связи.':'Клиника вступает в смену в штатном режиме. Я на связи.',tone:'brief'}
    : {speaker:names[1], detail:'Финальная смена первого этапа: больше заявок требуют специалиста защиты. Учитывайте чипы, состав и очередь. Западный берег в нашем секторе.',tone:'brief'}

/** A quiet, single-pulse signal rather than music. Audio always starts off;
 * browser audio initialization requires the player's explicit toggle. */
class RadioSignal {
  private ctx: AudioContext|null=null
  enabled=false
  async toggle(){
    if(this.enabled){this.enabled=false;return false}
    const Audio = globalThis.AudioContext
    if(!Audio)return false
    this.enabled=true
    try { this.ctx??=new Audio();await this.ctx.resume();return this.enabled }
    catch { this.enabled=false;return false }
  }
  play(tone:Tone){
    const c=this.ctx
    if(!this.enabled||!c||c.state!=='running'||tone==='crew'||tone==='brief')return
    try{
      const o=c.createOscillator(),g=c.createGain(),now=c.currentTime
      o.type='triangle';o.frequency.value=tone==='alert'?510:365
      g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(.035,now+.009)
      g.gain.exponentialRampToValueAtTime(.001,now+.075);g.gain.linearRampToValueAtTime(0,now+.09)
      o.connect(g);g.connect(c.destination);o.start(now);o.stop(now+.095)
      o.onended=()=>{o.disconnect();g.disconnect()}
    }catch{/* Audio is not a condition of play. */}
  }
}

export class DispatchAtmosphere {
  private shift:Shift|null=null
  private states=new Map<number,CallStatus>()
  private crew=new Map<number,number>()
  private resultCount=0
  private records=new Map<number,ShiftRecord>()
  private signal=new RadioSignal()
  private line:HTMLElement|null=null
  private toggle:HTMLButtonElement|null=null
  private lastText=''
  attach(){
    this.line=document.getElementById('radio-line')
    this.toggle=document.getElementById('radio-sound') as HTMLButtonElement|null
    if(this.toggle)this.toggle.onclick=async()=>{
      await this.signal.toggle()
      if(!this.toggle)return
      this.toggle.setAttribute('aria-pressed',String(this.signal.enabled))
      this.toggle.textContent=this.signal.enabled?'Звук вкл.':'Звук выкл.'
      this.toggle.title=this.signal.enabled?'Выключить звуковые сигналы':'Включить звуковые сигналы'
    }
  }
  private draw(line:Line){
    if(!this.line)return
    const text=line.speaker+' · «'+line.detail+'»'
    if(text===this.lastText)return
    this.lastText=text;this.line.dataset.tone=line.tone
    const speaker=this.line.querySelector('b'),detail=this.line.querySelector('span')
    if(speaker)speaker.textContent=line.speaker
    if(detail)detail.textContent='«'+line.detail+'»'
    this.line.title=text
    this.signal.play(line.tone)
  }
  dispatched(callId:number,lead:number,place:string){
    this.crew.set(callId,lead)
    const person=this.shift?.staff[lead];if(person)this.draw({speaker:person.name, detail:place+': '+voices[person.roleId].dispatch,tone:'crew'})
  }
  observe(day:number,s:Shift|null){
    if(!s)return
    if(s!==this.shift){
      this.shift=s;this.states=new Map(s.calls.map(c=>[c.id,c.status]))
      this.crew.clear();this.resultCount=s.results.length
      this.draw(shiftLine(day,s))
    }else{
      // Compare only public state from consecutive screen renders. At most one
      // radio line per render; completed operations take priority over new arrivals.
      let arrival:Line|undefined, incoming:Line|undefined, skipped:Line|undefined
      for(const c of s.calls){
        const previous=this.states.get(c.id)
        if(previous===c.status)continue
        this.states.set(c.id,c.status)
        if(c.status==='work'){
          const lead=this.crew.get(c.id)??s.staff.findIndex(x=>x.busy===c.id)
          const person=s.staff[lead];if(person)arrival={speaker:person.name,detail:c.place+': '+voices[person.roleId].arrival,tone:'crew'}
        }
        if(c.status==='open')incoming={speaker:'Эфир',detail:c.parentId!==undefined?c.place+': повторный сигнал.':c.place+': новый вызов.',tone:'alert'}
        if(c.status==='missed'&&c.parentId===undefined)skipped={speaker:'Эфир',detail:c.place+': окно прибытия закрыто, выезд не начат.',tone:'alert'}
      }
      const recent=s.results.length>this.resultCount?s.results.at(-1):undefined
      this.resultCount=s.results.length
      let result:Line|undefined
      if(recent){
        const person=s.staff[recent.leader],place=s.calls[recent.id]?.place??'Объект'
        if(person)result={speaker:person.name,detail:place+': '+voices[person.roleId][recent.outcome],tone:'result'}
      }
      const next=result??skipped??arrival??incoming
      if(next)this.draw(next)
    }
    if(s.finished){
      const o=s.outcomes
      this.records.set(day,{day,served:s.served,resolved:o.resolved,stabilized:o.stabilized,unresolved:o.unresolved,unprocessed:o.unprocessed,lost:s.lost})
    }
  }
  report(day:number,s:Shift){
    const end=s.lost||day===3
    // Do not claim that a victory means all incidents were fully resolved.
    const note=s.lost?'Дежурство не зачтено. Канал закрыт.'
      :day<3?(s.clinicDegraded?'Вера: «Передайте в лабораторию и состояние клиники. Нам ещё туда возвращаться».':'Антон: «Смена закрыта. Теперь проверим чипы».')
      :'Павел: «Первый этап завершён. Закрываю канал».'
    if(!end)return '<div class="radio-report"><small>КОНЕЦ ЭФИРА</small><p>'+note+'</p></div>'
    const shifts=[...this.records.values()].sort((a,b)=>a.day-b.day)
    const served=shifts.reduce((v,r)=>v+r.served,0)
    const fixed=shifts.reduce((v,r)=>v+r.resolved,0)
    const stable=shifts.reduce((v,r)=>v+r.stabilized,0)
    const open=shifts.reduce((v,r)=>v+r.unresolved,0)
    const missed=shifts.reduce((v,r)=>v+r.unprocessed,0)
    // An early defeat may end with future or in-flight calls; leave them separate.
    const noOutcome=8*shifts.length-fixed-stable-open-missed
    const metrics=[['resolved',fixed,'Причина устранена'],['stabilized',stable,'Временная мера'],['unresolved',open,'Причина осталась'],['unprocessed',missed,'Пропуск / отказ'],['pending',Math.max(0,noOutcome),'Без итога'],['notplayed',24-8*shifts.length,'Вне сыгранных смен']] as const
    const rows=shifts.map(r=>'<div class="campaign-shift"><b>0'+r.day+' · '+(r.lost?'Не зачтена':'Завершена')+'</b><span>'+r.served+'/8 обслужено<br>'+r.resolved+' устранено · '+r.stabilized+' временно<br>'+r.unresolved+' не устранено · '+r.unprocessed+' пропуск / отказ</span></div>').join('')
    return '<div class="radio-report campaign-report"><small>КАМПАНИЯ / СВОДКА</small><p>'+note+'</p><div class="campaign-count"><b>'+served+' / 24</b><span>обслужено<br>смен пройдено: '+shifts.filter(r=>!r.lost).length+'/3</span></div><div class="campaign-bar" aria-hidden="true">'+metrics.filter(([,v])=>v>0).map(([k,v])=>'<i data-outcome="'+k+'" style="flex:'+v+'"></i>').join('')+'</div><ul class="campaign-metrics">'+metrics.filter(([k,v])=>!['pending','notplayed'].includes(k)||v>0).map(([k,v,label])=>'<li data-outcome="'+k+'"><span>'+label+'</span><b>'+v+'</b></li>').join('')+'</ul><div class="campaign-shifts">'+rows+'</div><div class="campaign-finances">Доверие: <b>'+Math.round(s.trust)+'</b> · Средства: <b>$'+Math.round(s.cash)+'</b></div></div>'
  }
}
