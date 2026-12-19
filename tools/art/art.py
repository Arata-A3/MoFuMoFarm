# 画像生成AIの人物の絵（tools/art/raw/*.png）を切り分けて、img/ に WebP で書き出す。
# 使い方: python tools/art/art.py
import json
import os

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, 'tools', 'art', 'raw')
OUT = os.path.join(ROOT, 'img', 'people')
SIZE = 192
TOP_PAD = 0.12  # 頭の上の余白（絵の高さに対する割合）

# シートごとの並び（左から右、上から下）。soft はにじむ光の絵で、背景を色で割って透かす。
# flip は左右を裏返す絵（前からいる人物と同じ、画像の左を向くようにそろえる）
SHEETS = [
    {'id': 'heroes', 'cols': 3, 'rows': 3, 'names': ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9']},
    {'id': 'npcs', 'cols': 2, 'rows': 2, 'names': ['hayase', 'kuga', 'miyauchi', 'voice'], 'soft': ['voice']},
    {'id': 'npcs2', 'cols': 2, 'rows': 2, 'names': ['kanamura', 'shinomiya', 'hinata', 'onodera'], 'flip': ['kanamura', 'shinomiya', 'hinata']},
    {'id': 'npcs3', 'cols': 2, 'rows': 2, 'names': ['haruno', 'nanase', 'himuro', 'kirishima'], 'flip': ['haruno', 'himuro']},
    {'id': 'npcs4', 'cols': 2, 'rows': 1, 'names': ['amamiya', 'ayase'], 'bottom': 0.69},
]


def magenta(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    mn = np.minimum(r, b)
    return (mn > 120) & (g < mn * 0.6) & (np.abs(r - b) < 90)


def cuts(profile, n):
    """絵のある所の足し合わせから、すき間で n 個に区切る。見つからなければ等分"""
    size = len(profile)
    filled = profile > max(2, profile.max() * 0.02)
    runs, start = [], None
    for i, f in enumerate(filled):
        if f and start is None:
            start = i
        if not f and start is not None:
            runs.append([start, i]); start = None
    if start is not None:
        runs.append([start, size])
    while len(runs) > n:  # すき間の狭い所から合わせる
        gaps = [runs[i + 1][0] - runs[i][1] for i in range(len(runs) - 1)]
        i = int(np.argmin(gaps))
        runs[i] = [runs[i][0], runs[i + 1][1]]; del runs[i + 1]
    if len(runs) != n:
        step = size / n
        return [(round(i * step), round((i + 1) * step)) for i in range(n)]
    # 区切りはすき間の真ん中にする
    edges = [0] + [(runs[i][1] + runs[i + 1][0]) // 2 for i in range(n - 1)] + [size]
    return [(edges[i], edges[i + 1]) for i in range(n)]


def hard_cut(cell):
    a = np.asarray(cell.convert('RGB'))
    bg = magenta(a)
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))  # 縁を 1px 削ってにじみを落とす
    rgb = a.copy()
    # 縁に残った紫は、明るさだけの灰色にする
    near = magenta(a) | ((a[..., 0].astype(int) + a[..., 2] > 2.2 * a[..., 1] + 120) & (np.abs(a[..., 0].astype(int) - a[..., 2]) < 70))
    lum = (0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]).astype(np.uint8)
    edge = near & (np.asarray(alpha) > 0)
    for c in range(3):
        rgb[..., c] = np.where(edge, lum, rgb[..., c])
    img = Image.fromarray(rgb).convert('RGBA')
    img.putalpha(alpha)
    return img


def soft_cut(cell):
    """光る絵: 背景のマゼンタを引いて、残りの明るさを透明度にする"""
    a = np.asarray(cell.convert('RGB')).astype(float)
    bg = np.array([255.0, 0.0, 255.0])
    # 緑はマゼンタに無いので、緑の強さで透明度を決める
    alpha = np.clip(a[..., 1] / 200.0, 0, 1)
    alpha = np.where(magenta(a.astype(np.uint8)) & (a[..., 1] < 60), 0, alpha)
    fg = np.zeros_like(a)
    for c in range(3):
        fg[..., c] = np.where(alpha > 0.02, (a[..., c] - (1 - alpha) * bg[c]) / np.maximum(alpha, 0.02), 0)
    fg = np.clip(fg, 0, 255)
    out = np.dstack([fg, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def square(img):
    """絵のある範囲を切り出し、横は真ん中、縦は下にそろえて正方形にする。頭の上には余白を空ける"""
    box = img.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    if not box:
        return img
    img = img.crop(box)
    w, h = img.size
    s = max(w, round(h * (1 + TOP_PAD)))
    sq = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    sq.paste(img, ((s - w) // 2, s - h))
    return sq


def main():
    os.makedirs(OUT, exist_ok=True)
    made = []
    for sh in SHEETS:
        path = os.path.join(RAW, sh['id'] + '.png')
        if not os.path.exists(path):
            print('なし:', path); continue
        src = Image.open(path).convert('RGB')
        if 'bottom' in sh:  # 胸から上の範囲をほかの絵にそろえるため、下を切る
            src = src.crop((0, 0, src.width, round(src.height * sh['bottom'])))
        fill = ~magenta(np.asarray(src))
        xs = cuts(fill.sum(axis=0), sh['cols'])
        ys = cuts(fill.sum(axis=1), sh['rows'])
        for i, name in enumerate(sh['names']):
            x0, x1 = xs[i % sh['cols']]
            y0, y1 = ys[i // sh['cols']]
            cell = src.crop((x0, y0, x1, y1))
            img = soft_cut(cell) if name in sh.get('soft', []) else hard_cut(cell)
            if name in sh.get('flip', []):
                img = img.transpose(Image.FLIP_LEFT_RIGHT)
            img = square(img)
            # 色の付いた縁の値を保ったまま縮める
            img = img.convert('RGBa').resize((SIZE, SIZE), Image.LANCZOS).convert('RGBA')
            img.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=86, method=6)
            made.append(name)
    js = os.path.join(ROOT, 'js', 'portraits.js')
    with open(js, 'w', encoding='utf-8', newline='\n') as f:
        f.write('// 人物の絵の一覧。tools/art/art.py が作る\n')
        f.write('self.PORTRAITS = ' + json.dumps(made) + ';\n')
    print('書き出し:', len(made), made)


if __name__ == '__main__':
    main()
