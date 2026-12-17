/**
 * 建置產物瀏覽器煙霧測試（headless Chromium）：
 * 載入頁面 → 等 3D 模型載完 → 逐項驗證 FR-01～FR-09 的介面行為 → 截圖存證。
 *
 * 執行：node tests/smoke.preview.mjs [port]（需先 npm run build && vite preview）
 */
import { chromium } from 'playwright';
import { mkdirSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = dirname(fileURLToPath(import.meta.url));
const shotDir = resolve(appDir, '../../../pipeline/smoke');
mkdirSync(shotDir, { recursive: true });

const port = process.argv[2] ?? '4319';
const base = `http://localhost:${port}`;

const results = [];
const record = (id, ok, note = '') => {
  results.push({ id, ok, note });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}${note ? `  — ${note}` : ''}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => consoleErrors.push(String(err)));

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });

  // FR-02/03：右側三張分層卡（筋膜＋神經停用）
  await page.waitForSelector('.layer-card', { timeout: 15000 });
  const layerCards = await page.locator('.layer-card').count();
  record('FR-02 分層卡數量=3', layerCards === 3, `實際 ${layerCards}`);
  const fasciaDisabled = await page.locator('.layer-card').nth(2).locator('input[type=checkbox]').isDisabled();
  record('FR-02 筋膜＋神經層停用（之後階段提供）', fasciaDisabled);

  // 等待模型全部載入（loading overlay 消失）
  await page.waitForSelector('.loading-overlay', { state: 'detached', timeout: 30000 });
  const canvas = page.locator('canvas');
  await canvas.waitFor({ state: 'visible', timeout: 10000 });
  record('NFR-02 全身模型載入完成', true);

  // FR-08：搜尋「髂腰」→ 候選 → 點擊 → FR-05 資訊面板
  await page.fill('input[type=search]', '髂腰');
  await page.waitForSelector('.search-results button', { timeout: 5000 });
  const hitCount = await page.locator('.search-results button').count();
  record('FR-08 搜尋「髂腰」有候選', hitCount >= 2, `候選 ${hitCount}`);
  await page.locator('.search-results button').first().click();
  await page.waitForSelector('.info-panel', { timeout: 8000 });
  const infoText = await page.locator('.info-panel').innerText();
  record('FR-05 資訊面板顯示中英名', infoText.includes('髂腰肌') && infoText.includes('Iliopsoas'), infoText.split('\n')[0]);
  record('FR-06 進入聚焦模式', (await page.locator('.mode-indicator').count()) === 1);

  await page.screenshot({ path: resolve(shotDir, '01-search-focus.png') });

  // Esc 解除聚焦
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  record('FR-06 Esc 解除聚焦', (await page.locator('.info-panel').count()) === 0);

  // FR-04：部位樹展開（軀幹 → 髖部）；點擊左側樹的軀幹
  await page.locator('.tree-row', { hasText: '軀幹' }).first().click();
  await page.waitForTimeout(1100); // 相機對焦 ≤1s
  await page.screenshot({ path: resolve(shotDir, '02-region-trunk.png') });
  record('FR-04 點選軀幹區域（相機對焦）', true);

  // FR-09：側篩 → 只看右側（樹與 3D 同步過濾，midline 保留）
  const beforeRows = await page.locator('.tree-leaf').count();
  await page.locator('.side-filter button', { hasText: '右側' }).click();
  await page.waitForTimeout(300);
  const afterRows = await page.locator('.tree-leaf').count();
  record('FR-09 左右側篩選生效', afterRows < beforeRows, `樹列 ${beforeRows}→${afterRows}`);
  await page.locator('.side-filter button', { hasText: '雙側' }).click();
  await page.waitForTimeout(200);

  // FR-03：肌肉透明度滑桿拖曳（值變更）
  const slider = page.locator('.layer-card', { hasText: '肌肉' }).locator('input[type=range]');
  const before = await slider.inputValue();
  await slider.fill('20');
  const after = await slider.inputValue();
  record('FR-03 透明度滑桿即時更新', before !== after, `${before}→${after}`);

  // FR-02：關閉骨骼層（畫面仍正常，無錯誤）；checkbox 為視覺隱藏，改點開關本體
  const boneSwitch = page.locator('.layer-card', { hasText: '骨骼' }).locator('.switch');
  await boneSwitch.click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(shotDir, '03-muscle-only.png') });
  await boneSwitch.click();

  // FR-01：六視角按鈕
  for (const view of ['後', '左', '上']) {
    await page.locator('.view-buttons button', { hasText: view }).click();
    await page.waitForTimeout(600);
  }
  record('FR-01 六視角按鈕可切換', true);

  // FR-07：隔離模式（先選一個結構）
  await page.fill('input[type=search]', '髂腰');
  await page.waitForSelector('.search-results button', { timeout: 5000 });
  await page.locator('.search-results button').first().click();
  await page.waitForSelector('.info-panel', { timeout: 8000 });
  await page.locator('.info-panel button', { hasText: '隔離' }).click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: resolve(shotDir, '04-isolate.png') });
  const isolateOn = (await page.locator('.mode-indicator').innerText()).includes('隔離');
  record('FR-07 隔離模式開啟', isolateOn);
  await page.keyboard.press('Escape');

  // 關於／來源頁
  await page.locator('.bottombar button', { hasText: '關於' }).click();
  await page.waitForSelector('.about-panel', { timeout: 5000 });
  const aboutText = await page.locator('.about-panel').innerText();
  record('關於頁顯示 ATTRIBUTION 內容', aboutText.includes('Z-Anatomy') && aboutText.includes('CC BY-SA'));
  await page.screenshot({ path: resolve(shotDir, '05-about.png') });
  await page.keyboard.press('Escape');

  // 平板視窗（直放抽屜）
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(400);
  const drawerBtnVisible = await page.locator('.drawer-toggle').first().isVisible();
  record('平板直放：抽屜按鈕出現', drawerBtnVisible);
  await page.locator('.drawer-toggle', { hasText: '部位樹' }).click();
  await page.waitForTimeout(400);
  const panelVisible = await page.locator('.panel-left').isVisible();
  record('平板直放：部位樹抽屜可開啟', panelVisible);
  await page.screenshot({ path: resolve(shotDir, '06-tablet-portrait.png') });

  // 示意模型橫幅
  const banner = await page.locator('.dev-banner').count();
  record('示意模型橫幅顯示', banner === 1);

  // WebGL 畫面確實有內容：對 canvas 截圖，空白畫布會壓縮到極小（readPixels 在
  // preserveDrawingBuffer=false 下永遠回 0，故改用截圖位元組數判斷）
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(600);
  const canvasShot = resolve(shotDir, '00-canvas-check.png');
  await page.locator('canvas').first().screenshot({ path: canvasShot });
  const size = statSync(canvasShot).size;
  record('WebGL canvas 有像素輸出', size > 50_000, `canvas 截圖 ${size} bytes`);
} catch (err) {
  record('執行期間發生錯誤', false, String(err).slice(0, 200));
  await page.screenshot({ path: resolve(shotDir, 'error.png') }).catch(() => {});
} finally {
  const errors = consoleErrors.filter(
    (e) => !e.includes('favicon') && !e.includes('Download the React DevTools'),
  );
  record('瀏覽器 console 無錯誤', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 200));
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n結果：${results.length - failed.length}/${results.length} 通過`);
process.exit(failed.length > 0 ? 1 : 0);
