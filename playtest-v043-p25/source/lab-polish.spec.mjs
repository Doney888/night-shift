import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

let bundle, template;
test.beforeAll(async () => {
  const built=await build({entryPoints:['labUI.ts'],bundle:true,format:'iife',globalName:'Lab',write:false});
  bundle=built.outputFiles[0].text;
  template=(await readFile('index.template','utf8')).replace('<script>/*GAME*/</script>','');
});

async function start(page,width,height) {
  await page.setViewportSize({width,height});
  await page.setContent(template);
  await page.addScriptTag({content:bundle});
  await page.evaluate(()=>{
    document.body.classList.add('lab-active');
    const root=document.querySelector('aside');root.classList.add('laboratory');root.style.display='block';
    window.saved=null;
    Lab.openLab(root,[],['NS-01','NS-02','NS-03'],1,(archive,ids)=>window.saved={archive,ids},[
      {chipId:'NS-01',protection:90,seconds:60,hot:false,title:'Клиника',action:'Диагностика',protocol:'Калибровка'},
      {chipId:'NS-02',protection:60,seconds:36,hot:false,title:'Линия связи',action:'Сброс',protocol:'Сброс'}
    ],{day:2,primaryCount:8,profileCounts:[3,2,3],arrivalWindow:65,clinicArrivalWindow:53,clinicDegraded:true,blackout:true,blackoutTravelPenalty:12,minStartGap:18,maxStartGap:22});
  });
}

async function visibleFrame(page) {
  const footer=await page.locator('.nsLabFooter').boundingBox();
  const head=await page.locator('.nsLabHead').boundingBox();
  const size=page.viewportSize();
  expect(footer.y).toBeGreaterThan(head.y+head.height);
  expect(footer.y+footer.height).toBeLessThanOrEqual(size.height+.5);
  expect(await page.locator('.nsLab').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
}

test('compact stage workflow preserves disclosure, keyboard targets and assignments',async({page},testInfo)=>{
  await start(page,1280,720);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await visibleFrame(page);
  await expect(page.locator('.nsLabSteps [aria-current=step]')).toContainText('Родители');
  await page.screenshot({path:testInfo.outputPath('lab-01-parents.png')});
  await page.locator('details[data-persist=cross] summary').click();
  await expect(page.locator('details[data-persist=cross]')).toHaveAttribute('open','');
  await page.locator('#nsLabParentB').focus();
  await page.locator('#nsLabParentB').selectOption('NS-03');
  await expect(page.locator('#nsLabParentB')).toBeFocused();
  await expect(page.locator('details[data-persist=cross]')).toHaveAttribute('open','');
  await page.locator('#nsLabNext').click();
  await visibleFrame(page);
  await expect(page.locator('.nsLabSteps [aria-current=step]')).toContainText('Испытания');
  await page.screenshot({path:testInfo.outputPath('lab-02-trials.png')});
  const summary=page.locator('[data-trial-summary=NS-01]');
  const initialOutcomes=await summary.innerText();
  const initialF=await summary.locator('xpath=ancestor::tr').locator('td').nth(5).innerText();
  const detail=page.locator('details[data-persist=trial-NS-01]');
  await detail.locator('summary').click();
  await expect(detail).toContainText(/Испытание 1.*лимит/);
  await page.locator('[data-weight="0"]').fill('0.4');
  await page.locator('[data-weight="1"]').fill('0.45');
  await expect(page.locator('#nsLabNext')).toBeDisabled();
  await page.locator('#nsLabRun').click();
  await expect(page.locator('#nsLabNext')).toBeEnabled();
  await expect(detail).toHaveAttribute('open','');
  expect(await summary.innerText()).toBe(initialOutcomes);
  expect(await summary.locator('xpath=ancestor::tr').locator('td').nth(5).innerText()).not.toBe(initialF);
  await page.locator('#nsLabNext').click();
  await visibleFrame(page);
  await expect(page.locator('.nsLabSteps [aria-current=step]')).toContainText('Архив и установка');
  await page.screenshot({path:testInfo.outputPath('lab-03-archive.png')});
  await page.locator('[data-pick=NS-06]').focus();
  await page.locator('[data-pick=NS-06]').press('Space');
  await expect(page.locator('[data-pick=NS-06]')).toBeFocused();
  await expect(page.locator('#nsLabSave')).toBeDisabled();
  const child=page.locator('[data-pick^=GA-]').first();
  const childId=await child.getAttribute('data-pick');
  await child.check();
  await page.locator('[data-install="0"]').focus();
  await page.locator('[data-install="0"]').selectOption(childId);
  await expect(page.locator('[data-install="0"]')).toBeFocused();
  await expect(page.locator('#nsLabSave')).toBeEnabled();
  await page.locator('#nsLabSave').click();
  const saved=await page.evaluate(()=>window.saved);
  expect(saved.archive.length).toBe(6);
  expect(saved.ids).toEqual([childId,'NS-02','NS-03']);
  expect(errors).toEqual([]);
});

test('footer remains reachable and visible on full-size and narrow laptop viewport',async({page},testInfo)=>{
  for (const [width,height] of [[1363,936],[1024,720]]){
    await start(page,width,height);
    await visibleFrame(page);
    await page.locator('#nsLabNext').click();
    await visibleFrame(page);
    await page.locator('#nsLabNext').click();
    await page.locator('.nsLabBody').evaluate(el=>el.scrollTop=el.scrollHeight);
    await visibleFrame(page);
    await expect(page.locator('#nsLabSave')).toBeEnabled();
    await page.screenshot({path:testInfo.outputPath(`lab-archive-${width}.png`)});
  }
});
