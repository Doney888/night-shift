import {test, expect} from '@playwright/test';
import {build} from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

// Same test-only clock acceleration as p0.spec.mjs. Real game UI and engine.
let url, dir;
test.beforeAll(async () => {
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'night-shift-debrief-'));
  const source=fs.readFileSync('main.ts','utf8');
  const accelerated=source.replace('Math.min(delta,100)/1000','Math.min(delta,100)/1000*6');
  if(accelerated===source)throw new Error('Game clock expression changed');
  const {outputFiles}=await build({
    stdin:{contents:accelerated,resolveDir:process.cwd(),sourcefile:'main.ts',loader:'ts'},
    bundle:true,write:false,
    define:{CITY:JSON.stringify('data:image/webp;base64,'+fs.readFileSync('ns-city.webp').toString('base64'))}
  });
  const html=fs.readFileSync('index.template','utf8').replace('/*GAME*/',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
  const file=path.join(dir,'game.html');fs.writeFileSync(file,html);url=pathToFileURL(file).href;
});
test.afterAll(()=>{if(dir)fs.rmSync(dir,{recursive:true,force:true})});

test('completed-operation debrief is available only in the report and keeps existing outcomes/navigation',async({page})=>{
  test.setTimeout(60000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  const explanation=page.locator('.operation-debrief'),scope=page.locator('#debrief-scope');
  await expect(explanation).toHaveCount(0);
  await page.locator('#start').click();
  await page.locator('#call-0').click();
  await page.locator('#leader-0').click();
  await page.locator('#partner-2').click();
  await expect(explanation).toHaveCount(0);
  await expect(scope).toHaveCount(0);
  await expect(page.locator('aside')).not.toContainText('Причина:');
  await page.locator('#send').click();
  await expect(explanation).toHaveCount(0);
  await page.locator('[data-speed="4"]').click();
  await expect(page.locator('#note')).toContainText('фактическая защита',{timeout:35000});
  await page.locator('#pause').click();
  await page.locator('#journal').click();
  await expect(page.locator('.result-card').first()).toContainText('защита 90%');
  await expect(explanation).toHaveCount(0);
  await expect(scope).toHaveCount(0);
  await page.locator('#close').click();
  await page.locator('#pause').click();
  await expect(page.locator('aside h2')).toHaveText('Смена провалена',{timeout:35000});

  const report=page.locator('aside');
  await expect(report).toContainText('Обслужено 1 из 8');
  await expect(report).toContainText('Устранено: 1');
  await expect(report).toContainText('Не обработано: 7');
  await expect(scope).toContainText('локальный выбор не гарантирует оптимум всей смены');
  const completed=page.locator('.result-card').filter({hasText:'Погасли мониторы'});
  await expect(completed).toContainText('Калибровка · Устранено · защита 90% · работа 60 с');
  await expect(explanation).toHaveCount(1);
  await expect(explanation).toHaveJSProperty('open',false);
  await expect(explanation.locator('p').first()).toBeHidden();
  const ticker=await page.locator('#ticker').innerText();
  await explanation.locator('summary').click();
  await expect(explanation).toHaveJSProperty('open',true);
  for(const heading of ['Причина:','Беллман:','Время:','Профиль:','Имплант ']){
    await expect(explanation.locator('p').filter({hasText:heading})).toBeVisible();
  }
  await expect(explanation).toContainText('локальный сбой');
  await expect(explanation).toContainText('90');
  await explanation.locator('summary').click();
  await expect(explanation).toHaveJSProperty('open',false);
  await expect(page.locator('#ticker')).toHaveText(ticker);
  const missed=page.locator('.result-card').filter({hasText:'Искры на рельсах'});
  await expect(missed).toContainText('Срок истёк');
  await expect(missed.locator('.operation-debrief')).toHaveCount(0);
  await expect(page.locator('#restart')).toBeEnabled();
  await page.locator('#restart').click();
  await expect(page.locator('#start')).toBeVisible();
  await expect(explanation).toHaveCount(0);
  expect(errors).toEqual([]);
});
