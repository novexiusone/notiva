import { expect, test } from '@playwright/test';

test('an available update is shown in the corner and installed from its dialog', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.setItem('notiva.fake.update', '0.16.0'));
  await page.clock.install();
  await page.reload();
  // The first check runs a few seconds after the app has started.
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await page.clock.fastForward(6_000);

  const notice = page.getByRole('region', { name: 'Update available' });
  await expect(notice).toContainText('Notiva 0.16.0 is ready to install.');
  await notice.getByRole('button', { name: 'View update' }).click();

  const dialog = page.getByRole('dialog', { name: 'Update available' });
  await expect(dialog).toContainText('Notiva 0.16.0 is available. You have 0.0.0-fake.');
  await expect(dialog.getByRole('region', { name: "What's new" })).toContainText('a new thing');

  const autoCheck = dialog.getByRole('checkbox', { name: 'Check for updates automatically' });
  await expect(autoCheck).toBeChecked();
  await autoCheck.click();
  await expect(autoCheck).not.toBeChecked();
  expect(await page.evaluate(() => window.localStorage.getItem('notiva.updates.autoCheck'))).toBe(
    'false',
  );

  await dialog.getByRole('button', { name: 'Install and restart' }).click();
  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem('notiva.fake.restarted')))
    .toBe('true');
});

test('"Later" hides the notice', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.setItem('notiva.fake.update', '0.16.0'));
  await page.clock.install();
  await page.reload();
  // The first check runs a few seconds after the app has started.
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await page.clock.fastForward(6_000);

  const notice = page.getByRole('region', { name: 'Update available' });
  await notice.getByRole('button', { name: 'Later' }).click();
  await expect(notice).toHaveCount(0);
});

test('no check runs when automatic checks are off', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.setItem('notiva.fake.update', '0.16.0');
    window.localStorage.setItem('notiva.updates.autoCheck', 'false');
  });
  await page.clock.install();
  await page.reload();
  // The first check runs a few seconds after the app has started.
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await page.clock.fastForward(6_000);

  await expect(page.getByRole('region', { name: 'Update available' })).toHaveCount(0);
});
