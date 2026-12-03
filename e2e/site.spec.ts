import { expect, test } from '@playwright/test';

test.describe('site smoke & wishlist E2E', () => {
  test('home page renders devops intro and links to wishlist without legacy pages', async ({
    page,
  }) => {
    await page.route('**/api/live/state', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          presence: {
            totalOnline: 2,
            guestsCount: 1,
            users: [
              {
                githubId: 42,
                login: 'octocat',
                avatarUrl: 'https://avatars.githubusercontent.com/u/583231?v=4',
                page: '/wishlist',
              },
            ],
          },
          messages: [
            {
              id: 1,
              githubId: 42,
              login: 'octocat',
              avatarUrl: 'https://avatars.githubusercontent.com/u/583231?v=4',
              message: 'с наступающим!',
              createdAt: '2026-12-03T18:00:00.000Z',
            },
          ],
        }),
      });
    });

    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: null, isOwner: false, ownerGithubId: 105206420 }),
      });
    });

    await page.goto('/');

    await expect(page.getByRole('heading', { name: /xdearboy/i })).toBeVisible();
    await expect(page.locator('a[href="/wishlist"]')).toBeVisible();
    await expect(page.locator('a[href="/facts"]')).toHaveCount(0);
    await expect(page.locator('a[href="/degens"]')).toHaveCount(0);

    const winterBtn = page.getByRole('button', { name: /новогодний режим/i });
    await expect(winterBtn).toBeVisible();
    const initialPressed = await winterBtn.getAttribute('aria-pressed');
    if (initialPressed !== 'true') {
      await winterBtn.click();
    }

    const gnomeBtn = page.getByRole('button', { name: /поговорить с гномом/i });
    await expect(gnomeBtn).toBeVisible();
    await gnomeBtn.click();
    await page.getByRole('button', { name: /сколько до нг и др/i }).click();
    await expect(page.getByText(/29 декабря/)).toBeVisible();
    await page.getByRole('button', { name: /закрыть диалог с гномом/i }).click();

    const liveBtn = page.getByRole('button', { name: /открыть онлайн-чат/i });
    await expect(liveBtn).toContainText(/2 онлайн/);
    await liveBtn.click();
    await expect(page.getByText('@octocat').first()).toBeVisible();
    await expect(page.getByText('с наступающим!')).toBeVisible();
    await page
      .getByRole('button', { name: /свернуть онлайн-чат/i })
      .first()
      .click();

    const treeBtn = page.getByRole('button', { name: 'Happy New Year' });
    await treeBtn.scrollIntoViewIfNeeded();
    await treeBtn.click();
    await expect(page.locator('body > canvas.fixed')).toHaveCount(1);

    await winterBtn.click();
    await expect(winterBtn).toHaveAttribute('aria-pressed', 'false');
  });

  test('wishlist tier list filters occasions, hides S+ on new year, and handles reservations', async ({
    page,
  }) => {
    const reservations: Array<{
      itemId: string;
      reservedBy: string | null;
      githubId: number | null;
      login: string | null;
      avatarUrl: string | null;
      createdAt: string;
    }> = [];

    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: null, isOwner: false, ownerGithubId: 105206420 }),
      });
    });

    await page.route('**/api/wishlist/reservations', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ reservations }),
        });
        return;
      }

      const payload = route.request().postDataJSON() as { itemId: string; reservedBy?: string };
      const created = {
        itemId: payload.itemId,
        reservedBy: payload.reservedBy ?? null,
        githubId: null,
        login: null,
        avatarUrl: null,
        createdAt: '2026-12-03T12:00:00.000Z',
      };
      reservations.push(created);

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ ...created, cancelToken: 'e2e-token' }),
      });
    });

    await page.route('**/api/wishlist/reservations/*', async (route) => {
      const itemId = route.request().url().split('/').pop();
      const idx = reservations.findIndex((r) => r.itemId === itemId);
      if (idx >= 0) reservations.splice(idx, 1);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.goto('/wishlist');

    await expect(page.getByText('S+', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Fujifilm X-E5/i })).toBeVisible();

    const filterNav = page.getByRole('navigation');
    await filterNav.getByRole('button', { name: /новый год/i }).click();
    await expect(page).toHaveURL(/\?occasion=new_year/);
    await expect(page.getByRole('button', { name: /Fujifilm X-E5/i })).toHaveCount(0);
    await expect(page.getByText('S+', { exact: true })).toHaveCount(0);

    await filterNav.getByRole('button', { name: /др/i }).click();
    await expect(page).toHaveURL(/\?occasion=birthday/);
    await page.getByRole('button', { name: /Fujifilm X-E5/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByPlaceholder(/имя/i).fill('тест');
    await dialog.getByRole('button', { name: /забронировать/i }).click();

    await expect(dialog.getByRole('button', { name: /снять бронь/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await filterNav.getByRole('button', { name: /только свободные/i }).click();
    await expect(page).toHaveURL(/available=1/);
    await expect(page.getByRole('button', { name: /Fujifilm X-E5/i })).toHaveCount(0);

    await filterNav.getByRole('button', { name: /только свободные/i }).click();
    await page.getByRole('button', { name: /Fujifilm X-E5/i }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /снять бронь/i }).click();
    await expect(dialog.getByRole('button', { name: /забронировать/i })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('renders 404 page for unknown route', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
