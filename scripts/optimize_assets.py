"""把 assets/ 里的原始素材压缩成网页用的版本，输出到 src/media/。

用法（项目根目录）：python scripts/optimize_assets.py
依赖：Pillow
原始素材不会被修改。
"""
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PICS = ROOT / "assets" / "pics"
VOICES = ROOT / "assets" / "voices"
OUT_IMG = ROOT / "src" / "media" / "img"
OUT_SFX = ROOT / "src" / "media" / "sfx"
PUBLIC = ROOT / "public"

MAX_SIDE = 1080

# 原文件名 -> 输出文件名（不含扩展名）
IMAGES = {
    "奶蛙-logo.jpg": "laugh-belly",
    "奶蛙-4K-捶头大笑-01.jpg": "laugh-head",
    "奶蛙-4K-叉腰指点-03.jpg": "laugh-point",
    "奶蛙-4K-抱头震惊-02.jpg": "shock",
    "奶蛙-托腮思索.jpg": "think",
    "奶蛙-喝奶茶的小奶蛙.jpg": "boba",
    "奶蛙-背书包上学.jpg": "school",
    "奶蛙-打盹.png": "nap",
    "奶蛙-忧郁雨夜.jpg": "rain",  # 实际是 GIF 动图
}

SOUNDS = {
    "嘎嘎滴啦虾.mp3": "gaga.mp3",
    "奶蛙-桌宠笑声.wav": "laugh.wav",
    "安迪.mp3": "andy.mp3",
}


def main():
    OUT_IMG.mkdir(parents=True, exist_ok=True)
    OUT_SFX.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)

    for src_name, out_name in IMAGES.items():
        src = PICS / src_name
        im = Image.open(src)
        if im.format == "GIF":
            # 动图原样拷贝（尺寸已经很小），保持动画
            dst = OUT_IMG / f"{out_name}.gif"
            shutil.copyfile(src, dst)
        else:
            has_alpha = im.mode in ("RGBA", "LA") or "transparency" in im.info
            im = im.convert("RGBA" if has_alpha else "RGB")
            im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            dst = OUT_IMG / f"{out_name}.webp"
            im.save(dst, "WEBP", quality=82, method=6)
        print(f"{src_name} -> {dst.relative_to(ROOT)} ({dst.stat().st_size // 1024} KB)")

    for src_name, out_name in SOUNDS.items():
        dst = OUT_SFX / out_name
        shutil.copyfile(VOICES / src_name, dst)
        print(f"{src_name} -> {dst.relative_to(ROOT)}")

    # favicon / apple-touch-icon：用大笑 logo
    logo = Image.open(PICS / "奶蛙-logo.jpg").convert("RGB")
    w, h = logo.size
    s = min(w, h)
    sq = logo.crop(((w - s) // 2, 0, (w - s) // 2 + s, s))
    sq.resize((180, 180), Image.LANCZOS).save(PUBLIC / "apple-touch-icon.png")
    sq.resize((64, 64), Image.LANCZOS).save(PUBLIC / "favicon.png")
    print("favicon -> public/")

    make_og()


# 社交平台预览图（1200×630）。中文字体用系统自带的，找不到就跳过文字。
FONT_CANDIDATES = [
    "C:/Windows/Fonts/msyhbd.ttc",
    "C:/Windows/Fonts/msyh.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
]


def find_font(size):
    from PIL import ImageFont

    for p in FONT_CANDIDATES:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return None


def make_og():
    from PIL import ImageDraw

    W, H = 1200, 630
    og = Image.new("RGB", (W, H), "#ffe14a")
    d = ImageDraw.Draw(og)
    for y in range(0, H, 36):
        for x in range(18 if (y // 36) % 2 else 0, W, 36):
            d.ellipse((x - 6, y - 6, x + 6, y + 6), fill="#ffc23a")

    # 拍立得里的大笑奶蛙
    frog = Image.open(PICS / "奶蛙-logo.jpg").convert("RGB")
    frog.thumbnail((440, 440), Image.LANCZOS)
    frame = Image.new("RGB", (frog.width + 40, frog.height + 40), "white")
    frame.paste(frog, (20, 20))
    fd = ImageDraw.Draw(frame)
    fd.rectangle((0, 0, frame.width - 1, frame.height - 1), outline="#111", width=6)
    shadow = Image.new("RGBA", frame.size, "#111")
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    layer.paste(shadow, (82, 82))
    layer.paste(frame.convert("RGBA"), (70, 70))
    layer = layer.rotate(3, resample=Image.BICUBIC, center=(300, 315))
    og.paste(layer, (0, 0), layer)

    big = find_font(118)
    mid = find_font(54)
    small = find_font(36)
    if big:
        x = 600
        d.rectangle((x, 120, x + 210, 180), fill="#111")
        d.text((x + 20, 122), "UCLA", font=mid, fill="#ffe14a")
        for dx, dy in ((8, 8),):
            d.text((x + dx, 200 + dy), "奶蛙神社", font=big, fill="#111")
        d.text((x, 200), "奶蛙神社", font=big, fill="#ff2b6a", stroke_width=5, stroke_fill="#111")
        d.text((x, 360), "在线求签 · 一抽一个不吱声", font=small, fill="#111")
        d.text((x, 420), "心诚则灵 · 心不诚也灵", font=small, fill="#111")
        d.rounded_rectangle((x, 490, x + 300, 566), radius=38, fill="#ff2b6a", outline="#111", width=5)
        d.text((x + 150, 528), "立即求签", font=mid, fill="white", anchor="mm")
    og.save(PUBLIC / "og.png", optimize=True)
    print("og image -> public/og.png")


if __name__ == "__main__":
    main()
