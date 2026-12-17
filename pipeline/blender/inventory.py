"""步驟 1：盤點來源 Blender 檔的所有網格物件 → pipeline/inventory.csv

屬 asset-pipeline.md 的第 1 步（盤點）。純唯讀，不修改來源檔。

執行（需安裝 Blender 4.x，且已取得 Z-Anatomy 的 .blend）：
  blender --background <來源.blend> --python pipeline/blender/inventory.py -- \
      --out pipeline/inventory.csv

輸出欄位：name, collections, vertices, polygons, materials
後續步驟（對照 FMA、分類）以這份 CSV 為底稿人工／腳本併欄。
"""

import csv
import os
import sys

import bpy

# Blender 把 `--` 之後的參數留給腳本
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
out_path = "pipeline/inventory.csv"
if "--out" in argv:
    out_path = argv[argv.index("--out") + 1]

rows = []
for obj in bpy.data.objects:
    if obj.type != "MESH":
        continue
    mesh = obj.data
    rows.append(
        {
            "name": obj.name,
            "collections": ";".join(c.name for c in obj.users_collection),
            "vertices": len(mesh.vertices),
            "polygons": len(mesh.polygons),
            "materials": ";".join(m.name if m else "" for m in mesh.materials),
        }
    )

os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
with open(out_path, "w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(
        f, fieldnames=["name", "collections", "vertices", "polygons", "materials"]
    )
    writer.writeheader()
    writer.writerows(rows)

print(f"inventory: {len(rows)} 個網格物件 → {out_path}")
