# Bitmap font atlas from Jersey 10 (OFL), rendered without anti-aliasing at its pixel sizes.
# uv run --with pillow python tools/font.py  ->  public/font.png + public/font.json
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "tools/fonts"
CHARS = "".join(chr(c) for c in range(32, 127)) + "àèéìòùÀÈÉÌÒÙ€°·…«»’‘“”×çª"
# "s" (body text) at 18 px: at 16 it was too small to read on phones and desktops (Davide, 2026-12-10)
SIZES = {"s": ("Jersey10-Regular.ttf", 18), "m": ("Jersey10-Regular.ttf", 20)}
# Optional per-size glyph borrowing from another font, moved onto the same baseline.
BORROW = {}
PAD = 2  # room for the 1 px outline + shadow baked at runtime

out = {}
cells = []
for key, (ttf, size) in SIZES.items():
    base = ImageFont.truetype(str(FONTS / ttf), size)
    asc, desc = base.getmetrics()
    alt = None
    if key in BORROW:
        bt, bs, bchars = BORROW[key]
        alt = ImageFont.truetype(str(FONTS / bt), bs)
        shift = asc - alt.getmetrics()[0]  # same baseline
    glyphs = {}
    for ch in CHARS:
        ft, dy = (alt, shift) if alt and ch in bchars else (base, 0)
        adv = round(ft.getlength(ch))
        bbox = ft.getbbox(ch)  # relative to the text origin (top of ascent)
        w = max(1, bbox[2] - bbox[0]) if ch != " " else 1
        h = max(1, bbox[3] - bbox[1]) if ch != " " else 1
        im = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(im)
        d.fontmode = "1"
        if ch != " ":
            d.text((-bbox[0], -bbox[1]), ch, font=ft, fill=255)
        glyphs[ch] = {"adv": adv, "ox": bbox[0] if ch != " " else 0, "oy": (bbox[1] + dy) if ch != " " else 0, "im": im}
    out[key] = {"asc": asc, "desc": desc, "lh": asc + desc, "glyphs": glyphs}
    cells += [(key, ch) for ch in CHARS]

# simple shelf packing
W = 512
x = y = rowh = 0
for key, ch in cells:
    g = out[key]["glyphs"][ch]
    w, h = g["im"].size
    if x + w + PAD * 2 > W:
        x, y, rowh = 0, y + rowh, 0
    g["x"], g["y"] = x + PAD, y + PAD
    x += w + PAD * 2
    rowh = max(rowh, h + PAD * 2)
H = y + rowh
atlas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
white = Image.new("RGBA", (1, 1), (255, 255, 255, 255))
for key, ch in cells:
    g = out[key]["glyphs"][ch]
    m = g["im"].point(lambda v: 255 if v > 127 else 0)
    atlas.paste((255, 255, 255, 255), (g["x"], g["y"]), m)
atlas.save(ROOT / "public/font.png", optimize=True)
meta = {
    k: {
        "asc": v["asc"],
        "lh": v["lh"],
        "g": {ch: [g["x"], g["y"], g["im"].size[0], g["im"].size[1], g["ox"], g["oy"], g["adv"]] for ch, g in v["glyphs"].items()},
    }
    for k, v in out.items()
}
(ROOT / "src/font.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
print("font atlas", W, H)
