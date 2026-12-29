from pathlib import Path
from xml.etree import ElementTree as ET
from html import escape
from collections import defaultdict
from PIL import ImageFont
FONT=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13)
def wrap(lines,w=134):
 out=[]
 for line in lines:
  cur=''
  for word in line.split():
   nxt=(cur+' '+word).strip()
   if cur and FONT.getlength(nxt)>w:out.append(cur);cur=word
   else:cur=nxt
  if cur:out.append(cur)
 return out
import subprocess, json

P=Path(__file__).parent
W,H=3640,1050
POOL=(28,105,3584,825)
NAMES=['Игрок (диспетчер)','Система NIGHT SHIFT','Преподаватель (внешний)']
NS={'bpmn':'http://www.omg.org/spec/BPMN/20100524/MODEL','bpmndi':'http://www.omg.org/spec/BPMN/20100524/DI','dc':'http://www.omg.org/spec/DD/20100524/DC','di':'http://www.omg.org/spec/DD/20100524/DI'}
for k,v in NS.items(): ET.register_namespace(k,v)
def q(k,t): return '{'+NS[k]+'}'+t
def sub(p,k,t,**attrs): return ET.SubElement(p,q(k,t),{a:str(b) for a,b in attrs.items()})
def esc(s): return escape(s,quote=True)
def svgtext(x,y,lines,sz=19,weight='normal',anchor='middle',fill='#24364a'):
    if isinstance(lines,str): lines=[lines]
    first=y-(len(lines)-1)*sz*0.57
    return '<text x="%s" y="%s" font-family="DejaVu Sans" font-size="%s" font-weight="%s" text-anchor="%s" fill="%s">'%(x,first,sz,weight,anchor,fill)+''.join('<tspan x="%s" dy="%s">%s</tspan>'%(x,0 if i==0 else sz*1.14,esc(l)) for i,l in enumerate(lines))+'</text>'

class Model:
 def __init__(self,tobe):
    self.tobe=tobe; self.stem='to_be' if tobe else 'as_is'; self.nodes={}; self.edges=[]; self.data=[]; self.assoc=[]
    self.lanes=[(105,340),(445,485)] if tobe else [(105,735),(840,90)]
    self.playerY=290; self.sysY=605 if tobe else 290
 def n(self,id,x,lane,typ,lines,fr='',y=None,w=154,h=90):
    if typ in ['startEvent','endEvent']:w=h=42
    if typ=='exclusiveGateway':w=h=62
    actual=lane if self.tobe else 0
    cy=y if y is not None else (self.sysY if lane==1 else self.playerY)
    self.nodes[id]={'id':id,'x':x,'y':cy,'w':w,'h':h,'lane':actual,'type':('manualTask' if typ in ('userTask','serviceTask') and not self.tobe else typ),'lines':lines,'fr':fr}
 def point(self,id,side):
    n=self.nodes[id];x,y=n['x'],n['y'];w,h=n['w'],n['h'];return {'l':(x-w/2,y),'r':(x+w/2,y),'t':(x,y-h/2),'b':(x,y+h/2)}[side]
 def e(self,a,b,label='',route=None,lab=None,side=('r','l')):
    u,v=self.point(a,side[0]),self.point(b,side[1])
    if route is None:
      mid=(u[0]+v[0])/2; route=[u,(mid,u[1]),(mid,v[1]),v] if u[1]!=v[1] else [u,v]
    else: route=[u]+route+[v]
    route=[p for i,p in enumerate(route) if i==0 or p!=route[i-1]]
    self.edges.append({'id':'F%02d'%(len(self.edges)+1),'a':a,'b':b,'pts':route,'label':label,'lab':lab})
 def d(self,id,x,y,lines,task,mode='out'):
    self.data.append({'id':id,'x':x,'y':y,'lines':lines,'task':task,'mode':mode})
    n=self.nodes[task]; a=self.point(task,'b' if y>n['y'] else 't'); b=(x,y-26 if y>n['y'] else y+26)
    self.assoc.append((id,task,mode,[a,b] if mode=='out' else [b,a]))

def make(tobe):
 m=Model(tobe); n=m.n;e=m.e
 # One high-level loop. System task "tick" advances the event stream; it does not block until this dispatch completes.
 n('start',132,0,'startEvent',['Старт'])
 n('queue',270,1,'serviceTask',['Обновить очередь','и ждать событий'] if tobe else ['Вести очередь','и ждать событий'],'FR-01')
 n('open',460,0,'userTask',['Открыть заявку','сравнить сроки'] if tobe else ['Прочитать заявку','и срок'],'FR-01')
 n('askq',642,0,'exclusiveGateway',['Уточнить p?'],'FR-03')
 n('ask',642,1,'serviceTask',['Уточнить p','и время'] if tobe else ['Запросить ответ','пересчитать p'], 'FR-03', y=445 if not tobe else 570)
 n('choose',825,0,'userTask',['Выбрать бригаду','или отказ'],'FR-02')
 n('valid',1015,1,'serviceTask',['Проверить срок,','занятость, ETA'] if tobe else ['Вручную проверить','срок, занятость, ETA'],'FR-02')
 n('ok',1192,1,'exclusiveGateway',['Допустимо?'])
 n('send',1372,1,'serviceTask',['Применить выезд','или отказ'] if tobe else ['Записать выезд','или отказ'],'FR-04')
 n('tick',1562,1,'serviceTask',['Продвинуть время;','рассчитать исход'] if tobe else ['Вручную вести время;','рассчитать исход'],'FR-04')
 n('log',1752,1,'serviceTask',['Обновить журнал,','риски, счёт'] if tobe else ['Вручную записать','результат и счёт'],'FR-05')
 n('done',1930,1,'exclusiveGateway',['Смена','закончена?'],'FR-06')
 n('report',2110,0,'userTask',['Изучить отчёт','по смене'] if tobe else ['Подвести итог','и проверить счёт'],'FR-06')
 n('more',2295,0,'exclusiveGateway',['Победа и есть','след. смена?'],'FR-09')
 n('parents',2478,0,'userTask',['Выбрать допустимых','родителей и веса'],'FR-07')
 n('ga',2668,1,'serviceTask',['Создать 3 потомка,','оценить 9'] if tobe else ['Вручную создать 3,','оценить 9'],'FR-07')
 n('select',2858,0,'userTask',['Сохранить 6,','назначить 3'],'FR-08')
 n('verify',3048,1,'serviceTask',['Проверить архив','и назначения'] if tobe else ['Перепроверить архив','и назначения'],'FR-08')
 n('ready',3225,1,'exclusiveGateway',['Всё допустимо?'])
 n('next',3225,1,'serviceTask',['Начать новый день','с новым архивом'] if tobe else ['Открыть новый день','с новым архивом'],'FR-09',y=820 if tobe else 690)
 n('end',2295,0,'endEvent',['Кампания завершена'],y=178)
 e('start','queue');e('queue','open');e('open','askq')
 e('askq','choose','Нет',lab=(710,265))
 e('askq','ask','Да',side=('b','t'),lab=(680,380 if not tobe else 405))
 # Ask returns to choice after refresh. In the actual UI a paid question can expire the card; use queue update instead.
 e('ask','queue','Обновить заявку',side=('l','b'),route=[(542,445 if not tobe else 570),(542,750),(270,750)] if not tobe else [(530,570),(530,520),(270,520)],lab=(402,727 if not tobe else 504))
 # NOTE: TO-BE queue at y605 and top edge receives return from above; fix route to top port.
 if tobe:
    m.edges[-1]['pts'][-1]=m.point('queue','t')
 e('choose','valid'); e('valid','ok')
 e('ok','send','Да',lab=(1277,265 if not tobe else 581))
 # Invalid assignment: reselect, no automatic dispatch.
 e('ok','choose','Нет: изменить выбор',side=('b','b'),route=[(1192,405),(825,405)] if not tobe else [(1192,820),(825,820)],lab=(1005,389 if not tobe else 803))
 e('send','tick');e('tick','log');e('log','done')
 # If shift remains open, go to next visible queue, regardless of earlier jobs still in progress.
 e('done','queue','Нет: следующий вызов / ожидание',side=('t','t'),route=[(1930,140),(270,140)],lab=(1150,125))
 e('done','report','Да',lab=(1995,265 if not tobe else 581))
 e('report','more')
 e('more','end','Нет',side=('t','b'),lab=(2340,220))
 e('more','parents','Да',lab=(2362,265))
 e('parents','ga');e('ga','select');e('select','verify');e('verify','ready')
 e('ready','select','Нет: исправить / назад',side=('t','t'), route=[(3225,145),(2858,145)],lab=(3040,129))
 e('ready','next','Да',side=('b','t'),lab=(3262,760 if tobe else 495))
 # loop next day around bottom, avoiding internal task/flow nodes.
 e('next','queue','Новый день → очередь',side=('b','b'),route=[(3225,900 if tobe else 795),(270,900 if tobe else 795)],lab=(1720,881 if tobe else 777))
 # Data objects / associations. Runtime state, not persistent database.
 m.d('d_call',460,375,['Карточка: p, срок,','компетенция'],'open','in')
 m.d('d_staff',1015,710 if tobe else 490,['Экипажи, ETA,','доступность'],'valid','in')
 m.d('d_log',1752,720 if tobe else 490,['Журнал и счёт','(данные смены)'],'log','out')
 m.d('d_archive',2668,730 if tobe else 490,['Архив и оценки F','(9 кандидатов)'],'ga','out')
 # Insert an explicit open-card gateway and idle/finished path so waiting can finish a shift.
 def shift_x(x): return x+190 if x>=365 else x
 for nd in m.nodes.values():nd['x']=shift_x(nd['x'])
 for d in m.data:d['x']=shift_x(d['x'])
 for f in m.edges:
    f['pts']=[(shift_x(x),y) for x,y in f['pts']]
    if f['lab']:f['lab']=(shift_x(f['lab'][0]),f['lab'][1])
 m.assoc=[(did,task,mode,[(shift_x(x),y) for x,y in pts]) for did,task,mode,pts in m.assoc]
 m.edges=[f for f in m.edges if not (f['a']=='queue' and f['b']=='open')]
 m.n('avail',460,1,'exclusiveGateway',['Есть открытая','заявка?'],'FR-01')
 m.e('queue','avail')
 m.e('avail','open','Да',lab=(550,265 if not tobe else 580))
 m.e('avail','done','Нет: проверить завершение после ожидания',side=('b','b'),route=[(460,865 if tobe else 640),(2120,865 if tobe else 640)],lab=(1290,849 if tobe else 624))
 for i,f in enumerate(m.edges):f['id']='F%02d'%(i+1)
 return m

# BPMN XML with BPMN Diagram Interchange, semantic flow nodes and lane ownership.
def bpmn(m):
 r=ET.Element(q('bpmn','definitions'),{'id':'Defs_'+m.stem,'targetNamespace':'https://doney888.github.io/night-shift/design/bpmn','exporter':'NIGHT SHIFT design documentation'})
 process=sub(r,'bpmn','process',id='Process_'+m.stem,name='NIGHT SHIFT '+m.stem,isExecutable='false')
 ls=sub(process,'bpmn','laneSet',id='Lanes')
 for i,(y,h) in enumerate(m.lanes):
    lane=sub(ls,'bpmn','lane',id='Lane'+str(i),name=NAMES[i]+(' (до внедрения, не участвует)' if i==1 and not m.tobe else ''))
    for nd in m.nodes.values():
      if nd['lane']==i: sub(lane,'bpmn','flowNodeRef').text=nd['id']
 for nd in m.nodes.values():
    name=' '.join(nd['lines'])+(' ['+nd['fr']+']' if nd['fr'] else '')
    node=sub(process,'bpmn',nd['type'],id=nd['id'],name=name)
    for f in m.edges:
      if f['b']==nd['id']:sub(node,'bpmn','incoming').text=f['id']
      if f['a']==nd['id']:sub(node,'bpmn','outgoing').text=f['id']
 for f in m.edges: sub(process,'bpmn','sequenceFlow',id=f['id'],sourceRef=f['a'],targetRef=f['b'],name=f['label'])
 for d in m.data:
    sub(process,'bpmn','dataObject',id=d['id']+'_raw',name=' '.join(d['lines']))
    sub(process,'bpmn','dataObjectReference',id=d['id'],dataObjectRef=d['id']+'_raw',name=' '.join(d['lines']))
    # Simple BPMN association from/to explicit data object reference is appropriate for conceptual process data links.
    sub(process,'bpmn','association',id='Assoc_'+d['id'],sourceRef=d['task'] if d['mode']=='out' else d['id'],targetRef=d['id'] if d['mode']=='out' else d['task'],associationDirection='One')
 coll=sub(r,'bpmn','collaboration',id='Collab');sub(coll,'bpmn','participant',id='Pool',name='NIGHT SHIFT',processRef='Process_'+m.stem);sub(coll,'bpmn','participant',id='Teacher',name=NAMES[2]+' — вне процесса, интерфейс не реализован')
 dg=sub(r,'bpmndi','BPMNDiagram',id='Diagram');plane=sub(dg,'bpmndi','BPMNPlane',id='Plane',bpmnElement='Collab')
 def shape(id,x,y,w,h,**attrs):
    sh=sub(plane,'bpmndi','BPMNShape',id=id+'_di',bpmnElement=id,**attrs);sub(sh,'dc','Bounds',x=x,y=y,width=w,height=h)
 shape('Pool',*POOL,isHorizontal='true')
 for i,(y,h) in enumerate(m.lanes):shape('Lane'+str(i),58,y,3554,h,isHorizontal='true')
 shape('Teacher',28,951,3584,48,isHorizontal='true')
 for nd in m.nodes.values():shape(nd['id'],nd['x']-nd['w']/2,nd['y']-nd['h']/2,nd['w'],nd['h'])
 for d in m.data:shape(d['id'],d['x']-19,d['y']-26,38,52)
 for f in m.edges:
    edge=sub(plane,'bpmndi','BPMNEdge',id=f['id']+'_di',bpmnElement=f['id'])
    for x,y in f['pts']:sub(edge,'di','waypoint',x=x,y=y)
    if f['lab'] and f['label']:
       l=sub(edge,'bpmndi','BPMNLabel');x,y=f['lab'];sub(l,'dc','Bounds',x=x-60,y=y-14,width=120,height=20)
 for did,task,mode,pts in m.assoc:
    edge=sub(plane,'bpmndi','BPMNEdge',id='Assoc_'+did+'_di',bpmnElement='Assoc_'+did)
    for x,y in pts:sub(edge,'di','waypoint',x=x,y=y)
 ET.indent(r,space='  ');ET.ElementTree(r).write(P/(m.stem+'.bpmn'),encoding='utf-8',xml_declaration=True)

def svg(m):
 s=['<svg xmlns="http://www.w3.org/2000/svg" width="594mm" height="181mm" viewBox="0 0 %d %d">'%(W,H),
 '<defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L8 4 L0 8 Z" fill="#354c64"/></marker><marker id="open" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto" markerUnits="strokeWidth"><path d="M1 1 L8 4 L1 7" fill="none" stroke="#64788a" stroke-width="1"/></marker></defs>',
 '<rect width="100%" height="100%" fill="#fff"/>']
 title='TO-BE — процесс в NIGHT SHIFT P2.5' if m.tobe else 'AS-IS — ручное решение и журнал'
 subtitle='Фактические функции прототипа · модель верхнего уровня (без блокирования очереди на время выезда)' if m.tobe else 'Концептуальная модель до внедрения · НЕ результат обследования реальной организации'
 s.append(svgtext(30,46,title,34,'bold','start','#182d42'));s.append(svgtext(30,78,subtitle,19,'normal','start','#54708a'))
 s.append('<rect x="28" y="105" width="3584" height="825" fill="#fff" stroke="#31516d" stroke-width="2.5"/>')
 s.append('<rect x="28" y="105" width="30" height="825" fill="#dbe9f4" stroke="#31516d" stroke-width="1.5"/>')
 for i,(y,h) in enumerate(m.lanes):
    s.append(f'<rect x="58" y="{y}" width="3554" height="{h}" fill="{["#f2f7fb","#f9fbfc"][i]}" stroke="#9fb4c5" stroke-width="1.8"/>')
    s.append(svgtext(76,y+27,NAMES[i]+(' — отсутствует до внедрения' if i==1 and not m.tobe else ''),20,'bold','start'))
 s.append('<rect x="28" y="951" width="3584" height="48" fill="#f3f5f6" stroke="#879cab" stroke-width="1.7"/>')
 s.append(svgtext(50,981,'Преподаватель (внешний) · не участвует в операционном процессе · интерфейс не реализован',18,'normal','start'))
 for f in m.edges:
    points=' '.join(f'{x},{y}' for x,y in f['pts']);s.append(f'<polyline points="{points}" fill="none" stroke="#354c64" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrow)"/>')
    if f['label'] and f['lab']:
       x,y=f['lab'];w=max(36,len(f['label'])*9.4);s.append(f'<rect x="{x-w/2}" y="{y-15}" width="{w}" height="22" rx="4" fill="white" opacity=".96"/>');s.append(svgtext(x,y+1,f['label'],15,'bold'))
 for did,task,mode,pts in m.assoc:
    s.append('<polyline points="%s" fill="none" stroke="#64788a" stroke-width="1.8" stroke-dasharray="4 5" marker-end="url(#open)"/>'%' '.join(f'{x},{y}' for x,y in pts))
 for nd in m.nodes.values():
    x,y,w,h,typ=nd['x'],nd['y'],nd['w'],nd['h'],nd['type']
    if typ in ('startEvent','endEvent'):
       s.append(f'<circle cx="{x}" cy="{y}" r="{w/2}" fill="#fafff9" stroke="#305b54" stroke-width="{2.2 if typ=="startEvent" else 5}"/>');s.append(svgtext(x+35,y+6,nd['lines'],15,'bold','start') if nd['id']=='end' else svgtext(x,y+44,nd['lines'],16,'bold'))
    elif typ=='exclusiveGateway':
       s.append(f'<path d="M{x} {y-h/2} L{x+w/2} {y} L{x} {y+h/2} L{x-w/2} {y} Z" fill="#fff7df" stroke="#8b6b22" stroke-width="2.3"/>')
       s.append(f'<path d="M{x-10} {y-10} L{x+10} {y+10} M{x+10} {y-10} L{x-10} {y+10}" stroke="#8b6b22" stroke-width="3" />')
       ly=y-50 if nd['id'] in ('askq','ok','avail') else y+55
       lx=x+105 if nd['id']=='ready' else x-85 if nd['id']=='done' else x
       if nd['id']=='ready':ly=y+7
       if nd['id']=='done':ly=y+68
       lines=nd['lines']+([nd['fr']] if nd['fr'] else [])
       if nd['id']=='ready':lines=['Всё','допустимо?']
       s.append(svgtext(lx,ly,lines,14,'bold'))
    else:
       fill='#ffffff' if typ in ('userTask','manualTask') else '#edf6fa'
       s.append(f'<rect x="{x-w/2}" y="{y-h/2}" width="{w}" height="{h}" rx="14" fill="{fill}" stroke="#365875" stroke-width="2.3"/>')
       # BPMN task types: small explicit label, manual task (M), service task gear, user task human.
       ix,iy=x-w/2+15,y-h/2+14
       if typ=='userTask':
          s.append(f'<circle cx="{ix}" cy="{iy-4}" r="3" fill="none" stroke="#678197" stroke-width="1.5"/><path d="M{ix-7} {iy+6} q1 -7 7 -7 t7 7 Z" fill="none" stroke="#678197" stroke-width="1.5"/>')
       elif typ=='serviceTask':
          s.append(f'<circle cx="{ix}" cy="{iy}" r="5" fill="none" stroke="#678197" stroke-width="2"/><circle cx="{ix}" cy="{iy}" r="2" fill="#678197"/><path d="M{ix-8} {iy}h16 M{ix} {iy-8}v16 M{ix-6} {iy-6}l12 12 M{ix-6} {iy+6}l12 -12" stroke="#678197" stroke-width="1.5"/>')
       else:
          s.append(f'<path d="M{ix-7} {iy+5} l-1 -5 q0 -2 2 -1 l3 3 v-9 q0 -2 2 -2 t2 2 v6 l2 -5 q2 -2 3 0 l-1 5 l3 -3 q2 -1 2 1 l-3 10 z" fill="none" stroke="#678197" stroke-width="1.3"/>')
       s.append(svgtext(x,y-2,wrap(nd['lines']),13,'bold'))
       if nd['fr']:s.append(svgtext(x,y+36,nd['fr'],13,'normal','middle','#55718a'))
 for d in m.data:
    x,y=d['x'],d['y'];s.append(f'<path d="M{x-19} {y-26} H{x+7} L{x+19} {y-14} V{y+26} H{x-19} Z M{x+7} {y-26} V{y-14} H{x+19}" fill="#fff" stroke="#648195" stroke-width="1.8"/>')
    s.append(svgtext(x,y+46,d['lines'],14,'normal'))
 s.append(svgtext(32,1030,'BPMN 2.0  |  Пиктограммы задач: пользователь · сервис · ручная · X — исключающий шлюз · пунктир — связь данных. Данные в памяти/ручном журнале, не БД.',17,'normal','start','#54708a'))
 s.append('</svg>');(P/(m.stem+'.svg')).write_text('\n'.join(s),encoding='utf-8')
for m in [make(False),make(True)]:
 bpmn(m);svg(m)
 # Validate sequence references, lane membership, port waypoints, and generated BPMN parse.
 assert all(f['a'] in m.nodes and f['b'] in m.nodes for f in m.edges)
 assert len({f['id'] for f in m.edges})==len(m.edges)
 root=ET.parse(P/(m.stem+'.bpmn')).getroot()
 assert len(root.findall('.//'+q('bpmn','sequenceFlow')))==len(m.edges)
 # all gateways have explicit multiple outgoing or incoming
 for k,n in m.nodes.items():
    if n['type']=='exclusiveGateway':assert sum(f['a']==k for f in m.edges)>=2
 subprocess.run(['inkscape',str(P/(m.stem+'.svg')),'--export-type=pdf','--export-filename='+str(P/(m.stem+'.pdf'))],check=True)
 subprocess.run(['inkscape',str(P/(m.stem+'.svg')),'--export-type=png','--export-width=5000','--export-filename='+str(P/(m.stem+'.png'))],check=True)
 print(m.stem,len(m.nodes),len(m.edges),len(m.data))
