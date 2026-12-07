import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { boot, NARROW, scan } from './gate';

/** The eavesdropper challenge, driven the way a student drives it. */
async function select(page: Page, id: string): Promise<void> {
  await page.locator('#student-exercise').selectOption(id);
}
async function loadWorked(page: Page): Promise<void> {
  const disclosure = page.locator('#student-worked');
  if ((await disclosure.getAttribute('open')) === null) await disclosure.locator('summary').click();
  await page.locator('#student-load-worked').click();
}
async function runBatch(page: Page, trials: number): Promise<number> {
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 120_000 });
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

test.describe('eavesdropper challenge', () => {
  test.setTimeout(240_000);

  test('perfect pad stays at chance; biased and reused pads are broken', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await boot(page, 'dark');
    await select(page, 'eav-fresh');
    await loadWorked(page);
    await expect(page.locator('#student-reference-values')).toContainText('exactly 1/2');
    // Exactly 1/2: fewer than 3 or more than 17 wins in 20 has probability ~4e-4.
    const fresh = await runBatch(page, 20);
    expect(fresh).toBeGreaterThanOrEqual(3);
    expect(fresh).toBeLessThanOrEqual(17);

    await select(page, 'eav-biased');
    await loadWorked(page);
    expect(await runBatch(page, 10)).toBe(10);
    const download = page.waitForEvent('download');
    await page.locator('#student-export').click();
    const path = await (await download).path();
    if (!path) throw new Error('Export did not create a local download.');
    const report = JSON.parse(await readFile(path, 'utf8'));
    expect(report.counts).toMatchObject({ completed: 10, wins: 10, errors: 0 });

    await select(page, 'eav-reused');
    await loadWorked(page);
    expect(await runBatch(page, 10)).toBe(10);
    await expect(page.locator('#student-trace .student-query')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('invalid challenges and answers abort the batch', async ({ page }) => {
    await boot(page, 'dark');
    await select(page, 'eav-fresh');
    for (const code of [
      'async function attack(oracle) { try { await oracle.challenge({ m0: new Uint8Array(2), m1: new Uint8Array(3) }); } catch {} return 0; }',
      'async function attack(oracle) { const m = { m0: new Uint8Array(1), m1: new Uint8Array(1) }; await oracle.challenge(m); try { await oracle.challenge(m); } catch {} return 0; }',
      'async function attack(oracle) { await oracle.challenge({ m0: new Uint8Array(1), m1: new Uint8Array(1) }); return 2; }',
    ]) {
      await page.locator('#student-code').fill(code);
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error');
      await expect(page.locator('#student-completed')).toHaveText('0');
      await expect(page.locator('#student-errors')).toHaveText('1');
      await expect(page.locator('#student-export')).toBeDisabled();
    }
  });

  for (const viewport of [{ width: 1280, height: 900 }, NARROW]) {
    test(`challenge states pass the lab's accessibility gate at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await boot(page, 'dark');
      await page.locator('#attack-challenge').scrollIntoViewIfNeeded();
      // The page's own control styles must not break the runner's layout.
      const label = await page.locator('#student-code-label').boundingBox();
      const reset = await page.locator('#student-reset').boundingBox();
      if (!label || !reset) throw new Error('code label or reset button not rendered');
      expect(label.width).toBeGreaterThan(150);
      const overlap = label.x < reset.x + reset.width && reset.x < label.x + label.width && label.y < reset.y + reset.height && reset.y < label.y + label.height;
      expect(overlap, 'Restore starter overlaps the code label').toBe(false);
      await scan(page, 'challenge ready');
      await select(page, 'eav-biased');
      await loadWorked(page);
      await page.locator('#student-step').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'step');
      await scan(page, 'worked biased-pad attack, one committed game');
      await page.locator('#student-code').fill('async function attack(oracle) { await oracle.challenge(null); return 0; }');
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error');
      await scan(page, 'oracle error');
    });
  }
});
