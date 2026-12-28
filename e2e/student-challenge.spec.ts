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

    // Control: the worked program without its idea (the first challenge already
    // differs between the worlds) sees c1 = c2 in both worlds and is at chance.
    const worked = await page.locator('#student-code').inputValue();
    const control = worked.replace('c1 = oracle.challenge(same)', 'c1 = oracle.challenge(differ)');
    expect(control).not.toBe(worked);
    await page.locator('#student-code').fill(control);
    const chance = await runBatch(page, 20);
    expect(chance).toBeGreaterThanOrEqual(3);
    expect(chance).toBeLessThanOrEqual(17);
    expect(errors).toEqual([]);
  });

  test('the page decides like the take-home kit: True, other dictionaries, bytearray and async count; other answers stop the game', async ({ page }) => {
    await boot(page, 'dark');
    await select(page, 'eav-fresh');
    const step = async (code: string, state: 'step' | 'error', text?: string): Promise<void> => {
      await page.locator('#student-code').fill(code);
      await page.locator('#student-step').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', state, { timeout: 120_000 });
      if (text) await expect(page.locator('#student-state')).toContainText(text);
    };
    await step('def adversary(oracle) -> int:\n    oracle.challenge({"m0": bytes(1), "m1": bytes(1)})\n    return True\n', 'step');
    await step('import collections\ndef adversary(oracle) -> int:\n    oracle.challenge(collections.OrderedDict(m1=bytearray(2), m0=memoryview(bytes(2))))\n    return 0\n', 'step');
    await step('async def adversary(oracle) -> int:\n    c = await oracle.challenge({"m0": bytes(1), "m1": bytes(1)})\n    return 1\n', 'step');
    await step('def adversary(oracle) -> int:\n    oracle.challenge({"m0": [0], "m1": [1]})\n    return 0\n', 'error', 'm0 must be bytes (a Uint8Array in JavaScript).');
    await step('def adversary(oracle) -> int:\n    oracle.challenge(bytes(1), bytes(1))\n    return 0\n', 'error', 'challenge expects one dictionary with two messages');
    await step('def adversary(oracle) -> int:\n    oracle.challenge({"m0": bytes(1), "m1": bytes(1)})\n    return 1.0\n', 'error', 'must return the number 0 or 1');
  });

  test('the game is not inside the Python worker: a program that searches for it finds nothing', async ({ page }) => {
    await boot(page, 'dark');
    await select(page, 'eav-fresh');
    await page.locator('#student-code').fill([
      'import gc, sys',
      'def adversary(oracle) -> int:',
      '    for name in ("_bit", "bit", "_key", "finish"):',
      '        try:',
      '            getattr(oracle, name)',
      '            raise RuntimeError("the oracle has " + name)',
      '        except AttributeError:',
      '            pass',
      '    for value in gc.get_objects():',
      '        if isinstance(value, dict) and isinstance(value.get("_bit"), int):',
      '            raise RuntimeError("found a bit")',
      '    oracle.challenge({"m0": bytes(1), "m1": bytes([1])})',
      '    return 0',
      '',
    ].join('\n'));
    await page.locator('#student-step').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'step', { timeout: 120_000 });
    await expect(page.locator('#student-completed')).toHaveText('1');
  });

  test('invalid challenges and answers abort the batch', async ({ page }) => {
    await boot(page, 'dark');
    await select(page, 'eav-fresh');
    for (const code of [
      'def adversary(oracle) -> int:\n    try:\n        oracle.challenge({"m0": bytes(2), "m1": bytes(3)})\n    except Exception:\n        pass\n    return 0\n',
      'def adversary(oracle) -> int:\n    m = {"m0": bytes(1), "m1": bytes(1)}\n    oracle.challenge(m)\n    try:\n        oracle.challenge(m)\n    except Exception:\n        pass\n    return 0\n',
      'def adversary(oracle) -> int:\n    oracle.challenge({"m0": bytes(1), "m1": bytes(1)})\n    return 2\n',
    ]) {
      await page.locator('#student-code').fill(code);
      await page.locator('#student-run').click();
      // The first run also starts Python, which can take longer than 5 s on a busy machine.
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 120_000 });
      await expect(page.locator('#student-completed')).toHaveText('0');
      await expect(page.locator('#student-errors')).toHaveText('1');
      await expect(page.locator('#student-export')).toBeDisabled();
    }
  });

  for (const viewport of [{ width: 1280, height: 900 }, NARROW]) {
    test(`challenge states pass the lab's accessibility gate at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await boot(page, 'dark');
      await page.locator('#challenge').scrollIntoViewIfNeeded();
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
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'step', { timeout: 120_000 });
      await scan(page, 'worked biased-pad attack, one committed game');
      await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    oracle.challenge(None)\n    return 0\n');
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 120_000 });
      await scan(page, 'oracle error');
    });
  }
});

test('Challenge has the standard identity, order, Python default, redirects, and lazy kit/runtime links', async ({ page }) => {
  const runtimeRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/pyodide/') || request.url().includes('/runtime-')) runtimeRequests.push(request.url());
  });
  await boot(page, 'dark');
  await expect(page.locator('#challenge .challenge-title-row h2')).toHaveText('Challenge');
  await expect(page.locator('#challenge .challenge-kind')).toHaveText('Distinguish');
  await expect(page.locator('#challenge .challenge-level')).toHaveText('Intermediate');
  await expect(page.locator('#challenge')).toHaveAttribute('data-language', 'python');
  await expect(page.locator('input[name="student-language"]')).toHaveCount(0);
  await expect(page.locator('#student-code')).toHaveValue(/def adversary\(oracle\) -> int:/);
  await expect(page.locator('#student-python-kit a')).toHaveAttribute('href', 'otp-vault-python-kit.zip');
  await expect(page.locator('.challenge-callout a')).toHaveAttribute('href', '#challenge');
  expect(await page.locator('.challenge-callout').evaluate((node) => node.previousElementSibling?.classList.contains('cl-hero'))).toBe(true);
  await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
  await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
  expect(await page.locator('[data-challenge-part]').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.challengePart))).toEqual(
    ['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit'],
  );
  expect(await page.locator('#app > section').last().getAttribute('id')).toBe('challenge');
  expect(runtimeRequests).toEqual([]);

  // The shared quick reference names this oracle's call, not encrypt(m) or lr(m0, m1).
  const reference = page.locator('#student-python-reference');
  await expect(reference).toContainText('c = oracle.challenge({"m0": m0, "m1": m1})');
  await expect(reference).not.toContainText('oracle.lr(m0, m1)');

  // The callout lands with the Challenge heading below the sticky site header.
  await page.locator('.challenge-callout a').click();
  await expect(page).toHaveURL(/#challenge$/);
  await expect.poll(async () => {
    const bar = await page.locator('.cl-topbar').boundingBox();
    const heading = await page.locator('#challenge .challenge-title-row h2').boundingBox();
    return bar && heading ? heading.y - (bar.y + bar.height) : -1;
  }).toBeGreaterThanOrEqual(0);

  for (const legacy of ['#attack-challenge', '#student-adversary']) {
    await page.goto(`./${legacy}`);
    await expect(page.locator('#challenge')).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#challenge');
  }
  const kit = await page.request.get('./otp-vault-python-kit.zip');
  expect(kit.status()).toBe(200);
});

test('result lifecycle preserves no-op events, retires edits, reruns freshly, and ignores an active duplicate', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page, 'dark');
  await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 0\n');
  await page.locator('#student-trials').fill('10');
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 120_000 });
  const first = await page.locator('#student-state').getAttribute('data-run-id');
  for (const id of ['student-code', 'student-trials', 'student-prediction']) await page.locator(`#${id}`).dispatchEvent('input');
  await page.locator('#student-exercise').dispatchEvent('change');
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete');
  await expect(page.locator('#student-state')).toHaveAttribute('data-run-id', first!);
  await page.locator('#student-trials').fill('11');
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'retired');
  await expect(page.locator('#student-state')).toContainText('Run again');
  await page.locator('#student-trials').fill('10');
  await page.locator('#student-run').click();
  await page.locator('#student-run').dispatchEvent('click');
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 120_000 });
  const second = await page.locator('#student-state').getAttribute('data-run-id');
  expect(second).not.toBe(first);
  await expect(page.locator('#student-batches-attempted')).toHaveText('2');
});

test('FAIL-CLOSED: Python exceptions and wrong return types name their actual cause', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page, 'dark');
  for (const [source, message] of [
    ['def adversary(oracle) -> int:\n    raise ValueError("student test failure")\n', 'ValueError: student test failure'],
    ['def adversary(oracle) -> int:\n    return "m0"\n', 'must return the number 0 or 1'],
  ]) {
    await page.locator('#student-code').fill(source!);
    await page.locator('#student-step').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 120_000 });
    await expect(page.locator('#student-state')).toContainText(message!);
    await expect(page.locator('#student-completed')).toHaveText('0');
  }
});

test('FAIL-CLOSED: Python timeout terminates its worker and a later run recovers', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page, 'dark');
  await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    while True:\n        pass\n');
  await page.locator('#student-step').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 120_000 });
  await expect(page.locator('#student-state')).toContainText(/exceeded its \d+ ms time limit/);
  await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 0\n');
  await page.locator('#student-step').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'step', { timeout: 120_000 });
  await expect(page.locator('#student-completed')).toHaveText('1');
});

test('FAIL-CLOSED: Python runtime-load failure explains the kit fallback and retries', async ({ page }) => {
  test.setTimeout(180_000);
  await page.route('**/pyodide/pyodide.asm.wasm', (route) => route.abort());
  await boot(page, 'dark');
  await page.locator('#student-step').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 120_000 });
  await expect(page.locator('#student-state')).toContainText(/Python could not be loaded|Python could not start/);
  await expect(page.locator('#student-python-fallback a')).toHaveAttribute('href', 'otp-vault-python-kit.zip');
  await page.unroute('**/pyodide/pyodide.asm.wasm');
  await page.locator('#student-step').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'step', { timeout: 120_000 });
});

test('shared links import source without executing it', async ({ page, context }) => {
  const source = 'def adversary(oracle) -> int:\n    raise RuntimeError("must not run during import")\n';
  await boot(page, 'dark');
  await page.locator('#student-code').fill(source);
  await page.locator('#student-share').click();
  const shared = await page.locator('#student-share-link').inputValue();
  expect(shared).toContain('#share=');

  const imported = await context.newPage();
  const runtimeRequests: string[] = [];
  imported.on('request', (request) => {
    if (request.url().includes('/pyodide/') || request.url().includes('/runtime-')) runtimeRequests.push(request.url());
  });
  await imported.goto(shared);
  await expect(imported.locator('#student-code')).toHaveValue(source);
  await expect(imported.locator('#student-state')).toHaveAttribute('data-state', 'ready');
  expect(runtimeRequests).toEqual([]);
});

test('FAIL-CLOSED: oversized share code names the cap and creates no link', async ({ page }) => {
  await boot(page, 'dark');
  await page.locator('#student-code').fill(`# ${'x'.repeat(9_000)}\ndef adversary(oracle) -> int:\n    return 0\n`);
  await page.locator('#student-share').click();
  await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');
  await expect(page.locator('#student-share-status')).toContainText('limit is 8,000');
  await expect(page.locator('#student-share-link')).toHaveValue('');
});
