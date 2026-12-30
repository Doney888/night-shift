import {test,expect} from '@playwright/test';
import {build} from 'esbuild';

test('four-chip contract: explicit payment notice, cancel, uniqueness, archive and role labels',async({page})=>{
 const {outputFiles:[js]}=await build({entryPoints:['labUI.ts'],bundle:true,format:'iife',globalName:'Lab',write:false});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1280,height:720});await page.setContent('<div id="root"></div>');await page.addScriptTag({content:js.text});
 await page.evaluate(()=>{window.saved=null;window.cancelled=0;Lab.openLab(document.querySelector('#root'),[],['NS-01','NS-02','NS-03'],1,(archive,ids)=>{window.saved={archive,ids};return true;},[],{day:2,primaryCount:8,profileCounts:[3,2,3],arrivalWindow:65,clinicArrivalWindow:65,clinicDegraded:false,blackout:false,blackoutTravelPenalty:0,minStartGap:18,maxStartGap:22},{roster:[{name:'Антон',roleId:0},{name:'Павел',roleId:1},{name:'Вера',roleId:2},{name:'Максим',roleId:1}],contractFee:600,returnToReport:()=>{window.cancelled++}})});
 await expect(page.locator('.nsLabHead')).toContainText('Максим · защита · $600 за смену');
 await page.locator('#nsLabReturnToReport').click();expect(await page.evaluate(()=>[window.cancelled,window.saved])).toEqual([1,null]);
 await page.locator('#nsLabNext').click();
 const hot=page.locator('details[data-persist=trial-NS-05]');await hot.locator('summary').click();await expect(hot.locator('[data-trial-breakdown="1"]')).toContainText('60 − 12 (темп) + 20 (перегрев) + 0 (без профиля) = 68 с. Нагрев 5/0.');
 await page.locator('#nsLabNext').click();
 await page.locator('[data-install="0"]').selectOption('NS-05');
 await expect(page.locator('[data-install-comparison="0"]')).toContainText('защита 63.3% → 71.7%; работа 208 → 212 с; перегрев 0 из 3 → 3 из 3. Это не прогноз выезда.');
 await page.locator('[data-install="0"]').selectOption('NS-01');
 await expect(page.locator('[data-install-comparison="0"]')).toHaveCount(0);
 await expect(page.locator('[data-install-comparison="3"]')).toHaveCount(0);
 await expect(page.locator('[data-install]')).toHaveCount(4);await expect(page.locator('.nsLabInstallList')).toContainText('Максим');
 await expect(page.locator('.nsLabInstallList .nsLabMetric').filter({hasText:'Максим'})).toContainText('Профиль защита: 2');
 await expect(page.locator('#nsLabSave')).toBeDisabled();
 await page.locator('[data-install="3"]').selectOption('NS-01');await expect(page.locator('[data-install="0"]')).toHaveValue('');await expect(page.locator('[data-install-comparison="3"]')).toHaveCount(0);
 await expect(page.locator('#nsLabSave')).toBeDisabled();await page.locator('[data-install="0"]').selectOption('NS-04');await expect(page.locator('#nsLabSave')).toBeEnabled();
 await page.locator('[data-pick="NS-01"]').uncheck();await expect(page.locator('#nsLabSave')).toBeDisabled();await expect(page.locator('[data-install="3"]')).toHaveValue('');
 await page.locator('[data-pick="NS-01"]').check();await page.locator('[data-install="3"]').selectOption('NS-01');await expect(page.locator('#nsLabSave')).toBeEnabled();
 await page.locator('#nsLabSave').click();const saved=await page.evaluate(()=>window.saved);expect(saved.archive).toHaveLength(6);expect(saved.ids).toEqual(['NS-04','NS-02','NS-03','NS-01']);expect(errors).toEqual([]);
});
