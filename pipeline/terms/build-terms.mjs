/**
 * 步驟 7：名詞對照 → data/structures.json（docs/terminology.md 的流程 1–6）
 *
 * 執行（Node ≥ 22）：
 *   node pipeline/terms/build-terms.mjs \
 *     --naer pipeline/terms/naer.csv \
 *     --ta2  pipeline/terms/ta2.csv \
 *     --ids  pipeline/id_map.csv \
 *     --classify pipeline/classified.csv \
 *     [--version v1.0.0]
 *
 * 輸入契約（實際欄位名以下載檔為準，先在此處或 CSV 首行對齊）：
 *   naer.csv  樂詞網「人體解剖學英中對照名詞」：欄位 name_en, name_zh（多譯名以 ; 或 、 分隔）
 *   ta2.csv   TA2 名詞表：欄位 fma_id, name_la, name_en, name_en_fma（TA2 與 FMA 用詞不同時）
 *   id_map.csv 步驟 2 產出：name, id
 *   classified.csv 步驟 3 產出：name, id, layer, region, side, parent_id, adjacent_ids(;分隔), source
 *
 * 輸出：data/structures.json（schemas/structure.schema.json）
 *       pipeline/terms_todo.csv（查不到中文名、待人工決定的清單）
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(new URL('../../', import.meta.url))));

const args = process.argv.slice(2);
const pick = (flag, def) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : def);
const NAER = pick('--naer', 'pipeline/terms/naer.csv');
const TA2 = pick('--ta2', 'pipeline/terms/ta2.csv');
const IDS = pick('--ids', 'pipeline/id_map.csv');
const CLASSIFIED = pick('--classify', 'pipeline/classified.csv');
const VERSION = pick('--version', 'v1.0.0');

/** 標準化比對鍵：小寫、去連字號/空白/底線（terminology.md 第 3 步） */
function keyOf(name) {
  return name.toLowerCase().replace(/[-\s_]+/g, '');
}

/** 樂詞網查詢：先原文鍵，再試去尾複數 s（大於 4 字才去，避免誤傷短字） */
function lookupNaer(en) {
  const k = keyOf(en);
  return naer.get(k) ?? naer.get(k.length > 4 ? k.replace(/s$/, '') : k);
}

function readCsv(path) {
  const text = readFileSync(join(repoRoot, path), 'utf8').replace(/^﻿/, '');
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const cols = head.split(',').map((c) => c.trim());
  return lines.map((line) => {
    const cells = line.split(',');
    const row = {};
    cols.forEach((c, i) => (row[c] = (cells[i] ?? '').trim()));
    return row;
  });
}

// 樂詞網：英文名 → { first: 中文名, aliases: [其餘譯名] }
const naer = new Map();
for (const row of readCsv(NAER)) {
  const zh = (row.name_zh ?? '').split(/[;、]/).map((x) => x.trim()).filter(Boolean);
  if (!row.name_en || zh.length === 0) continue;
  const [first, ...aliases] = zh;
  naer.set(keyOf(row.name_en), { first, aliases });
}

// TA2：id → 拉丁/英文名
const ta2 = new Map();
for (const row of readCsv(TA2)) {
  if (row.fma_id) ta2.set(row.fma_id, row);
}

const structures = [];
const todo = ['name_en,id,reason'];

for (const row of readCsv(CLASSIFIED)) {
  const ta2row = ta2.get(row.id) ?? {};
  const nameEn = ta2row.name_en || row.name_en || '';
  const hit = lookupNaer(nameEn) ?? (row.name_en ? lookupNaer(row.name_en) : undefined);

  let nameZh = '';
  let source = 'manual';
  let aliases;
  if (hit) {
    nameZh = hit.first;
    aliases = hit.aliases;
    source = 'naer';
  } else if (row.name_zh) {
    // classified.csv 已帶 cnterm-converted 結果（術語流程第 4 步，人工確認後）
    nameZh = row.name_zh;
    source = 'cnterm-converted';
  } else {
    todo.push(`${nameEn || row.name},${row.id},naer+cnterm 皆查無`);
  }

  const entry = {
    id: row.id,
    name_zh: nameZh,
    name_zh_source: source,
    name_en: nameEn || row.name_en,
    layer: row.layer,
    region: row.region,
    side: row.side,
    parent_id: row.parent_id ? row.parent_id : null,
    mesh: `${row.region.split('/')[0]}_${row.layer}.glb#${row.id}`,
    source: row.source || 'z-anatomy',
  };
  if (ta2row.name_la) entry.name_la = ta2row.name_la;
  if (ta2row.name_en_fma) entry.name_en_fma = ta2row.name_en_fma;
  if (aliases && aliases.length > 0) entry.aliases_zh = aliases;
  if (row.adjacent_ids) entry.adjacent_ids = row.adjacent_ids.split(';').filter(Boolean);
  structures.push(entry);
}

// 同 id 加左右後綴（schema 允許 _L/_R）時，介面顯示自動加左右前綴（術語流程第 6 步）
writeFileSync(
  join(repoRoot, 'data', 'structures.json'),
  JSON.stringify({ version: VERSION, structures }, null, 2) + '\n',
);
writeFileSync(join(repoRoot, 'pipeline', 'terms_todo.csv'), todo.join('\n') + '\n');

const withZh = structures.filter((s) => s.name_zh).length;
console.log(`structures.json：${structures.length} 筆（${withZh} 筆有中文名，${todo.length - 1} 筆待人工）`);
console.log('下一步：npm run validate:data');
