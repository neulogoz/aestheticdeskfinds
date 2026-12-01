#!/usr/bin/env python3
"""Fallback pin renderer (Pillow) — same design as scripts/pin-template.html.

Used by generate-pins.mjs only when headless Chromium is unavailable or
refuses to start (e.g. the sandboxed Chromium in this VM). Pillow is the
only dependency; in GitHub Actions install it with `pip install pillow`.
No network, no invented images: the pin is typographic by design.

Usage: python3 scripts/render-pin.py --data <pin.json> --out <file.png>
pin.json: {"title": ..., "support": ..., "keyword": ..., "type": ...}
"""
import argparse
import json
import textwrap
from PIL import Image, ImageDraw, ImageFont

W, H = 1000, 1500
BG = (250, 249, 246)
INK = (43, 38, 32)
MUTED = (102, 102, 102)
ACCENT = (196, 164, 132)
ACCENT_DARK = (168, 138, 109)
CHIP = (122, 92, 62)
DECO1 = (233, 220, 200)
DECO2 = (227, 213, 189)


def font(name, size):
    for path in (
        f"/usr/share/fonts/truetype/dejavu/{name}.ttf",
        f"/usr/share/fonts/truetype/liberation/{name}.ttf",
    ):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def wrap(draw, text, fnt, max_w):
    words, lines, cur = text.split(), [], ""
    for word in words:
        trial = f"{cur} {word}".strip()
        if draw.textlength(trial, font=fnt) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    data = json.loads(open(args.data, encoding="utf-8").read())

    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img, "RGBA")
    # Decorative circles (top-right, bottom-left) like the HTML template.
    d.ellipse([760, -70, 1120, 290], fill=DECO1)
    d.ellipse([-70, 1230, 230, 1530], fill=DECO2)
    # Desk-mat accent bar.
    d.rounded_rectangle([100, 890, 900, 1080], radius=18, fill=(0, 0, 0, 40))
    d.rounded_rectangle([90, 880, 910, 1090], radius=18, fill=ACCENT)
    d.rounded_rectangle([130, 906, 870, 912], radius=3, fill=(255, 255, 255, 110))

    x = 80
    f_eyebrow = font("DejaVuSans-Bold", 26)
    f_title = font("DejaVuSerif", 72)
    f_support = font("DejaVuSans", 32)
    f_chip = font("DejaVuSans", 26)
    f_footer = font("DejaVuSans-Bold", 26)

    y = 90
    d.text((x, y), "AESTHETIC DESK FINDS", font=f_eyebrow, fill=ACCENT_DARK)
    y += 70
    d.rectangle([x, y, x + 90, y + 5], fill=ACCENT)
    y += 50
    for line in wrap(d, data["title"], f_title, 840):
        d.text((x, y), line, font=f_title, fill=INK)
        y += 86
    y += 30
    for line in wrap(d, data["support"], f_support, 840):
        d.text((x, y), line, font=f_support, fill=MUTED)
        y += 48
    y += 30
    chip = data["keyword"]
    tw = d.textlength(chip, font=f_chip)
    d.rounded_rectangle([x, y, x + tw + 52, y + 58], radius=29, outline=ACCENT, width=2)
    d.text((x + 26, y + 14), chip, font=f_chip, fill=CHIP)

    d.text((x, 1400), "AESTHETIC DESK FINDS", font=f_footer, fill=INK)
    type_text = str(data.get("type", "")).upper()
    d.text((W - x - d.textlength(type_text, font=f_footer), 1400), type_text,
           font=f_footer, fill=(136, 136, 136))
    img.save(args.out, "PNG")
    print(f"Wrote {args.out} ({W}x{H})")


if __name__ == "__main__":
    main()
