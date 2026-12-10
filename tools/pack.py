# Codex sprite sheets (concept/gen/*.png, magenta #FF00FF background) -> true pixel art atlas.
# uv run --with pillow --with numpy --with scipy python tools/pack.py
# For each sheet: find the islands, group them into rows, scale each row to its target size in GAME pixels
# with a majority (mode) filter on a shared palette, re-outline the silhouette, pack public/atlas.png + src/atlas.json.
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
GEN = ROOT / "concept/gen"
PREVIEW = "--preview" in sys.argv

# row spec: (names, target) where target = ("h"|"w", px, ref) -> the ref frame (index or "max") gets that size;
# names: list of frame names, or (prefix, n). Options: outline (bool), anchor ("head"|"bottom"|"left"|"center").
CH = dict(outline=True, anchor="head")
SPEC = {
    "a-operaio": [
        (("op_idle", 3), ("h", 40, 0), CH),
        (("op_walk", 6), "same", CH),
        (("op_hold", 2), "same", CH),
        (("op_fall", 3), "same", CH),
        (("op_cheer", 3), "same", CH),
    ],
    "b-ingegnere": [
        (("in_idle", 3), ("h", 39, 0), CH),
        (("in_walk", 6), "same", CH),
        (("in_fall", 3), "same", CH),
        (("in_cheer", 2), "same", CH),
        (["car_idle", "car_drive0", "car_drive1", "car_drive2", "car_drive3", "car_fall0", "car_fall1"], ("w", 54, 0), dict(outline=True, anchor="bottom")),
    ],
    "c-politico": [
        (("sv_idle", 2), ("h", 41, 0), CH),
        (("sv_walk", 6), "same", CH),
        (("sv_selfie", 3), "same", CH),
        (("sv_cut", 3), "same", CH),
        (("sv_rosary", 2), "same", CH),
        (("sv_mega", 2), "same", CH),
        (("sv_bino", 2), "same", CH),
        (("sv_fall", 2), "same", CH),
    ],
    "d-spiaggia": [
        (("sb_beach", 4), ("h", 41, 0), CH),
        (("sb_float", 2), "same", dict(outline=True, anchor="bottom")),
        (["gen_idle0", "gen_idle1", "gen_salute0", "gen_salute1", "gen_book0", "gen_book1"], ("h", 42, 0), CH),
        (["gen_point0", "gen_point1", "gen_march0", "gen_march1"], "same", CH),
        (["umbrella", "deckchair", "mojito", "book"], ("h", 28, 0), dict(outline=True, anchor="bottom")),
    ],
    "e-props": [
        (["crane_tower", "crane_jib", "crane_hook"], ("h", 58, 0), dict(outline=True, anchor="bottom")),
        (["ruspa0", "ruspa1", "cabin"], ("h", 22, 0), dict(outline=True, anchor="bottom")),
        (["cone", "barrier", "signboard", "girders", "mixer", "sandbags"], ("h", 12, 0), dict(outline=True, anchor="bottom")),
        (["flag_it0", "flag_it1", "flag_it2", "flag_eu0", "flag_eu1", "flag_eu2"], ("h", 20, 0), dict(outline=True, anchor="left")),
        (["ribbon", "ribbon_cut", "scissors"], ("h", 14, 0), dict(outline=True, anchor="bottom")),
        (["plastico", "cricket0", "cricket1"], ("h", 22, 0), dict(outline=True, anchor="bottom")),
    ],
    "f-mare": [
        (["ferry", "patrol"], ("w", 70, 0), dict(outline=True, anchor="bottom")),
        (["pedalo0", "pedalo1", "buoy0", "buoy1", "buoy2"], ("h", 20, 0), dict(outline=True, anchor="bottom")),
        (("gull", 5), ("w", 19, 4), dict(outline=True, anchor="center")),
        (("splash", 5), ("w", 40, 2), dict(outline=False, anchor="bottom")),
        (["wave0", "wave1", "wave2", "wave3", "pfoam0", "pfoam1", "pfoam2"], ("w", 40, 0), dict(outline=False, anchor="bottom")),
        (["dust0", "dust1", "dust2", "dust3", "spark0", "spark1", "spark2", "fw0", "fw1", "fw2", "fw3", "note", "coin", "confetti"], ("w", 26, 9), dict(outline=False, anchor="center")),
    ],
    "g-sfondo": [
        (["bg_sicily"], ("w", 560, 0), dict(outline=False, anchor="bottom")),
        (["bg_hills"], ("w", 600, 0), dict(outline=False, anchor="bottom")),
        (["bg_calabria"], ("w", 440, 0), dict(outline=False, anchor="bottom")),
        (["bg_messina"], ("w", 520, 0), dict(outline=False, anchor="bottom")),
    ],
    "h-hud": [
        (["ui_wood", "ui_woodsq", "ui_parch"], ("w", 84, 0), dict(outline=False, anchor="center")),
        (["ui_ribbon", "ui_bubble", "ui_card"], "same", dict(outline=False, anchor="center")),
        (["ui_btn_g", "ui_btn_g2", "ui_btn_o", "ui_btn_o2"], "same", dict(outline=False, anchor="center")),
        (["ui_burst", "ui_splash"], "same", dict(outline=False, anchor="center")),
        (["ic_sound", "ic_mute", "ic_coin", "ic_gold", "ic_silver", "ic_bronze", "ic_phone", "ic_heart", "ic_check", "ic_hat"], "same", dict(outline=False, anchor="center")),
        (["ui_bar", "ui_barfill", "ui_arrow"], "same", dict(outline=False, anchor="center")),
    ],
}
# frames scaled with their own factor relative to the row factor
FRAME_SCALE = {"note": 0.5, "coin": 0.4, "confetti": 0.45, "dust0": 0.8, "dust1": 0.8, "dust2": 0.8, "dust3": 0.8, "spark0": 0.7, "spark1": 0.7, "spark2": 0.7,
               "ic_sound": 1.0, "ic_mute": 1.0, "ic_heart": 0.5, "ic_check": 0.55, "ic_gold": 0.6, "ic_silver": 0.6, "ic_bronze": 0.6, "ic_coin": 0.7, "ic_phone": 0.6, "ic_hat": 0.6, "scissors": 0.55, "pfoam0": 0.9, "pfoam1": 0.9, "pfoam2": 0.9}


GAP = {"f-mare": 44, "e-props": 30, "b-ingegnere": 44}


def load(name):
    a = np.asarray(Image.open(GEN / f"{name}.png").convert("RGB")).astype(np.int16)
    d = np.abs(a - np.array([255, 0, 255])).sum(axis=2)
    mask = d > 90
    return a, mask


def islands(mask, gap=18):
    grown = ndimage.binary_dilation(mask, iterations=gap // 2)
    lab, n = ndimage.label(grown)
    boxes = ndimage.find_objects(lab)
    out = []
    for i, sl in enumerate(boxes):
        sub = mask[sl] & (lab[sl] == i + 1)
        if sub.sum() < 30:
            continue
        ys, xs = np.nonzero(sub)
        y0, x0 = sl[0].start + ys.min(), sl[1].start + xs.min()
        y1, x1 = sl[0].start + ys.max() + 1, sl[1].start + xs.max() + 1
        out.append((y0, x0, y1, x1, i + 1))
    return out, lab


def rows_of(boxes):
    boxes = sorted(boxes, key=lambda b: (b[0] + b[2]) / 2)
    rows = []
    for b in boxes:
        for r in rows:
            ov = min(r["y1"], b[2]) - max(r["y0"], b[0])
            if ov > 0.3 * min(r["y1"] - r["y0"], b[2] - b[0]):
                r["items"].append(b)
                r["y0"] = min(r["y0"], b[0])
                r["y1"] = max(r["y1"], b[2])
                break
        else:
            rows.append({"y0": b[0], "y1": b[2], "items": [b]})
    rows.sort(key=lambda r: r["y0"])
    for r in rows:
        r["items"].sort(key=lambda b: b[1])
    return rows


# ---------- palette ----------
def kmeans(px, k, iters=25, seed=1):
    rng = np.random.default_rng(seed)
    c = px[rng.choice(len(px), k, replace=False)].astype(np.float64)
    for _ in range(iters):
        d = ((px[:, None, :] - c[None, :, :]) ** 2).sum(-1)
        lab = d.argmin(1)
        for j in range(k):
            m = lab == j
            if m.any():
                c[j] = px[m].mean(0)
    return c


def build_palette(sheets, k=56):
    samples = []
    rng = np.random.default_rng(0)
    for name in sheets:
        a, m = load(name)
        px = a[m].reshape(-1, 3)
        samples.append(px[rng.choice(len(px), min(len(px), 14000), replace=False)])
    for f in ["concept/out/01-schermata.png", "concept/out/02-asset.png"]:
        a = np.asarray(Image.open(ROOT / f).convert("RGB")).reshape(-1, 3)
        samples.append(a[rng.choice(len(a), 12000, replace=False)])
    px = np.concatenate(samples).astype(np.float64)
    c = kmeans(px, k)
    # keep the extremes crisp: a near-white, an outline dark and pure-ish accents
    extra = np.array([[255, 255, 255], [250, 244, 228], [38, 26, 38], [27, 38, 54], [228, 52, 47], [255, 212, 0], [64, 150, 70], [22, 96, 150]], dtype=np.float64)
    pal = np.concatenate([c, extra])
    return np.clip(np.round(pal), 0, 255).astype(np.int16)


def lum(c):
    return (0.299 * c[..., 0] + 0.587 * c[..., 1] + 0.114 * c[..., 2]) / 255


def nearest(px, pal):
    # perceptual-ish weighting
    w = np.array([0.30, 0.59, 0.11]) * 3
    d = (((px[:, None, :] - pal[None, :, :]) ** 2) * w).sum(-1)
    return d.argmin(1)


def downscale(rgb, mask, f, pal, outline):
    h, w = mask.shape
    tw, th = max(1, round(w * f)), max(1, round(h * f))
    idx = np.full(mask.shape, -1, dtype=np.int32)
    idx[mask] = nearest(rgb[mask].reshape(-1, 3).astype(np.float64), pal)
    L = lum(pal.astype(np.float64))
    weight = np.where(L < 0.22, 1.3, 1.0)  # keep thin dark outlines alive
    out = np.full((th, tw), -1, dtype=np.int32)
    ys = np.linspace(0, h, th + 1).astype(int)
    xs = np.linspace(0, w, tw + 1).astype(int)
    for j in range(th):
        for i in range(tw):
            blk = idx[ys[j]:max(ys[j + 1], ys[j] + 1), xs[i]:max(xs[i + 1], xs[i] + 1)].ravel()
            op = blk[blk >= 0]
            if len(op) < 0.42 * len(blk) or len(op) == 0:
                continue
            cnt = np.bincount(op, minlength=len(pal)) * weight
            out[j, i] = cnt.argmax()
    if outline:
        op = out >= 0
        pad = np.pad(op, 1)
        edge = op & ~(pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:])
        for (j, i) in zip(*np.nonzero(edge)):
            c = pal[out[j, i]].astype(np.float64)
            if lum(c) < 0.3:
                continue
            dark = c * 0.32 + np.array([22, 14, 30])  # hue-shifted dark, never pure black
            out[j, i] = nearest(dark[None, :], pal)[0]
    img = np.zeros((th, tw, 4), dtype=np.uint8)
    op = out >= 0
    img[op, :3] = pal[out[op]]
    img[op, 3] = 255
    return img


def anchor_of(img, kind):
    a = img[..., 3] > 0
    h, w = a.shape
    if kind == "head":
        top = a[: max(1, int(h * 0.45))]
        xs = np.nonzero(top)[1]
        ax = int(round(xs.mean())) if len(xs) else w // 2
        return ax, h
    if kind == "left":
        return 0, h
    if kind == "center":
        return w // 2, h // 2
    return w // 2, h


def main():
    sheets = [s for s in SPEC if (GEN / f"{s}.png").exists()]
    pal = build_palette(sheets)
    sprites = {}
    for name in sheets:
        rgb, mask = load(name)
        boxes, lab = islands(mask, GAP.get(name, 18))
        rows = rows_of(boxes)
        spec = SPEC[name]
        print(name, "rows:", [len(r["items"]) for r in rows], "spec:", [len(s[0]) if isinstance(s[0], list) else s[0][1] for s in spec])
        f = None
        for r, (names, target, opt) in zip(rows, spec):
            if isinstance(names, tuple):
                names = [f"{names[0]}{i}" for i in range(names[1])]
            items = r["items"]
            if len(items) != len(names):
                print("  !! row", names[0], "has", len(items), "islands, expected", len(names))
            if target != "same":
                axis, px, ref = target
                b = items[ref]
                size = (b[2] - b[0]) if axis == "h" else (b[3] - b[1])
                f = px / size
            for nm, b in zip(names, items):
                y0, x0, y1, x1, li = b
                m = mask[y0:y1, x0:x1] & (lab[y0:y1, x0:x1] == li)
                img = downscale(rgb[y0:y1, x0:x1], m, f * FRAME_SCALE.get(nm, 1.0), pal, opt.get("outline", False))
                # trim
                al = img[..., 3] > 0
                if al.any():
                    yy, xx = np.nonzero(al)
                    img = img[yy.min(): yy.max() + 1, xx.min(): xx.max() + 1]
                sprites[nm] = (img, anchor_of(img, opt.get("anchor", "bottom")))
    # shelf pack, tallest first
    order = sorted(sprites, key=lambda k: -sprites[k][0].shape[0])
    W = 1024
    x = y = rowh = 0
    pos = {}
    for k in order:
        h, w = sprites[k][0].shape[:2]
        if x + w + 1 > W:
            x, y, rowh = 0, y + rowh + 1, 0
        pos[k] = (x, y)
        x += w + 1
        rowh = max(rowh, h)
    H = y + rowh
    atlas = np.zeros((H, W, 4), dtype=np.uint8)
    meta = {}
    for k in order:
        img, (ax, ay) = sprites[k]
        h, w = img.shape[:2]
        px_, py_ = pos[k]
        atlas[py_:py_ + h, px_:px_ + w] = img
        meta[k] = [px_, py_, w, h, ax, ay]
    Image.fromarray(atlas).save(ROOT / "public/atlas.png", optimize=True)
    (ROOT / "src/atlas.json").write_text(json.dumps(meta, separators=(",", ":")))
    print("atlas", W, H, len(meta), "sprites, palette", len(pal))
    if PREVIEW:
        bg = np.zeros((H, W, 4), dtype=np.uint8)
        bg[...] = (90, 110, 140, 255)
        im = Image.alpha_composite(Image.fromarray(bg), Image.fromarray(atlas))
        im.resize((W * 2, H * 2), Image.NEAREST).save(ROOT / "concept/gen/atlas-preview.png")


main()
