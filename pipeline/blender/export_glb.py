"""步驟 3–5：依 classify_rules.yaml 分類、清理減面、依「部位 × 層」匯出 glb

屬 asset-pipeline.md 的第 3、4、5 步。

執行（需 Blender 4.x，且 Blender 的 Python 已裝 PyYAML：
  `<blender目錄>/<python>/bin/python -m pip install pyyaml`）：
  blender --background <來源.blend> --python pipeline/blender/export_glb.py -- \
      --rules pipeline/blender/classify_rules.yaml \
      --ids pipeline/id_map.csv \
      --staging pipeline/staging

前置：pipeline/id_map.csv 已完成 FMA 對照（步驟 2），欄位 name, id
  （id 形如 FMA12345 或 EX-xxx，見 schemas/structure.schema.json）。

產出：pipeline/staging/{region}_{layer}.glb
  每個結構一個節點、節點名稱＝結構 id；不匯出材質（顏色由網頁端指定）。
之後交 pipeline/compress/compress.mjs 做步驟 6（Draco＋manifest）。
"""

import csv
import os
import re
import sys

import bpy

try:
    import yaml
except ImportError:
    sys.exit("export_glb.py 需要 PyYAML：請在 Blender 的 Python 執行 "
             "`python -m pip install pyyaml`")


def script_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    def pick(flag, default):
        return argv[argv.index(flag) + 1] if flag in argv else default
    return (pick("--rules", "pipeline/blender/classify_rules.yaml"),
            pick("--ids", "pipeline/id_map.csv"),
            pick("--staging", "pipeline/staging"))


RULES_PATH, IDS_PATH, STAGING = script_args()
with open(RULES_PATH, encoding="utf-8") as f:
    rules_doc = yaml.safe_load(f)

# name → 結構 id（步驟 2 的產出）
name_to_id = {}
with open(IDS_PATH, encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        name_to_id[row["name"].strip()] = row["id"].strip()

exclude_res = [re.compile(r["name_pattern"], re.IGNORECASE) for r in rules_doc.get("exclude", [])]
rule_res = [(re.compile(r["name_pattern"], re.IGNORECASE), r) for r in rules_doc["rules"]]
side_cfg = rules_doc.get("side", {})
left_res = [re.compile(p, re.IGNORECASE) for p in side_cfg.get("left_patterns", [])]
right_res = [re.compile(p, re.IGNORECASE) for p in side_cfg.get("right_patterns", [])]
dec = rules_doc.get("decimate", {})
keep_below = int(dec.get("keep_below_faces", 2000))
no_dec_res = [re.compile(p, re.IGNORECASE) for p in dec.get("important_no_decimate", [])]

unmatched, missing_id = [], []


def side_of(name):
    if any(r.search(name) for r in left_res):
        return "left"
    if any(r.search(name) for r in right_res):
        return "right"
    return "midline"


def classify(name):
    """回傳 (layer, region) 或 None（剔除）；未命中層規則時記入 unmatched。"""
    if any(r.search(name) for r in exclude_res):
        return None
    hit = next((r for rx, r in rule_res if rx.search(name)), None)
    if hit is None:
        unmatched.append(name)
        return None
    if hit.get("unmatched"):
        unmatched.append(name)
    layer = hit.get("layer", "muscle")
    region = hit.get("region", "trunk")
    return layer, region


# 分組：{(top_region, layer): [obj...]}
groups = {}
for obj in list(bpy.data.objects):
    if obj.type != "MESH":
        continue
    got = classify(obj.name)
    if got is None:
        continue
    layer, region = got
    top = region.split("/")[0]
    groups.setdefault((top, layer), []).append(obj)

os.makedirs(STAGING, exist_ok=True)

for (region, layer), objs in sorted(groups.items()):
    # 在複本上作業，不動來源物件
    copies = []
    for obj in objs:
        struct_id = name_to_id.get(obj.name)
        if struct_id is None:
            missing_id.append(obj.name)
            continue
        c = obj.copy()
        c.data = obj.data.copy()
        c.name = struct_id  # 節點名稱＝結構 id（步驟 5 的規定）
        copies.append((obj, c, struct_id))

    for src, c, struct_id in copies:
        bpy.context.view_layer.update()
        # 套用變換（rotation/scale 烘進網格）
        for obj_now in bpy.context.scene.objects:
            obj_now.select_set(False)
        c.select_set(True)
        bpy.context.view_layer.objects.active = c
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        faces = len(c.data.polygons)
        need_decimate = (
            faces >= keep_below
            and not any(rx.search(src.name) for rx in no_dec_res)
        )
        if need_decimate:
            mod = c.modifiers.new("dec", "DECIMATE")
            mod.ratio = float(dec.get("default_ratio", 0.4))
            bpy.ops.object.modifier_apply(modifier=mod.name)

    # 只選這一組，匯出成單一 glb；不帶材質
    for obj_now in bpy.context.scene.objects:
        obj_now.select_set(False)
    for _, c, _ in copies:
        c.select_set(True)
    out = os.path.join(STAGING, f"{region}_{layer}.glb")
    kwargs = dict(
        filepath=out,
        use_selection=True,
        export_yup=True,
        export_apply=False,       # transform_apply 已手動做過
        export_materials="NONE",  # 顏色由網頁端依層指定
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError:
        # 舊版匯出器參數名不同時退回最小參數集
        bpy.ops.export_scene.gltf(
            filepath=out, use_selection=True, export_materials="NONE"
        )

    # 清掉複本，換下一組
    for _, c, _ in copies:
        bpy.data.meshes.remove(c.data, do_unlink=True)
        bpy.data.objects.remove(c, do_unlink=True)
    print(f"export: {out}（{len(copies)} 結構）")

if unmatched:
    print(f"⚠ 未命中規則（請補 classify_rules.yaml 或列 unmatched.csv）：{sorted(set(unmatched))}")
if missing_id:
    print(f"⚠ 找不到 FMA id（請補 id_map.csv）：{sorted(set(missing_id))}")
print("完成。下一步：node pipeline/compress/compress.mjs")
