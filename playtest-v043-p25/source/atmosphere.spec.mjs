import fs from 'node:fs';
import {test, expect} from '@playwright/test';
import {build} from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

let url, dir;
test.beforeAll(async()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'night-shift-atmosphere-'));
  // Accelerate the game's existing clock only in this test build.
  const source=fs.readFileSync('main.ts','utf8');
  const accelerated=source.replace('Math.min(delta,100)/1000','Math.min(delta,100)/1000*6');
  if(source===accelerated)throw new Error('Test acceleration anchor changed');
  const {outputFiles}=await build({stdin:{contents:accelerated,resolveDir:process.cwd(),sourcefile:'main.ts',loader:'ts'},bundle:true,write:false,define:{CITY:JSON.stringify('data:image/webp;base64,'+fs.readFileSync('ns-city.webp').toString('base64'))}});
  const html=fs.readFileSync('index.template','utf8').replace('/*GAME*/',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
  const file=path.join(dir,'game.html');fs.writeFileSync(file,html);url=pathToFileURL(file).href;
});
test.afterAll(()=>{if(dir)fs.rmSync(dir,{recursive:true,force:true});});

test('radio starts muted and reflects actual chosen crew without predicting a cause',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:1280,height:720});await page.goto(url);
  await expect(page.locator('#radio-sound')).toHaveAttribute('aria-pressed','false');
  await page.locator('#radio-sound').click();
  await expect(page.locator('#radio-sound')).toHaveAttribute('aria-pressed','true');
  await page.locator('#radio-sound').click();
  await expect(page.locator('#radio-sound')).toHaveAttribute('aria-pressed','false');
  await page.locator('#start').click();
  await expect(page.locator('#radio-line')).toContainText('Антон');
  await page.locator('#radio-sound').focus();await page.keyboard.press('Space');
  await expect(page.locator('#radio-sound')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#status')).not.toContainText('ПАУЗА');
  await page.locator('#radio-sound').click();
  await page.locator('#call-0').click();
  await page.locator('#leader-2').click();
  await expect(page.locator('#radio-line')).not.toContainText('Вера');
  await expect(page.locator('#radio-line')).not.toContainText(/атака|локальный сбой/);
  await expect(page.locator('#send')).toBeEnabled();
  await page.locator('#send').click();
  await expect(page.locator('#radio-line')).toContainText('Вера');
  await expect(page.locator('#radio-line')).toContainText('Приняла адрес');
  await expect(page.locator('#radio-line')).not.toContainText(/атака|локальный сбой/);
  const radio=await page.locator('#radio-shell').boundingBox(),footer=await page.locator('footer').boundingBox();
  expect(radio.y+radio.height).toBeLessThanOrEqual(footer.y+1);
  expect(errors).toEqual([]);
});

async function dispatch(page){
 return page.evaluate(()=>{
  const button=id=>document.getElementById(id);
  for (const id of [...document.querySelectorAll('[data-call]')].map(call=>call.id)){
   button(id).click();if(!button('send'))continue;
   button('ask')?.click();if(!button('send'))continue;
   const opts=[];
   for(const {id} of [...document.querySelectorAll('button[id^="leader-"]:enabled')]){
    button(id).click();if(button('send').disabled)continue;
    const eta=Number(document.querySelector('aside').innerText.match(/Путь ведущего:\s*(\d+)\s*с/)?.[1]);
    if(Number.isFinite(eta))opts.push({id,eta,profile:button(id).textContent.includes(document.querySelector('.call-competence').textContent)});
   }
   opts.sort((a,b)=>a.eta-b.eta||Number(b.profile)-Number(a.profile));
   if(opts.length){button(opts[0].id).click();button('send').click()}else button('close').click();
  }
  return Boolean(button('laboratory')||button('restart'));
 });
}
async function laboratory(page){
 await page.locator('#laboratory').click();
 await expect(page.locator('#radio-shell')).toBeHidden();
 const values=await page.locator('#nsLabParentA option').evaluateAll(options=>options.map(o=>o.value).filter(Boolean));
 await page.locator('#nsLabParentA').selectOption(values[0]);await page.locator('#nsLabParentB').selectOption(values[1]);
 await page.locator('#nsLabNext').click();await page.locator('#nsLabNext').click();
 await expect(page.locator('#nsLabSave')).toBeEnabled();await page.locator('#nsLabSave').click();
 await expect(page.locator('#radio-shell')).toBeVisible();
}

test('campaign recap aggregates actual shift reports, not repeat dispatches',async({page})=>{
 test.setTimeout(240000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('#start').click();
 let totals=[0,0,0,0,0];
 for(let day=1;day<=3;day++){
  await page.locator('[data-speed="4"]').click();
  const until=Date.now()+70000;
  while(!await dispatch(page)&&Date.now()<until)await page.waitForTimeout(40);
  await expect(page.locator('aside h2')).toHaveText(day===3?'Город выстоял':'Смена завершена');
  const report=await page.locator('aside').innerText();
  const row=report.match(/Обслужено\s+(\d+)\s+из 8/);
  const outcomes=report.match(/Устранено:\s+(\d+)\s+·\s+Временно стабилизировано:\s+(\d+)\s+·\s+Не устранено:\s+(\d+)\s+·\s+Не обработано:\s+(\d+)/);
  expect(row,report).toBeTruthy();expect(outcomes,report).toBeTruthy();
  [row[1],...outcomes.slice(1)].forEach((value,i)=>totals[i]+=Number(value));
  if(day<3)await laboratory(page);
 }
 const recap=page.locator('.campaign-report');
 await expect(recap.locator('.campaign-count b')).toHaveText(String(totals[0])+' / 24');
 for(const [key,i] of [['resolved',1],['stabilized',2],['unresolved',3],['unprocessed',4]]){
  await expect(recap.locator('.campaign-metrics [data-outcome="'+key+'"] b')).toHaveText(String(totals[i]));
 }
 await expect(recap.locator('.campaign-shift')).toHaveCount(3);
 expect(totals.slice(1).reduce((a,b)=>a+b,0)).toEqual(24);
 if(process.env.ATMOSPHERE_SCREENSHOT)await page.screenshot({path:process.env.ATMOSPHERE_SCREENSHOT});
 expect(errors).toEqual([]);
});

test('early defeat marks unplayed shifts separately and does not invent outcomes',async({page})=>{
 test.setTimeout(60000);
 await page.goto(url);await page.locator('#start').click();await page.locator('[data-speed="4"]').click();
 await expect(page.locator('aside h2')).toHaveText('Смена провалена',{timeout:45000});
 const recap=page.locator('.campaign-report');
 await expect(recap.locator('.campaign-count b')).toHaveText('0 / 24');
 await expect(recap.locator('.campaign-metrics [data-outcome="unprocessed"] b')).toHaveText('8');
 await expect(recap.locator('.campaign-metrics [data-outcome="notplayed"] b')).toHaveText('16');
 await expect(recap.locator('.campaign-shift')).toHaveCount(1);
 await page.locator('#restart').click();
 await expect(page.locator('#radio-sound')).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('.campaign-report')).toHaveCount(0);
});
