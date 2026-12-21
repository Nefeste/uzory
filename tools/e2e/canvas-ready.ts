import type { Page } from 'playwright';

/** Палитра может появиться раньше канвы. Ждём, пока придёт масштаб из StitchCanvas
 * и экран скроет от диктора надпись о загрузке. Само обучение может быть выключено. */
export async function canvasReady(page: Page) {
  await page.getByTestId('canvas').locator('[aria-hidden="true"]').getByText('Загрузка…')
    .waitFor({ state: 'attached', timeout: 15_000 });
}
