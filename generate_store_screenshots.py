#!/usr/bin/env python3
"""Generate Chrome Web Store screenshots (1280x800, RGB, no alpha)."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

CANVAS_W, CANVAS_H = 1280, 800
MARGIN = 48
BG_TOP = (0x1A, 0x1A, 0x2E)
BG_BOTTOM = (0x16, 0x21, 0x3E)
OUT_DIR = Path(__file__).parent / "store-screenshots"

SOURCES = [
    ("icons/a.png", "01-popup.png", "抖音评论需求挖掘"),
    ("icons/ScreenShot_2026-08-03_113825_786.png", "02-llm-settings.png", "LLM 设置"),
    ("icons/ScreenShot_2026-08-03_114010_222.png", "03-test-connection.png", "连接测试成功"),
]


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in (
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def gradient_bg(w: int, h: int) -> Image.Image:
    img = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(h - 1, 1)
        r = int(BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * t)
        g = int(BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * t)
        b = int(BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b))
    return img


def fit_size(src_w: int, src_h: int, max_w: int, max_h: int) -> tuple[int, int]:
    scale = min(max_w / src_w, max_h / src_h)
    return max(1, int(src_w * scale)), max(1, int(src_h * scale))


def compose_screenshot(src_path: Path, title: str) -> Image.Image:
    src = Image.open(src_path).convert("RGB")
    canvas = gradient_bg(CANVAS_W, CANVAS_H)

    max_w = CANVAS_W - MARGIN * 2
    max_h = CANVAS_H - MARGIN * 2 - 36
    tw, th = fit_size(src.width, src.height, max_w, max_h)
    thumb = src.resize((tw, th), Image.Resampling.LANCZOS)

    shadow = Image.new("RGB", (tw + 24, th + 24), BG_TOP)
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.rounded_rectangle([12, 12, tw + 11, th + 11], radius=16, fill=(0, 0, 0))
    shadow = shadow.filter(ImageFilter.GaussianBlur(12))
    sx = (CANVAS_W - tw) // 2 - 12
    sy = (CANVAS_H - th) // 2 - 12 + 8
    canvas.paste(shadow, (sx, sy))

    x = (CANVAS_W - tw) // 2
    y = (CANVAS_H - th) // 2 + 8
    canvas.paste(thumb, (x, y))

    font = load_font(22)
    draw = ImageDraw.Draw(canvas)
    bbox = draw.textbbox((0, 0), title, font=font)
    tw_title = bbox[2] - bbox[0]
    draw.text(((CANVAS_W - tw_title) // 2, MARGIN // 2), title, fill=(0xFF, 0x66, 0x88), font=font)
    return canvas


def main() -> None:
    root = Path(__file__).parent
    OUT_DIR.mkdir(exist_ok=True)

    for rel_src, out_name, title in SOURCES:
        src_path = root / rel_src
        if not src_path.exists():
            print(f"SKIP (missing): {rel_src}")
            continue
        img = compose_screenshot(src_path, title)
        out_path = OUT_DIR / out_name
        img.save(out_path, format="PNG", optimize=True)
        assert img.mode == "RGB" and img.size == (CANVAS_W, CANVAS_H)
        print(f"Created {out_path} ({img.size[0]}x{img.size[1]} RGB)")

    print(f"\nDone — {len(list(OUT_DIR.glob('*.png')))} screenshot(s) in {OUT_DIR}/")


if __name__ == "__main__":
    main()
