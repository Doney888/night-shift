import fs from 'node:fs';
import {test, expect} from '@playwright/test';
import {build} from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

let url, dir;
test.beforeAll(async()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'night-shift-dispatch41-'));
  const {outputFiles}=await build({entryPoints:['main.ts'],bundle:true,write:false,define:{CITY:JSON.stringify('data:image/webp;base64,'+fs.readFileSync('ns-city.webp').toString('base64'))}});
  const html=fs.readFileSync('index.template','utf8').replace('/*GAME*/',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
  const file=path.join(dir,'game.html');fs.writeFileSync(file,html);url=pathToFileURL(file).href;
});
test.afterAll(()=>{if(dir)fs.rmSync(dir,{recursive:true,force:true});});

test('dispatch forecast is conditional, updates with crew, and pauses with the call',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:1024,height:768});await page.goto(url);await page.locator('#start').click();await page.locator('#call-0').click();
  const forecast=page.locator('.forecast');await expect(forecast).toContainText('Условный прогноз операции');await expect(page.locator('.deadline')).toContainText('p — оценка вероятности');
  await expect(forecast).toContainText('Последнее прибытие:');await expect(forecast).toContainText('Ориентир освобождения экипажа:');
  await expect(forecast).not.toContainText('Причина:');await expect(page.locator('#send')).toBeVisible();
  await expect(page.locator('#journal')).toBeDisabled();
  await page.locator('#partner-1').click();await expect(page.locator('aside')).toContainText('Павел занят до завершения операции.');await expect(page.locator('aside')).not.toContainText('может помочь при атаке');
  await expect(forecast).not.toContainText('Причина:');
  const before=await forecast.innerText();await page.locator('#leader-1').click();const after=await forecast.innerText();expect(after).not.toEqual(before);
  const status=await page.locator('#status').textContent();await page.waitForTimeout(500);await expect(page.locator('#status')).toHaveText(status);
  const incoming=await page.locator('#incoming').boundingBox(),aside=await page.locator('aside').boundingBox();expect(incoming.x+incoming.width).toBeLessThan(aside.x);
  expect(errors).toEqual([]);
});

test('dispatch call controls remain reachable at 1280 by 720',async({page})=>{
  await page.setViewportSize({width:1280,height:720});await page.goto(url);await page.locator('#start').click();await page.locator('#call-0').click();
  await expect(page.locator('.forecast')).toBeVisible();
  const forecast=await page.locator('.forecast').boundingBox(), panel=await page.locator('aside').boundingBox();
  expect(forecast.y+forecast.height).toBeLessThanOrEqual(panel.y+panel.height-80);
  for(const id of ['#send','#close','#deny']){const box=await page.locator(id).boundingBox();expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(720);}
});


test('Space toggles pause from its focused button without double activation',async({page})=>{
 await page.goto(url);await page.locator('#start').click();
 await page.locator('#pause').focus();await page.keyboard.press('Space');
 await expect(page.locator('#status')).toContainText('ПАУЗА');
 await page.keyboard.press('Space');await expect(page.locator('#status')).not.toContainText('ПАУЗА');
 await page.locator('[data-speed="4"]').focus();await page.keyboard.press('Space');
 await expect(page.locator('#status')).toContainText('ПАУЗА');
});
