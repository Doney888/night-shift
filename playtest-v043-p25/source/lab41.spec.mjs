import { test, expect } from '@playwright/test';
import { build } from 'esbuild';

test('lab exposes tradeoffs, time margins and manual weight evaluation', async ({ page }) => {
  const result = await build({ entryPoints:['labUI.ts'], bundle:true, format:'iife', globalName:'Lab', write:false });
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({ content:result.outputFiles[0].text });
  await page.evaluate(() => Lab.openLab(document.querySelector('#root'), [], ['NS-01','NS-02','NS-03'], 1, () => {}, [{chipId:'NS-01', protection:90, seconds:32, hot:false, title:'Клиника', action:'Сброс', protocol:'Сброс'}]));
  await expect(page.getByText('Клиника · NS-01',{exact:false})).toBeVisible();
  await expect(page.getByText('работа 32 с',{exact:false})).toBeVisible();
  await page.locator('#nsLabNext').click();
  await expect(page.getByRole('heading',{name:'Этап 2 · Испытания и оценка'})).toBeVisible();
  await expect(page.getByText('Локальное оборудование · профильный лидер',{exact:true})).toBeVisible();
  await expect(page.getByText(/лимит \d+ с/).first()).toBeVisible();
  await expect(page.getByText(/запас|превышение/).first()).toBeVisible();
  await expect(page.getByText(/гены совпадают с/).first()).toBeVisible();
  const summary1 = page.locator('[data-trial-summary="NS-01"]');
  const summary2 = page.locator('[data-trial-summary="NS-02"]');
  await expect(summary1).toContainText('Устранено: 2 · Стабилизировано: 0 · Не устранено: 1');
  await expect(summary1).toContainText('Работа: 208 с всего · 69.3 с в среднем');
  await expect(summary2).toContainText('Устранено: 1 · Стабилизировано: 2 · Не устранено: 0');
  await expect(summary2).toContainText('Работа: 156 с всего · 52.0 с в среднем');
  await expect(summary1.locator('xpath=ancestor::tr').locator('td').nth(5)).toHaveText('0.4667');
  await expect(summary2.locator('xpath=ancestor::tr').locator('td').nth(5)).toHaveText('0.7333');
  await page.locator('[data-weight="0"]').fill('0.4');
  await page.locator('[data-weight="1"]').fill('0.45');
  await expect(page.locator('#nsLabNext')).toBeDisabled();
  await expect(page.locator('#nsLabSaveReason')).toContainText('Пересчитайте');
  await page.locator('#nsLabRun').click();
  await expect(page.locator('#nsLabNext')).toBeEnabled();
  await expect(page.getByText(/веса расчёта 0.40 \/ 0.45 \/ 0.15/)).toBeVisible();
  await expect(summary1).toContainText('Работа: 208 с всего · 69.3 с в среднем');
  await expect(summary2).toContainText('Устранено: 1 · Стабилизировано: 2 · Не устранено: 0');
  await expect(summary1.locator('xpath=ancestor::tr').locator('td').nth(5)).toHaveText('0.4033');
  await expect(summary2.locator('xpath=ancestor::tr').locator('td').nth(5)).toHaveText('0.7300');
  await page.locator('#nsLabNext').click();
  await expect(page.locator('#nsLabSave')).toBeEnabled();
  await expect(page.getByText(/Сейчас: NS-01/)).toBeVisible();
});

test('table contrast and sticky save at desktop widths', async ({ page }) => {
  const result = await build({ entryPoints:['labUI.ts'], bundle:true, format:'iife', globalName:'Lab', write:false });
  for (const width of [1024, 1280]) {
    await page.setViewportSize({width, height:720});
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({content:result.outputFiles[0].text});
    await page.evaluate(() => Lab.openLab(document.querySelector('#root'), [], ['NS-01','NS-02','NS-03'], 1, () => {}));
    expect(await page.locator('.nsLabTable td').first().evaluate(el => getComputedStyle(el).color)).toBe('rgb(231, 238, 233)');
    await page.locator('#nsLabNext').click();
    await page.locator('#nsLabNext').click();
    await page.evaluate(() => window.scrollTo(0, 500));
    const box = await page.locator('#nsLabSave').boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(720);
    expect(box.y).toBeGreaterThanOrEqual(0);
  }
});


test('briefing carries aggregate shift context through lab without changing weights', async ({ page }) => {
  const result = await build({ entryPoints:['labUI.ts'], bundle:true, format:'iife', globalName:'Lab', write:false });
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({ content:result.outputFiles[0].text });
  await page.evaluate(() => Lab.openLab(document.querySelector('#root'), [], ['NS-01','NS-02','NS-03'], 1, () => {}, [], {day:2, primaryCount:8, profileCounts:[3,2,3], arrivalWindow:65, clinicArrivalWindow:53, clinicDegraded:true, blackout:true, blackoutTravelPenalty:12, minStartGap:18, maxStartGap:22}));
  const briefing = page.locator('#nsLabBriefing');
  await expect(briefing).toContainText('Брифинг · смена 2');
  await expect(briefing).toContainText('инженер 3, защита 2, медик 3');
  await expect(briefing).toContainText('18–22 с');
  await expect(briefing).toContainText('клиника 53 с');
  await expect(briefing).toContainText('на 12 с');
  await expect(briefing).toContainText('не скрытую причину');
  await page.locator('#nsLabNext').click();
  await expect(briefing).toContainText('занятость бригады');
  await expect(briefing).toContainText('перегрева');
  await expect(page.locator('[data-weight="0"]')).toHaveValue('0.5');
  await expect(page.locator('[data-weight="1"]')).toHaveValue('0.35');
  await expect(page.locator('[data-weight="2"]')).toHaveValue('0.15');
  await page.locator('#nsLabNext').click();
  await expect(briefing).toContainText('Брифинг · смена 2');
  await expect(page.locator('.nsLabMetric').filter({hasText:'Антон'})).toContainText('Профиль инженер: 3');
  await expect(page.locator('.nsLabMetric:visible').filter({hasText:'Павел'})).toContainText('Профиль защита: 2');
  await expect(page.locator('.nsLabMetric').filter({hasText:'Вера'})).toContainText('Профиль медик: 3');
  await expect(page.locator('#nsLabSave')).toBeEnabled();
});


