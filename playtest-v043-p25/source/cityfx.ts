import Phaser from 'phaser'
import {traffic} from './roads'
type Pt=[number,number]
const sites:Record<string,Pt>={call:[142,317],result:[142,317],depot:[1086,370],ring:[456,128],hub:[504,392],dock:[836,637]}
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
function lengths(p:Pt[]){const d=[0];for(let i=1;i<p.length;i++)d.push(d[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return d}
function sample(p:Pt[],d:number[],f:number):[number,number,number]{if(p.length<2)return [p[0]?.[0]||0,p[0]?.[1]||0,0];const n=clamp(f,0,1)*d[d.length-1];let i=1;while(i<d.length-1&&d[i]<n)i++;const a=p[i-1],b=p[i],t=(n-d[i-1])/(d[i]-d[i-1]||1);return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,Math.atan2(b[1]-a[1],b[0]-a[0])]}
function line(g:Phaser.GameObjects.Graphics,p:Pt[],w:number,c:number,a:number){if(p.length<2)return;g.lineStyle(w,c,a).beginPath().moveTo(...p[0]);p.slice(1).forEach(q=>g.lineTo(...q));g.strokePath()}
function vehicle(g:Phaser.GameObjects.Graphics,x:number,y:number,a:number,size:number,crew:boolean,sim:number){
 const c=Math.cos(a),s=Math.sin(a),pt=(u:number,v:number)=>({x:x+(u*c-v*s)*size,y:y+(u*s+v*c)*size})
 const poly=(ps:number[][],color:number,alpha=1)=>g.fillStyle(color,alpha).fillPoints(ps.map(([u,v])=>pt(u,v)),true)
 poly([[6,-3],[24,-8],[24,8],[6,3]],0xffe7aa,.12);poly([[-8,-5],[7,-5],[10,-3],[10,3],[7,5],[-8,5]],0x07121d,.9)
 poly([[-7,-4],[5,-4],[8,-2],[8,2],[5,4],[-7,4]],crew?0xffc858:0x9ac2c9);poly([[-3,-3],[3,-3],[5,-2],[5,2],[3,3],[-3,3]],0x213b4a)
 for(const v of [-2.8,2.8]){const h=pt(7,v),t=pt(-7,v);g.fillStyle(0xfff1c4,.95).fillCircle(h.x,h.y,1.2*size);g.fillStyle(0xff625b,.9).fillCircle(t.x,t.y,size)}
 if(crew){g.lineStyle(2*size,0xffd477,.9).strokeCircle(x,y,14*size);g.fillStyle(0x071421,.96).fillCircle(x,y-21*size,8*size).lineStyle(1.5*size,0xffd477).strokeCircle(x,y-21*size,8*size);g.fillStyle(0xffe6a3).fillCircle(x,y-23*size,2*size).fillRoundedRect(x-3*size,y-20*size,6*size,4*size,2*size);g.fillStyle(0xffd675,.08+.04*Math.sin(sim*5)).fillCircle(x,y,18*size)}
}
export function drawCity(g:Phaser.GameObjects.Graphics,sim:number,scale:number,state:string,view:string,trip:Pt[],progress:number,car:Pt,follow:boolean){
 const px=1/Math.max(scale,.1),pulse=(Math.sin(sim*2)+1)/2
 for(const [x,y,r] of [[140,315,27],[491,355,31],[590,354,20],[957,283,18],[1084,383,22]]){g.fillStyle(0x5de3e2,.025+.025*pulse).fillCircle(x,y,r);g.lineStyle(1,0x8ff9eb,.18+.1*pulse).strokeCircle(x,y,r*.55+2*pulse)}
 for(const [x,y] of [[491,354],[588,352],[956,277]]){const b=Math.sin(sim*1.3+x)*2;g.lineStyle(1,0x8dfdf3,.3+.2*pulse).beginPath().moveTo(x-10,y+b).lineTo(x,y-5+b).lineTo(x+10,y+b).lineTo(x,y+5+b).closePath().strokePath()}
 for(let i=0;i<12;i++){const x=[300,620,1020][i%3]+i%4*3,t=(sim*.12+i*.23)%1,y=[275,284,293][i%3]-t*32;g.fillStyle(0xc6e8ed,(1-t)*.1).fillCircle(x+Math.sin(sim+i)*3,y,2+t*5)}
 for(let i=0;i<65;i++){const x=(i*173+37)%1344,y=(i*97+sim*85)%756;g.lineStyle(.7,0x9dd7e3,.13).lineBetween(x,y,x-2,y+7)}
 if(state!=='done'){g.fillStyle(0x030914,.68).fillPoints([{x:108,y:334},{x:170,y:338},{x:157,y:397},{x:90,y:399}],true);g.lineStyle(1,0xff8d63,.34).lineBetween(105,363,156,366)}
 const selected=sites[view];if(selected){g.lineStyle(2*px,0x8ef9e6,.8).strokeCircle(...selected,46);g.lineStyle(5*px,0x8ef9e6,.13).strokeCircle(...selected,50)}
 if(state==='wait')g.lineStyle(2*px,0xffa469,.8).strokeCircle(142,317,25+5*pulse)
 const rail:Pt[]=[[130,187],[286,189],[432,187],[510,175],[600,135],[680,80],[735,64],[1115,64],[1190,85]],rd=lengths(rail),train=sample(rail,rd,sim/40%1);vehicle(g,train[0],train[1],train[2],.65,false,sim)
 traffic.forEach((p,i)=>{if(p.length<2)return;const d=lengths(p);for(let j=0;j<3;j++){const v=sample(p,d,(sim/(42+i*8)+j/3+i*.13)%1);vehicle(g,v[0],v[1],v[2],.58,false,sim)}})
 if((view==='call'||state==='drive')&&trip.length>1){const d=lengths(trip),total=d[d.length-1],f=state==='drive'?clamp(progress,0,1):0,h=sample(trip,d,f),rest:Pt[]=[[h[0],h[1]]];for(let i=1;i<trip.length;i++)if(d[i]>f*total)rest.push(trip[i]);line(g,trip,6*px,0x07151e,.75);line(g,trip,2*px,0x8b9da1,.38);line(g,rest,6*px,0x17242b,.9);line(g,rest,3*px,0xffc961,.95)
 for(let n=Math.ceil(f*total/48)*48+12;n<total;n+=48){const [x,y,a]=sample(trip,d,n/total),c=Math.cos(a),s=Math.sin(a),k=4*px;g.lineStyle(1.5*px,0xfff3c5,.9).beginPath().moveTo(x-c*k-s*k,y-s*k+c*k).lineTo(x+c*k,y+s*k).lineTo(x-c*k+s*k,y-s*k-c*k).strokePath()}}
 const d=lengths(trip),direction=trip.length>1?sample(trip,d,clamp(progress,0,.9999))[2]:0;vehicle(g,car[0],car[1],direction,(follow?1.05:1.15)*px,true,sim)
}
