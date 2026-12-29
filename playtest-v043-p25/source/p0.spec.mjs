import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let url, dir;
test.beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-shift-p0-'));
  const source = fs.readFileSync('main.ts', 'utf8');
  const accelerated = source.replace('Math.min(delta,100)/1000', 'Math.min(delta,100)/1000*6');
  if (accelerated === source) throw new Error('Game clock expression changed; update the test-only acceleration');
  const { outputFiles } = await build({
    stdin: { contents: accelerated, resolveDir: process.cwd(), sourcefile: 'main.ts', loader: 'ts' },
    bundle: true, write: false,
    define: { CITY: JSON.stringify('data:image/webp;base64,' + fs.readFileSync('ns-city.webp').toString('base64')) },
  });
  const html = fs.readFileSync('index.template', 'utf8').replace('/*GAME*/', () => outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
  const file = path.join(dir, 'game.html'); fs.writeFileSync(file, html); url = pathToFileURL(file).href;
});
test.afterAll(() => { if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

test('onboarding gives operational guidance without chip formula spoilers', async ({ page }) => {
  await page.goto(url);
  const intro = await page.locator('aside').innerText();
  expect(intro).toContain('Резерв питания за $200 защитит клинику и депо в следующей смене');
  expect(intro).toContain('Сброс временно восстанавливает работу, но не устраняет причину.');
  await page.locator('#start').click();
  await page.locator('#call-0').click();
  const card = await page.locator('aside').innerText();
  expect(card).toContain('цена');
  expect(card).toContain('темп');
  expect(card).toContain('охлаждение');
  expect(card).toContain('устойчивость');
  expect(card).not.toContain('ожидаемых очков защиты');
  expect(card).not.toContain('снижает перегрев');
});

test('completed operation shows D, V₁ and actual protection as separate values', async ({ page }) => {
  test.setTimeout(45000);
  await page.goto(url);
  await page.locator('#start').click();
  await page.locator('#call-0').click();
  await page.locator('#send').click();
  await page.locator('[data-speed="4"]').click();
  await expect(page.locator('#note')).toContainText('фактическая защита', { timeout: 35000 });
  await page.locator('#pause').click();
  await page.locator('#journal').click();
  const result = page.locator('.result-card').first();
  await expect(result).toContainText('D — диагностика:');
  await expect(result).toContainText('V₁ — оценка выбранного решения:');
  await expect(result).toContainText('Фактическая защита:');
  await expect(result).toContainText('Эта оценка ожидания не равна фактической защите.');
  await expect(result.locator('.retrospective')).toHaveCount(0);
});

test('repeat call is distinct and accepting risk does not add a primary incident', async ({page})=>{
 test.setTimeout(55000);
 await page.goto(url);
 await page.locator('#start').click();
 await page.locator('#call-0').click();
 await page.locator('#leader-2').click();
 await page.locator('#send').click();
 await page.locator('[data-speed="4"]').click();
 const repeat=page.locator('.repeat-call');
 await expect(repeat).toContainText('Повтор: Погасли мониторы',{timeout:35000});
 await expect(repeat.locator('b')).toHaveText(/^Прибытие: \d+:\d{2}$/);
 await expect(repeat).toContainText('До завершения основных');
 await repeat.click();
 await expect(page.locator('aside')).toContainText('Таймер — крайний срок прибытия');
 await expect(page.locator('aside')).toContainText('непринятый повтор может закрыться раньше таймера');
 await expect(page.locator('aside')).toContainText('Уже отправленный выезд не отменяется');
 await expect(page.locator('aside')).toContainText('Во время уточнения могут завершиться основные заявки и повтор закроется');
 await expect(page.locator('aside')).toContainText('ПОВТОРНЫЙ ВЫЕЗД');
 await expect(page.locator('aside')).toContainText('не увеличивает счётчик обслуженных');
 await expect(page.locator('#deny')).toHaveText('Принять риск');
 await page.locator('#deny').click();
 await expect(repeat).toHaveCount(0);
 await expect(page.locator('aside h2')).toHaveText('Смена провалена',{timeout:35000});
 await expect(page.locator('aside')).toContainText('Обслужено 1 из 8');
 await expect(page.locator('aside')).toContainText('Повторные выезды: 0 из 1');
 await expect(page.locator('aside')).toContainText('Повтор не выполнен · риск принят, без нового штрафа');
});


test('P1.4 station refusal warns before dispatch and reports actual blackout', async ({page})=>{
 test.setTimeout(45000);
 await page.goto(url);
 await page.locator('#start').click();
 await page.locator('[data-speed="4"]').click();
 const station=page.locator('#call-4');
 await expect(station).toBeVisible({timeout:30000});
 await station.click();
 await expect(page.locator('aside')).toContainText('Отказ или пропуск срока оставит станцию без вмешательства');
 await expect(page.locator('aside')).toContainText('сеть отключится');
 await page.locator('#deny').click();
 await expect(page.locator('#note')).toContainText('Авария сети: дорога в клинику и депо +12 с');
 await expect(page.locator('aside h2')).toHaveText('Смена провалена',{timeout:35000});
 const skipped=page.locator('.result-card').filter({hasText:'Тёмная подстанция'});
 await expect(skipped).toContainText('Отказ · доверие −4 · оплаты нет · авария сети');
 await expect(page.locator('aside')).toContainText('Обслужено 0 из 8');
});


test('P1.5 clinic warning explains future readiness before a primary refusal', async ({page})=>{
 test.setTimeout(45000);
 await page.goto(url);
 await page.locator('#start').click();
 await page.locator('#call-0').click();
 await expect(page.locator('aside')).toContainText('Готовность клиники сейчас: в норме');
 await expect(page.locator('aside')).toContainText('Отказ, пропуск или временная стабилизация снижают готовность');
 await expect(page.locator('aside')).toContainText('на 12 с меньше');
 await page.locator('#deny').click();
 await page.locator('[data-speed="4"]').click();
 await expect(page.locator('aside h2')).toHaveText('Смена провалена',{timeout:35000});
 await expect(page.locator('aside')).toContainText('Готовность клиники сейчас: снижена');
 await expect(page.locator('aside')).toContainText('Кампания завершена');
});


test('completed pair journal compares operation without partner, never before outcome',async({page})=>{
 test.setTimeout(45000);
 await page.goto(url);
 await page.locator('#start').click();
 await page.locator('#call-0').click();
 await page.locator('#leader-0').click();
 await page.locator('#partner-2').click();
 await expect(page.locator('.retrospective')).toHaveCount(0);
 await page.locator('#send').click();
 await page.locator('[data-speed="4"]').click();
 await expect(page.locator('#note')).toContainText('фактическая защита',{timeout:35000});
 await page.locator('#pause').click();
 const before=await page.locator('#ticker').innerText();
 await page.locator('#journal').click();
 const result=page.locator('.result-card').first();
 await result.locator(':scope > summary').click();
 const retro=result.locator('.retrospective');
 await expect(retro).toBeVisible();
 await retro.locator('summary').click();
 await expect(retro).toContainText('Гипотетически после исхода');
 await expect(retro).toContainText('Вдвоём: Калибровка · защита 90% · работа 60 с · нагрев 1/3 · 120 чел.-с работы.');
 await expect(retro).toContainText('В одиночку: Калибровка · защита 90% · работа 88 с · нагрев 1/3 · 88 чел.-с работы.');
 await expect(retro).toContainText('Не учитываем путь, доступность экипажа, сроки прибытия');
 await expect(page.locator('#ticker')).toHaveText(before);
});
