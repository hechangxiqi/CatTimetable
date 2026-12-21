import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "app", "res")
DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}
BG_TOP = (79, 124, 247)
BG_BOTTOM = (54, 93, 214)
WHITE = (255, 255, 255, 255)

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
]


def load_font(size):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def rounded_icon(size):
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    grad = Image.new("RGBA", (s, s), BG_TOP + (255,))
    d = ImageDraw.Draw(grad)
    for y in range(s):
        t = y / max(1, s - 1)
        c = tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3)) + (255,)
        d.line([(0, y), (s, y)], fill=c)
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
    img.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(img)
    pad = int(s * 0.18)
    left, top = pad, int(s * 0.26)
    right, bottom = s - pad, s - int(s * 0.16)
    radius = int(s * 0.055)
    d.rounded_rectangle([left, top, right, bottom], radius=radius, fill=(255, 255, 255, 242))
    header_h = int(s * 0.105)
    d.rounded_rectangle([left, top, right, top + header_h], radius=radius, fill=(255, 255, 255, 0))
    d.rectangle([left, top, right, top + header_h], fill=(233, 238, 255, 255))
    d.rectangle([left, top + header_h - radius, right, top + header_h], fill=(233, 238, 255, 255))
    d.rounded_rectangle([left, top, right, bottom], radius=radius, outline=(216, 223, 246, 255), width=max(2, scale))

    grid_top = top + header_h + int(s * 0.03)
    grid_bottom = bottom - int(s * 0.04)
    grid_left = left + int(s * 0.06)
    grid_right = right - int(s * 0.06)
    cell_w = (grid_right - grid_left) / 4.0
    cell_h = (grid_bottom - grid_top) / 3.0
    for c in range(1, 4):
        x = int(grid_left + c * cell_w)
        d.line([(x, grid_top), (x, grid_bottom)], fill=(228, 233, 247, 255), width=max(2, scale // 2))
    for r in range(1, 3):
        y = int(grid_top + r * cell_h)
        d.line([(grid_left, y), (grid_right, y)], fill=(228, 233, 247, 255), width=max(2, scale // 2))

    blocks = [
        (0, 0, 2, 1, (79, 124, 247, 255)),
        (2, 0, 1, 2, (97, 221, 170, 255)),
        (0, 1, 1, 2, (246, 189, 22, 255)),
        (1, 1, 1, 1, (114, 98, 253, 255)),
        (2, 2, 2, 1, (240, 139, 180, 255)),
    ]
    gap = max(2, scale)
    for cx, cy, cw, ch, color in blocks:
        x0 = int(grid_left + cx * cell_w) + gap
        y0 = int(grid_top + cy * cell_h) + gap
        x1 = int(grid_left + (cx + cw) * cell_w) - gap
        y1 = int(grid_top + (cy + ch) * cell_h) - gap
        d.rounded_rectangle([x0, y0, x1, y1], radius=int(s * 0.02), fill=color)

    font = load_font(int(s * 0.11))
    text = "课表"
    bbox = d.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    d.text(((s - tw) / 2, top + header_h / 2 - th / 2 - bbox[1]), text, font=font, fill=(47, 72, 143, 255))

    return img.resize((size, size), Image.LANCZOS)


def foreground(size):
    scale = 2
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    icon = rounded_icon(int(s * 0.62))
    img.paste(icon, ((s - icon.width) // 2, (s - icon.height) // 2), icon)
    return img.resize((size, size), Image.LANCZOS)


def main():
    for dens, size in DENSITIES.items():
        folder = os.path.join(RES, "mipmap-" + dens)
        os.makedirs(folder, exist_ok=True)
        rounded_icon(size).save(os.path.join(folder, "ic_launcher.png"))
    fg = os.path.join(RES, "drawable", "ic_launcher_foreground.png")
    foreground(432).save(fg)
    print("icons generated")


if __name__ == "__main__":
    main()
