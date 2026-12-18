/**
 * 建置產物瀏覽器煙霧測試（headless Chromium）：
 * 載入頁面 → 等 3D 模型載完 → 逐項驗證 FR-01～FR-18、FR-21～22 的介面行為 → 截圖存證。
 *
 * 執行：node tests/smoke.preview.mjs [port]（需先 npm run build && vite preview）
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => consoleErrors.push(String(err)));

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });

  // FR-02/03：右側三張分層卡＋X 光卡（筋膜＋神經層在有資料時啟用——階段 2 起）
  await page.waitForSelector('.layer-card', { timeout: 15000 });
  const layerCards = await page.locator('.layer-controls .layer-card:not(.xray-card)').count();
  record('FR-02 分層卡數量=3', layerCards === 3, `實際 ${layerCards}`);
  const fasciaSwitch = page
    .locator('.layer-controls .layer-card:not(.xray-card)')
    .nth(2)
    .locator('input[type=checkbox]');
  const fasciaEnabled = !(await fasciaSwitch.isDisabled());
  const fasciaOffByDefault = !(await fasciaSwitch.isChecked());
  record('FR-02 筋膜＋神經層有資料→可開關（預設關）', fasciaEnabled && fasciaOffByDefault);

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
  await page.waitForTimeout(300);

  // FR-12：開啟筋膜＋神經層（補載神經檔案）→ 搜尋坐骨神經 → 點選顯示名稱
  await page
    .locator('.layer-controls .layer-card:not(.xray-card)')
    .nth(2)
    .locator('.switch')
    .click();
  await page.waitForSelector('.loading-overlay', { timeout: 8000 }).catch(() => {});
  await page.waitForSelector('.loading-overlay', { state: 'detached', timeout: 30000 });
  await page.fill('input[type=search]', '坐骨神經');
  await page.waitForSelector('.search-results button', { timeout: 5000 });
  const nerveHits = await page.locator('.search-results button').count();
  record('FR-12 搜尋神經有候選', nerveHits >= 2, `候選 ${nerveHits}`);
  await page.locator('.search-results button').first().click();
  await page.waitForSelector('.info-panel', { timeout: 8000 });
  const nerveInfo = await page.locator('.info-panel').innerText();
  record(
    'FR-12 神經可點選並顯示名稱',
    nerveInfo.includes('坐骨神經') && nerveInfo.includes('Sciatic'),
    nerveInfo.split('\n')[0],
  );
  await page.screenshot({ path: resolve(shotDir, '09-nerve.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // FR-13：筋膜殼（與神經同一張「筋膜＋神經」卡，已開啟）→ 殼可點選、滑桿可調
  await page.fill('input[type=search]', '胸腰筋膜');
  await page.waitForSelector('.search-results button', { timeout: 5000 });
  const shellHits = await page.locator('.search-results button').count();
  record('FR-13 搜尋筋膜殼有候選', shellHits >= 3, `候選 ${shellHits}`);
  await page.locator('.search-results button').first().click();
  await page.waitForSelector('.info-panel', { timeout: 8000 });
  const shellInfo = await page.locator('.info-panel').innerText();
  record(
    'FR-13 筋膜殼可點選並顯示名稱',
    shellInfo.includes('胸腰筋膜') && shellInfo.includes('Thoracolumbar'),
    shellInfo.split('\n')[0],
  );
  const fasciaSlider = page.locator('.layer-card', { hasText: '筋膜＋神經' }).locator('input[type=range]');
  const fBefore = await fasciaSlider.inputValue();
  await fasciaSlider.fill('80');
  const fAfter = await fasciaSlider.inputValue();
  record('FR-13 筋膜層透明度滑桿即時更新', fBefore !== fAfter, `${fBefore}→${fAfter}`);
  await page.screenshot({ path: resolve(shotDir, '10-fascia-shell.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // FR-14：筋膜線面板——13 條線逐條開關＋點選顯示線名/實證/出處
  const lineRows = await page.locator('.fascia-panel .line-row').count();
  record('FR-14 筋膜線面板列出 13 條線', lineRows === 13, `列 ${lineRows}`);
  const badge = await page
    .locator('.line-row', { hasText: '後斜吊帶' })
    .first()
    .locator('.ev-badge')
    .innerText();
  record('FR-14 吊帶標示未審查等級', badge.includes('未審查'), badge);
  await page.locator('.line-row', { hasText: '淺背線' }).locator('.line-info-btn').click();
  await page.waitForSelector('.info-panel.line-info', { timeout: 8000 });
  const lineInfo = await page.locator('.info-panel.line-info').innerText();
  record(
    'FR-14 點選線顯示線名＋經過結構＋實證＋出處',
    lineInfo.includes('淺背線') &&
      lineInfo.includes('經過的結構') &&
      lineInfo.includes('實證') &&
      lineInfo.includes('Wilke'),
    lineInfo.split('\n')[0],
  );
  await page.screenshot({ path: resolve(shotDir, '11-fascia-line.png') });
  const sblSwitch = page.locator('.line-row', { hasText: '淺背線' }).locator('input[type=checkbox]');
  await sblSwitch.uncheck();
  await page.waitForTimeout(400);
  const lineShot = resolve(shotDir, '12-line-off.tmp.png');
  await page.locator('canvas').first().screenshot({ path: lineShot });
  record(
    'FR-14 逐條開關：關閉一條線後仍持續渲染',
    !(await sblSwitch.isChecked()) && statSync(lineShot).size > 50_000,
    `canvas ${statSync(lineShot).size} bytes`,
  );
  await sblSwitch.check();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // FR-10：X 光模式（菲涅耳邊緣光）開啟，畫面仍持續輸出
  await page.locator('.xray-card .switch').click();
  await page.waitForTimeout(700);
  const xrayOn = await page.locator('.xray-card input[type=checkbox]').isChecked();
  const xrayShot = resolve(shotDir, '07-xray.tmp.png');
  await page.locator('canvas').first().screenshot({ path: xrayShot });
  const xrayBytes = statSync(xrayShot).size;
  record('FR-10 X 光模式開啟且持續渲染', xrayOn && xrayBytes > 50_000, `canvas ${xrayBytes} bytes`);
  await page.screenshot({ path: resolve(shotDir, '07-xray.png') });

  // FR-11：冠狀剖面開啟＋拖曳位置（保留平面原點側）
  await page.locator('.clip-row').nth(1).locator('input[type=checkbox]').check();
  const clipSlider = page.locator('.clip-row').nth(1).locator('input[type=range]');
  await clipSlider.fill('-5'); // 切面往前移 5cm
  await page.waitForTimeout(600);
  const clipOn = await page.locator('.clip-row').nth(1).locator('input[type=checkbox]').isChecked();
  const clipVal = await clipSlider.inputValue();
  record('FR-11 冠狀剖面開啟並拖曳位置', clipOn && clipVal === '-5', `滑桿 ${clipVal}`);
  await page.screenshot({ path: resolve(shotDir, '08-clip.png') });

  // 階段 2 標準（自動部分）：三層全開＋X 光＋任意透明度，旋轉約 2 秒無錯誤
  // （完整 10 秒無排序閃爾的視覺判定屬實機人工驗收）
  const cvs = page.locator('canvas').first();
  const box = await cvs.boundingBox();
  if (box) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 0; i < 8; i++) {
      await page.mouse.move(cx + Math.cos(i) * 120, cy + Math.sin(i * 1.3) * 60);
      await page.waitForTimeout(220);
    }
    await page.mouse.up();
  }
  const rotShot = resolve(shotDir, '13-rotate-stability.tmp.png');
  await page.locator('canvas').first().screenshot({ path: rotShot });
  record('階段2：三層＋X光旋轉後仍持續渲染', statSync(rotShot).size > 50_000);
  await page.locator('.xray-card .switch').click(); // 關閉 X 光，還原
  await page.locator('.clip-row').nth(1).locator('input[type=checkbox]').uncheck();

  // ---- 階段 4：意象訓練 ----

  // FR-15 收藏視角：收藏 → 重新整理後仍在 → 套用 → 改名 → 刪除（IndexedDB）
  await page.locator('.trainbar button', { hasText: '收藏視角' }).click();
  await page.waitForSelector('.view-shelf', { timeout: 5000 });
  await page.fill('.view-save-row input', '煙霧測試視角');
  await page.locator('.view-save-row button', { hasText: '收藏' }).click();
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.layer-card', { timeout: 15000 });
  await page.waitForSelector('.loading-overlay', { state: 'detached', timeout: 30000 });
  await page.locator('.trainbar button', { hasText: '收藏視角' }).click();
  await page.waitForSelector('.view-shelf', { timeout: 5000 });
  const viewCount = await page.locator('.view-row').count();
  record('FR-15 收藏視角重新整理後仍在', viewCount === 1, `列 ${viewCount}`);
  await page.locator('.view-row .view-name').click(); // 套用
  await page.waitForTimeout(800);
  const applyShot = resolve(shotDir, '14-view-apply.tmp.png');
  await page.locator('canvas').first().screenshot({ path: applyShot });
  record('FR-15 套用收藏視角後仍渲染', statSync(applyShot).size > 50_000, `canvas ${statSync(applyShot).size} bytes`);
  await page.locator('.view-row .icon-btn').nth(0).click(); // ✎ 改名
  await page.fill('.view-rename-input', '骨盆前視');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const renamedText = await page.locator('.view-row .view-name').innerText();
  record('FR-15 收藏視角可改名', renamedText.includes('骨盆前視'), renamedText);
  await page.locator('.view-row .icon-btn').nth(1).click(); // ✕ 刪除
  await page.waitForTimeout(300);
  record('FR-15 收藏視角可刪除', (await page.locator('.view-row').count()) === 0);

  // FR-16 掃描路線：內建列出；自訂建／加站／秒數；播放完整練習；暫停／跳站／結束
  await page.locator('.trainbar button', { hasText: '掃描練習' }).click();
  await page.waitForSelector('.route-panel', { timeout: 5000 });
  const builtinRow = page.locator('.route-row', { hasText: '足底到頭頂' });
  record('FR-16 內建路線列出', (await builtinRow.count()) === 1);
  await page.fill('.route-new-row input', '快速測試');
  await page.locator('.route-new-row button', { hasText: '新增路線' }).click();
  await page.waitForSelector('.route-editor', { timeout: 5000 });
  await page.fill('.station-add input[type=search]', '橫膈');
  await page.waitForSelector('.station-add-results button', { timeout: 5000 });
  await page.locator('.station-add-results button').first().click();
  await page.waitForSelector('.station-row', { timeout: 5000 });
  const secInput = page.locator('.station-row .station-seconds input');
  await secInput.fill('1');
  record('FR-16 可建立自訂路線並設定每站秒數', (await secInput.inputValue()) === '1');
  await page.locator('.route-play-big').click(); // 播放完整練習（1 站 1 秒）
  await page.waitForSelector('.scan-overlay', { timeout: 5000 });
  const soloOverlay = await page.locator('.scan-overlay').innerText();
  await page.waitForSelector('.scan-overlay', { state: 'detached', timeout: 10000 });
  record(
    '階段4標準：完整跑完一次掃描練習（播完回全身）',
    soloOverlay.includes('橫膈') && (await page.locator('.scan-overlay').count()) === 0,
  );
  await page.locator('.trainbar button', { hasText: '掃描練習' }).click();
  await builtinRow.locator('button', { hasText: '播放' }).click();
  await page.waitForSelector('.scan-overlay', { timeout: 5000 });
  await page.screenshot({ path: resolve(shotDir, '12-scan-player.png') });
  const st1 = await page.locator('.scan-overlay .scan-station').innerText();
  await page.locator('.scan-controls button').nth(1).click(); // ⏸ 暫停
  const midBtn = await page.locator('.scan-controls button').nth(1).innerText();
  record('FR-16 播放可暫停', midBtn.includes('▶'));
  await page.locator('.scan-controls button').nth(1).click(); // ▶ 繼續
  await page.locator('.scan-controls button').nth(2).click(); // ⏭ 跳站
  await page.waitForTimeout(300);
  const st2 = await page.locator('.scan-overlay .scan-station').innerText();
  record('FR-16 播放可跳站', st1 !== st2, `${st1} → ${st2}`);
  await page.locator('.scan-controls button').nth(3).click(); // ⏹ 結束
  await page.waitForSelector('.scan-overlay', { state: 'detached', timeout: 5000 });
  record('FR-16 播放可結束', true);

  // FR-21 語音：偵測結果兩案——無中文語音 → 顯示提示（僅文字）；有 → 可用。
  // （無語音分支在單元測試以假 speechSynthesis 決定性覆蓋；此處驗證實機行為）
  await page.locator('.trainbar button', { hasText: '語音' }).first().click();
  await page.waitForSelector('.speech-pop', { timeout: 5000 });
  let zhVoice = null;
  for (let i = 0; i < 40 && zhVoice === null; i++) {
    zhVoice = await page.locator('.speech-pop').getAttribute('data-zh-voice');
    if (zhVoice === null) await page.waitForTimeout(250);
  }
  if (zhVoice === 'false') {
    const warnVisible = await page.locator('.speech-pop .warn').isVisible();
    record('FR-21 無中文語音時顯示提示（僅文字）', warnVisible);
  } else {
    record('FR-21 偵測到中文語音（本機語音可用）', zhVoice === 'true', `data-zh-voice=${zhVoice}`);
  }
  const rateSlider = page.locator('.speech-pop input[type=range]');
  await rateSlider.fill('1.2');
  record('FR-21 語速可調', (await rateSlider.inputValue()) === '1.2');
  await page.locator('.trainbar button', { hasText: '語音' }).first().click(); // 收起

  // FR-22 筆記：點選顯示筆記數＋最新一則；新增；匯出 JSON；匯入（同 id 不重複）
  await page.fill('input[type=search]', '髂腰');
  await page.waitForSelector('.search-results button', { timeout: 5000 });
  await page.locator('.search-results button').first().click();
  await page.waitForSelector('.info-panel', { timeout: 8000 });
  const noteCount0 = await page.locator('.note-summary-count').innerText();
  record('FR-22 點選結構顯示筆記數', noteCount0.includes('筆記'), noteCount0);
  await page.locator('.note-summary button', { hasText: '筆記' }).click();
  await page.waitForSelector('.notes-panel', { timeout: 5000 });
  await page.fill('.note-add textarea', '左側較緊，熱身後改善');
  await page.fill('.note-add-row input', '緊繃, 左側');
  await page.locator('.note-add-row button', { hasText: '新增筆記' }).click();
  await page.waitForSelector('.note-card', { timeout: 5000 });
  const noteCount1 = await page.locator('.note-summary-count').innerText();
  const latestText = await page.locator('.note-summary-latest').innerText();
  record(
    'FR-22 新增後顯示筆記數與最新一則',
    noteCount1.includes('1') && latestText.includes('熱身'),
    noteCount1,
  );
  const dlPromise = page.waitForEvent('download', { timeout: 8000 });
  await page.locator('.note-io button', { hasText: '匯出 JSON' }).click();
  const dl = await dlPromise;
  const exportPath = resolve(shotDir, 'notes-export.tmp.json');
  await dl.saveAs(exportPath);
  const exported = JSON.parse(readFileSync(exportPath, 'utf8'));
  record('FR-22 筆記可匯出 JSON', exported.kind === 'notes' && exported.notes.length >= 1);
  // 匯入：以匯出檔改 id 造一則外來筆記 → 新增 1；再匯入同檔 → 略過 1（同 id 不重複）
  const importPath = resolve(shotDir, 'notes-import.tmp.json');
  writeFileSync(
    importPath,
    JSON.stringify({
      notes: [
        { ...exported.notes[0], id: 'note-smoke-external', content: '外部匯入筆記', tags: ['外來'] },
      ],
    }),
  );
  const fc1 = page.waitForEvent('filechooser');
  await page.locator('.note-io button', { hasText: '匯入 JSON' }).click();
  await (await fc1).setFiles(importPath);
  await page.waitForSelector('.note-io-message', { timeout: 5000 });
  const msg1 = await page.locator('.note-io-message').innerText();
  record('FR-22 可從 JSON 匯入', msg1.includes('新增 1'), msg1);
  const fc2 = page.waitForEvent('filechooser');
  await page.locator('.note-io button', { hasText: '匯入 JSON' }).click();
  await (await fc2).setFiles(importPath);
  await page.waitForTimeout(600);
  const msg2 = await page.locator('.note-io-message').innerText();
  record('FR-22 同 id 筆記匯入不重複', msg2.includes('新增 0') && msg2.includes('略過 1'), msg2);
  await page.locator('.notes-panel button', { hasText: '關閉' }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // FR-17 呼吸動畫：開關＋節奏可調（吸／吐秒數），開啟後持續渲染
  await page.locator('.trainbar button', { hasText: '呼吸' }).first().click();
  await page.waitForSelector('.breath-pop', { timeout: 5000 });
  await page.locator('.breath-pop input[type=checkbox]').check();
  const inhaleSlider = page.locator('.breath-pop input[type=range]').nth(0);
  const exhaleSlider = page.locator('.breath-pop input[type=range]').nth(1);
  await inhaleSlider.fill('6');
  await exhaleSlider.fill('2');
  const rhythmOk =
    (await inhaleSlider.inputValue()) === '6' && (await exhaleSlider.inputValue()) === '2';
  await page.waitForTimeout(1200);
  const breathShot = resolve(shotDir, '13-breath.tmp.png');
  await page.locator('canvas').first().screenshot({ path: breathShot });
  record(
    'FR-17 呼吸動畫節奏可調且持續渲染',
    rhythmOk && statSync(breathShot).size > 50_000,
    `canvas ${statSync(breathShot).size} bytes`,
  );
  await page.screenshot({ path: resolve(shotDir, '13-breath.png') });
  await page.locator('.breath-pop input[type=checkbox]').uncheck();
  await page.locator('.trainbar button', { hasText: '呼吸' }).first().click(); // 收起

  // FR-18 第一人稱視角：進入渲染、Esc 退出後仍渲染
  await page.locator('.trainbar button', { hasText: '體內視角' }).first().click();
  await page.waitForSelector('.fp-indicator', { timeout: 5000 });
  await page.waitForTimeout(800);
  const fpShot = resolve(shotDir, '15-fp.tmp.png');
  await page.locator('canvas').first().screenshot({ path: fpShot });
  record('FR-18 進入體內視角並渲染', statSync(fpShot).size > 50_000, `canvas ${statSync(fpShot).size} bytes`);
  await page.screenshot({ path: resolve(shotDir, '14-first-person.png') });
  await page.keyboard.press('Escape'); // FR-18 退出
  await page.waitForTimeout(700);
  const exitShot = resolve(shotDir, '15-fp-exit.tmp.png');
  await page.locator('canvas').first().screenshot({ path: exitShot });
  record(
    'FR-18 Esc 退出體內視角後仍渲染',
    (await page.locator('.fp-indicator').count()) === 0 && statSync(exitShot).size > 50_000,
  );

  // FR-19 姿勢切換：4 個姿勢晶片；切換（600ms 補間）後持續渲染；可回站姿
  const poseChips = page.locator('.pose-panel .pose-chips button');
  const chipCount = await poseChips.count();
  record('FR-19 姿勢面板列出預設姿勢（≥3）', chipCount >= 3, `晶片 ${chipCount}`);
  await poseChips.filter({ hasText: '手臂上舉' }).click();
  await page.waitForTimeout(900); // 補間 600ms + 餘裕
  const armShot = resolve(shotDir, '15-pose-arms-up.png');
  await page.locator('canvas').first().screenshot({ path: armShot });
  record(
    'FR-19 手臂上舉切換後仍渲染（平滑過渡無錯誤）',
    statSync(armShot).size > 50_000,
    `canvas ${statSync(armShot).size} bytes`,
  );
  await poseChips.filter({ hasText: '深蹲' }).click();
  await page.waitForTimeout(900);
  const squatShot = resolve(shotDir, '16-pose-squat.png');
  await page.locator('canvas').first().screenshot({ path: squatShot });
  record('FR-19 深蹲切換後仍渲染', statSync(squatShot).size > 50_000, `canvas ${statSync(squatShot).size} bytes`);
  await poseChips.filter({ hasText: '站姿' }).click();
  await page.waitForTimeout(900);
  const backShot = resolve(shotDir, '16-pose-back.tmp.png');
  await page.locator('canvas').first().screenshot({ path: backShot });
  record('FR-19 切回站姿後仍渲染', statSync(backShot).size > 50_000);

  // FR-20 收縮標示：選肌肉 → 標示收縮中 → 面板列出 → 取消
  await page.fill('input[type=search]', '股四頭肌');
  await page.waitForSelector('.search-results button', { timeout: 5000 });
  await page.locator('.search-results button').first().click();
  await page.waitForSelector('.info-panel', { timeout: 8000 });
  const markBtn = page.locator('.info-panel button', { hasText: '標示收縮中' });
  await markBtn.click();
  await page.waitForTimeout(400);
  const contractedRows = await page.locator('.contracted-row').count();
  const unmarkVisible = await page.locator('.info-panel button', { hasText: '取消收縮' }).isVisible();
  record(
    'FR-20 肌肉可標示收縮中（面板列出、可取消）',
    contractedRows === 1 && unmarkVisible,
    `收縮列 ${contractedRows}`,
  );
  const contractShot = resolve(shotDir, '17-contraction.png');
  await page.locator('canvas').first().screenshot({ path: contractShot });
  record('FR-20 收縮標示後持續渲染', statSync(contractShot).size > 50_000, `canvas ${statSync(contractShot).size} bytes`);
  await page.locator('.info-panel button', { hasText: '取消收縮' }).click();
  await page.waitForTimeout(300);
  record('FR-20 取消收縮後清單清空', (await page.locator('.contracted-row').count()) === 0);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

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
