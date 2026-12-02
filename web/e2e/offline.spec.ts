import { expect, test, type Page } from '@playwright/test';

async function disableHttpCache(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled', { cacheDisabled: true });
  return session;
}

test('first online visit can boot the app and SQLite offline after activation', async ({
  page,
  context,
}) => {
  const session = await disableHttpCache(page);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  // A fresh profile has made no controlled online navigation.
  const cachedPaths = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith('everycode-'));
    const cache = await caches.open(names[0]);
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });
  await session.send('Network.clearBrowserCache');
  await page.close();
  await context.setOffline(true);

  const offline = await context.newPage();
  await disableHttpCache(offline);
  const errors: string[] = [];
  offline.on('pageerror', (error) => errors.push(error.message));

  for (const path of ['/', '/library']) {
    const response = await offline.goto(path);
    expect(response?.fromServiceWorker()).toBe(true);
    expect(response?.headers()['cross-origin-opener-policy']).toBe('same-origin');
    expect(response?.headers()['cross-origin-embedder-policy']).toBe('credentialless');
    expect(await offline.evaluate(() => crossOriginIsolated)).toBe(true);
    await expect(offline.getByRole('tab', { name: 'Library' })).toBeVisible();
  }
  // This state is rendered only after the real SQLite worker and OPFS database open.
  await expect(offline.getByText('No codes yet', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  expect(cachedPaths).toContain('/');
  expect(cachedPaths.some((path) => /\/entry-[^/]+\.js$/.test(path))).toBe(true);
  expect(cachedPaths.filter((path) => path.endsWith('.wasm'))).toHaveLength(2);
});

test('online navigation replaces the cached shell rather than pinning an old deployment', async ({
  page,
}) => {
  await disableHttpCache(page);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.startsWith('everycode-'))!;
    const cache = await caches.open(name);
    await cache.put(
      '/',
      new Response('<title>Old deployment</title>', {
        headers: { 'Content-Type': 'text/html' },
      })
    );
  });
  await page.reload();
  await expect(page).toHaveTitle('Everycode');
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const name = (await caches.keys()).find((key) => key.startsWith('everycode-'))!;
        return (await (await caches.open(name)).match('/'))?.text();
      })
    )
    .not.toContain('Old deployment');
});
