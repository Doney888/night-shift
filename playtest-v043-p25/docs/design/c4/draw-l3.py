"""Generate the manually laid-out SVG for C4 component view."""
from pathlib import Path
from xml.sax.saxutils import escape
W,H=1600,970
parts=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs><marker id="arrow" markerWidth="9" markerHeight="7" refX="8" refY="3.5" orient="auto"><path d="M0 0 L9 3.5 L0 7Z" fill="#536575"/></marker></defs><rect width="100%" height="100%" fill="white"/>']
def label(x,y,lines, size=17, fill='#162A3C', align='middle',bold=False):
    a=lines.split('\n') if isinstance(lines,str) else lines
    parts.append(f'<text x="{x}" y="{y}" text-anchor="{align}" font-family="DejaVu Sans" font-size="{size}" fill="{fill}" font-weight="{700 if bold else 400}">')
    for i,line in enumerate(a):parts.append(f'<tspan x="{x}" dy="{0 if i==0 else size*1.25}">{escape(line)}</tspan>')
    parts.append('</text>')
def node(x,y,w,h,title,lines,person=False,primary=False):
    fill='#154D76' if person else '#DBEAF3' if primary else '#E9F1F7'
    fg='white' if person else '#162A3C'
    parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{fill}" stroke="#245581" stroke-width="2"/>')
    label(x+w/2,y+26,title,20,fg,bold=True)
    label(x+w/2,y+52,lines,16,fg)
def edge(points):
    d='M '+' L '.join(f'{x} {y}' for x,y in points)
    parts.append(f'<path d="{d}" fill="none" stroke="#536575" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrow)"/>')
def relation(x,y,w,lines):
    a=lines.split('\n')
    parts.append(f'<rect x="{x-w/2}" y="{y-15}" width="{w}" height="{len(a)*18+4}" fill="white" rx="3"/>')
    label(x,y,a,14,'#273C49')
label(800,35,'C4 · Уровень 3. Компоненты клиентского приложения P2.5',29,bold=True)
label(800,66,'Связи внутри одного браузерного процесса: вызовы функций и объекты TypeScript/JavaScript',17)
parts.append('<rect x="22" y="188" width="1556" height="756" rx="18" fill="none" stroke="#245581" stroke-width="2.5" stroke-dasharray="9 7"/>')
# Boundary title at top left, clear of the incoming arrow.
label(38,211,'Клиентское веб-приложение [Container: HTML / JS bundle]',16,align='start',bold=True)
# All connections drawn first, then component boxes and relation labels.
edge([(800,142),(800,229)])
edge([(590,270),(54,270),(54,810),(300,810)])       # main → roads
edge([(1010,270),(1546,270),(1546,810),(1280,810)]) # main → lab
edge([(640,345),(225,463)])                         # main → cityfx
edge([(740,345),(600,463)])                         # main → engine
edge([(860,345),(1000,463)])                        # main → labui
edge([(960,345),(1375,463)])                        # main → narrative
edge([(225,586),(380,749)])                         # cityfx → roads
edge([(560,586),(530,749)])                         # engine → roads
edge([(680,586),(955,749)])                         # engine → lab
edge([(1060,586),(1140,749)])                       # labui → lab
node(640,86,320,56,'Игрок / преподаватель',[],person=True)
# Person role marker positioned inside bottom area.
label(800,132,'[Person]',14,'white')
node(590,229,420,116,'main.ts',['[Component: UI и координация]','DOM, Phaser, события, таймер','архив и назначения, переход смен','FR-01–06, FR-09'],primary=True)
node(70,463,310,123,'cityfx.ts',['[Component: карта]','Графическое оформление,','маршруты и городские эффекты','FR-01–02'])
node(410,463,380,123,'engine.ts — Shift',['[Component: симуляция]','Заявки, экипажи, сроки, p,','исходы, журнал, экономика','FR-01–06, FR-09'])
node(820,463,360,123,'labUI.ts',['[Component: UI лаборатории]','Родители, веса, отбор шести,','назначение трёх чипов','FR-07–08'])
node(1210,463,320,123,'narrative.ts',['[Component: атмосфера]','Радио, реплики, звуковые','сигналы, сводка кампании','FR-05–06'])
node(300,749,340,126,'roads.ts',['[Component: маршрутная сеть]','nodes, route(), traffic','FR-02'])
node(850,749,430,126,'lab.ts',['[Component: математическое ядро]','solve(), operationDuration(),','offspringDetails(), gradeChip(), labTrials()','FR-02, FR-04, FR-07'])
relation(800,164,300,'клики / клавиши, экран [DOM / браузер]')
relation(310,252,385,'nodes: фокус карты, мини-карта [JS]')
relation(1280,252,460,'initial, solve, operationDuration [JS: предпросмотр]')
relation(412,395,300,'drawCity(состояние карты)\n[JS / Phaser]')
relation(635,419,270,'send, ask, preview, tick,\nрезультаты и новый Shift [JS]')
relation(977,397,300,'openLab(архив, слоты, ...)\ncallback: новый архив/ID [JS]')
relation(1227,419,250,'attach, observe, report,\ndispatched [JS]')
relation(230,664,280,'traffic [JS: графические маршруты]')
relation(635,664,250,'route, nodes [JS: путь и ETA]')
relation(804,704,290,'solve, operationDuration\n[JS: протокол и время]')
relation(1198,664,350,'offspringDetails, labTrials,\ngradeChip, solve [JS]')
label(800,920,'Все компоненты выполняются в JS bundle; серверных вызовов между ними нет.',15,'#354452')
parts.append('</svg>')
Path('c4-l3-components.svg').write_text(''.join(parts))
