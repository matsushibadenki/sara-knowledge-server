"""Render original synthetic pages and crop regions from a supplied PNG."""
import io
import json
from pathlib import Path
import os
import sys

from PIL import Image, ImageDraw, ImageFont

CELL = 480
LANGUAGES = {
    "en": (["Inspection table", "Control diagram", "Value", "Footnote", "Legend", "Unit", "Archive copy"],
           "/System/Library/Fonts/Helvetica.ttc"),
    "ja": (["点検表", "制御系統図", "測定値", "脚注", "凡例", "単位", "保存用控え"],
           "/System/Library/Fonts/ヒラギノ角ゴシック W4.ttc"),
    "zh-CN": (["检查表", "控制示意图", "测量值", "脚注", "图例", "单位", "存档副本"],
              "/System/Library/Fonts/Hiragino Sans GB.ttc"),
}


def region(index):
    x, y = (index - 1) % 3 * CELL, (index - 1) // 3 * CELL
    return (x, y, x + CELL, y + CELL)


def render(directory):
    directory.mkdir(parents=True, exist_ok=True)
    pages = []
    for language, (labels, font_path) in LANGUAGES.items():
        xfont = os.environ.get("VISUAL_FONT_" + language.replace("-", "_"), font_path)
        font = lambda size: ImageFont.truetype(xfont, size)
        for diagram in (False, True):
            page = Image.new("RGB", (CELL * 3, CELL * 3), "#f4f2e9")
            draw = ImageDraw.Draw(page)
            for index in range(1, 10):
                x, y, right, bottom = region(index)
                draw.rectangle((x + 7, y + 7, right - 8, bottom - 8), fill="#fcfbf6", outline="#87949b", width=3)
                draw.text((x + 28, y + 22), f"R{index}", font=font(34), fill="#203d53")
                if index in (3, 5, 6, 7):
                    draw.text((x + 28, y + 100), labels[6], font=font(33), fill="#324154")
                    draw.line((x + 28, y + 176, right - 28, y + 176), fill="#52616e", width=2)
                    draw.text((x + 28, y + 223), "QC 2026", font=font(31), fill="#495464")
            out = []
            offset = 20 if diagram else 0
            for index, code, ref, value, unit in (
                (1, "A17", "N5", 37 + offset, "ms"),
                (2, "A28", "N6", 64 + offset, "s"),
                (4, "A39", "N7", 91 + offset, None),
            ):
                x, y, right, _ = region(index)
                if diagram:
                    draw.rounded_rectangle((x + 20, y + 116, right - 20, y + 392), 22, fill="#ddecf1",
                                           outline="#43728c", width=4)
                    draw.line((x + 45, y + 254, right - 48, y + 254), fill="#497992", width=5)
                    draw.polygon([(right - 45, y + 254), (right - 73, y + 239), (right - 73, y + 269)], fill="#497992")
                else:
                    for dy in (146, 260, 385):
                        draw.line((x + 22, y + dy, right - 22, y + dy), fill="#354c67", width=3)
                    draw.line((x + 242, y + 146, x + 242, y + 260), fill="#354c67", width=3)
                draw.text((x + 28, y + 82), labels[diagram], font=font(33), fill="#101820")
                draw.text((x + 33, y + 163), f"ITEM {code}", font=font(46), fill="#101820")
                draw.text((x + 33, y + 300), f"{value}", font=font(63), fill="#101820")
                draw.text((x + 244, y + 308), f"REF {ref}", font=font(46), fill="#101820")
                out.append({"code": code, "expected": {"value": value, "unit": unit,
                            "regions": [index, 8 if ref == "N5" else 9]} if unit else None})
            for index, key, unit in ((8, "N5", "ms"), (9, "N6", "s")):
                x, y, right, _ = region(index)
                draw.text((x + 34, y + 108), labels[4 if diagram else 3], font=font(34), fill="#101820")
                draw.rectangle((x + 22, y + 172, right - 24, y + 390), fill="#ecedda", outline="#647157", width=3)
                draw.text((x + 37, y + 200), f"NOTE {key}", font=font(51), fill="#101820")
                draw.text((x + 37, y + 300), labels[5], font=font(33), fill="#101820")
                draw.text((x + 177, y + 280), unit, font=font(66), fill="#101820")
            name = f"{language}-{'diagram' if diagram else 'table'}.png"
            page.save(directory / name)
            pages.append({"file": name, "language": language, "kind": "diagram" if diagram else "table", "queries": out})
    (directory / "pages.json").write_text(json.dumps(pages, ensure_ascii=False) + "\n", encoding="utf-8")


def crop(ids):
    with Image.open(sys.stdin.buffer) as raster:
        if raster.size != (CELL * 3, CELL * 3):
            raise ValueError("Unexpected page dimensions")
        canvas = Image.new("RGB", (CELL * len(ids), CELL))
        for index, tile in enumerate(ids):
            canvas.paste(raster.crop(region(tile)), (index * CELL, 0))
        output = io.BytesIO()
        canvas.save(output, format="PNG")
        sys.stdout.buffer.write(output.getvalue())


if __name__ == "__main__":
    if sys.argv[1] == "render":
        render(Path(sys.argv[2]))
    elif sys.argv[1] == "crop":
        ids = [int(i) for i in sys.argv[2:]]
        if len(ids) != 2 or len(set(ids)) != 2 or not all(1 <= tile <= 9 for tile in ids):
            raise ValueError("Expected two distinct regions")
        crop(ids)
    else:
        raise ValueError("Expected render or crop")
