import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// A test-only build accelerates elapsed game time, leaving decisions and results untouched.
let url, dir;
test.beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-shift-playwright-'));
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

async function start(page) {
  await page.goto(url);
  await page.locator('#start').click();
  await expect(page.locator('#status')).toContainText('СМЕНА 1/3');
}

async function dispatch(page) {
  return page.evaluate(() => {
    const button = id => document.getElementById(id);
    // Opening a call pauses the clock. Each click rerenders the controls.
    for (const id of [...document.querySelectorAll('[data-call]')].map(call => call.id)) {
      button(id).click();
      if (!button('send')) continue;
      button('ask')?.click();
      if (!button('send')) continue;
      const available = [...document.querySelectorAll('button[id^="leader-"]:enabled')];
      const options = [];
      for (const { id } of available) {
        button(id).click();
        if (button('send').disabled) continue;
        const eta = Number(document.querySelector('aside').innerText.match(/Путь ведущего:\s*(\d+)\s*с/)?.[1]);
        if (Number.isFinite(eta)) options.push({ id, eta, profile: button(id).textContent.includes(document.querySelector('.call-competence').textContent) });
      }
      options.sort((a, b) => a.eta - b.eta || Number(b.profile) - Number(a.profile));
      if (options.length) {
        button(options[0].id).click();
        button('send').click();
      } else {
        button('close').click();
      }
    }
    return Boolean(button('laboratory') || button('restart'));
  });
}

async function laboratory(page, generation, expected) {
  await page.locator('#laboratory').click();
  await expect(page.locator('#nsLabReturnToReport')).toHaveCount(0);
  const briefing = page.locator('#nsLabBriefing');
  await expect(briefing).toBeVisible();
  await expect(briefing.locator('h2')).toHaveText(new RegExp(`Брифинг.*${generation + 1}`));
  await expect(briefing).toContainText(expected.blackout ? 'Блэкаут: новые маршруты к клинике и депо дольше на 12 с.' : 'Блэкаута нет.');
  await expect(briefing).toContainText(expected.clinicDegraded ? 'клиника 53 с (унаследованное ухудшение)' : 'клиника 65 с');
  await expect(page.locator('#nsLab')).toContainText(`ПОКОЛЕНИЕ ${generation}`);
  const values = await page.locator('#nsLabParentA option').evaluateAll(options => options.map(o => o.value).filter(Boolean));
  await page.locator('#nsLabParentA').selectOption(values[0]);
  await page.locator('#nsLabParentB').selectOption(values[1]);
  await page.locator('#nsLabNext').click();
  await expect(page.getByRole('heading',{name:'Этап 2 · Испытания и оценка'})).toBeVisible();
  await page.locator('#nsLabNext').click();
  const candidates = await page.locator('[data-pick]').evaluateAll(inputs => inputs.map(i => i.dataset.pick));
  const child = candidates.find(id => !values.includes(id));
  expect(child).toBeTruthy();
  const picks = [child, ...candidates.filter(id => id !== child).slice(0, 5)];
  // The saved archive is preselected; free slots before adding the new descendant.
  for (const id of candidates.filter(id => !picks.includes(id))) await page.locator(`[data-pick="${id}"]`).uncheck();
  for (const id of picks) await page.locator(`[data-pick="${id}"]`).check();
  await expect(page.locator('[data-install]')).toHaveCount(3);
  for (let i = 0; i < 3; i++) await page.locator(`[data-install="${i}"]`).selectOption(picks[i]);
  await expect(page.locator('[data-install="0"]')).toHaveValue(child);
  await expect(page.locator('#nsLabSave')).toBeEnabled();
  await page.locator('#nsLabSave').click();
  await expect(page.locator('#status')).toContainText(`СМЕНА ${generation + 1}/3`);
  await page.evaluate(() => {
    document.getElementById('call-0').click();
    document.getElementById('leader-0').click();
  });
  await expect(page.locator('aside div.muted').filter({hasText:/^Чип /})).toContainText(`Чип ${child} ·`);
  await page.evaluate(() => document.getElementById('close').click());
}

test('campaign: three shifts and two laboratory cycles', async ({ page }) => {
  test.setTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await expect(page.locator('aside')).toContainText('Первый этап: три смены, две лаборатории чипов.');
  await page.locator('#start').click();
  await page.locator('[data-speed="4"]').click();
  for (let day = 1; day <= 3; day++) {
    await page.locator('[data-speed="4"]' ).click();
    const until = Date.now() + 70000;
    while (!await dispatch(page) && Date.now() < until) {
      await page.waitForTimeout(40);
    }
    await expect(page.locator('aside h2')).toHaveText(day === 3 ? 'Город выстоял' : 'Смена завершена');
    await expect(page.locator('#contract-choice,#contract-role')).toHaveCount(0);
    await expect(page.locator('#crew-status .crew-state')).toHaveCount(3);
    await expect(page.locator('#debrief-scope')).toBeVisible();
    await expect(page.locator('aside')).toContainText(/Обслужено [5-8] из 8/);
     await expect(page.locator('aside')).toContainText(/Устранено: \d+ · Временно стабилизировано: \d+ · Не устранено: \d+ · Не обработано: \d+/);
    if (day < 3) {
      const report = await page.locator('aside').innerText();
      const expected = {
        blackout: report.includes('Без резерва в следующей смене') || report.includes('На резерв нужно $200; без него'),
        clinicDegraded: report.includes('В следующей смене на прибытие к клинике будет на 12 с меньше.'),
      };
      await laboratory(page, day, expected);
    }
  }
  await expect(page.locator('#laboratory')).toHaveCount(0);
  await expect(page.locator('.campaign-shift')).toHaveCount(3);
  await page.locator('.operation-debrief summary').first().click();
  await expect(page.locator('.operation-debrief').first()).toContainText('Беллман:');
  await page.locator('#restart').click();
  await expect(page.locator('#start')).toBeVisible();
  expect(errors).toEqual([]);
});

test('pause freezes the clock and resuming advances it', async ({ page }) => {
  await start(page); await page.locator('#pause').click();
  const before = await page.locator('#status').textContent();
  await page.waitForTimeout(1200); await expect(page.locator('#status')).toHaveText(before);
  await page.locator('#pause').click(); await expect(page.locator('#status')).not.toHaveText(before);
});

test('unanswered calls lead to a loss and restart', async ({ page }) => {
  test.setTimeout(60000); await start(page);
  await page.locator('[data-speed="4"]').click();
  await expect(page.locator('aside h2')).toHaveText('Смена провалена', { timeout: 45000 });
  await expect(page.locator('aside')).toContainText('Обслужено 0 из 8');
  await page.locator('#restart').click(); await expect(page.locator('#start')).toBeVisible();
});



