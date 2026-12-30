import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const url = pathToFileURL(resolve('NIGHT_SHIFT_City.html')).href;
for (const speed of [1,4]) {
 test(`manual pause, draft, journal and dispatch stay stable at x${speed}`, async ({page})=>{
  await page.goto(url); await page.locator('#start').click();
  await page.locator('#pause').click(); await page.locator(`[data-speed="${speed}"]`).click();
  const frozen=await page.locator('#status').innerText();
  await expect(page.locator('#status')).toContainText('ПАУЗА');
  await page.locator('#call-0').click();
  await page.locator('#leader-2').click(); await page.locator('#partner-0').click();
  await page.locator('#close').click();
  await page.waitForTimeout(1000); await expect(page.locator('#status')).toHaveText(frozen);
  await page.locator('#call-0').click();
  await expect(page.locator('#leader-2')).toHaveClass(/sel/); await expect(page.locator('#partner-0')).toHaveClass(/sel/);
  await page.locator('#send').click();
  await page.waitForTimeout(1000); await expect(page.locator('#status')).toHaveText(frozen);
  await page.locator('#journal').click();
  await page.waitForTimeout(800); await expect(page.locator('#status')).toHaveText(frozen);
  await page.locator('#close').click(); await expect(page.locator('#status')).toHaveText(frozen); await expect(page.locator('#journal')).toBeFocused();
  await page.locator('#pause').click(); await expect(page.locator('#status')).not.toHaveText(frozen);
  await page.locator('#journal').click(); const journalTime=await page.locator('#status').innerText();
  await expect(page.locator('#status')).toContainText('ПАУЗА');
  await page.waitForTimeout(800); await expect(page.locator('#status')).toHaveText(journalTime);
  await page.locator('#close').click(); await expect(page.locator('#status')).toContainText(`×${speed}`);
 });
}
test('reset requires confirmation and cancelling preserves current campaign', async ({page})=>{
 await page.goto(url); await page.locator('#start').click(); await page.locator('#pause').click();
 const before=await page.locator('#status').innerText();
 page.once('dialog',d=>d.dismiss()); await page.locator('#reset').click();
 await expect(page.locator('#status')).toHaveText(before); await expect(page.locator('#start')).not.toBeVisible();
 page.once('dialog',d=>d.accept()); await page.locator('#reset').click(); await expect(page.locator('#start')).toBeVisible();
});
