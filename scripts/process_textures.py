#!/usr/bin/env python3
"""Process Nano Banana Pro generated assets into seamless WebP PBR maps, sky panoramas, and posters."""
import math
import os
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

ART_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/421549c3-8ac3-4e50-8c9e-993ab02456af"
)
OUT_TEX = Path("/home/antigravity/saigon-platform/public/textures")
OUT_STA = Path("/home/antigravity/saigon-platform/public/station")


def find_asset(prefix: str) -> Path:
    matches = sorted(ART_DIR.glob(f"{prefix}*.jpg")) + sorted(ART_DIR.glob(f"{prefix}*.png"))
    if not matches:
        raise FileNotFoundError(f"Missing generated image with prefix {prefix} in {ART_DIR}")
    return matches[-1]


def horizontal_seam_mask(w: int, h: int, band: int) -> Image.Image:
    row = bytearray(w)
    for x in range(w):
        d = min(x, w - 1 - x)
        if d >= band:
            val = 0
        else:
            # 1 at seam x=0/w-1, smoothly cosine-tapered to 0 at d=band
            t = d / band
            val = int(round(255 * 0.5 * (1.0 + math.cos(math.pi * t))))
        row[x] = val
    strip = Image.frombytes("L", (w, 1), bytes(row))
    return strip.resize((w, h), Image.Resampling.NEAREST)


def make_seamless_tile(img: Image.Image, size: int = 1024, band: int = 136) -> Image.Image:
    im = img.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    shift_x = ImageChops.offset(im, size // 2, 0)
    mx = horizontal_seam_mask(size, size, band)
    step1 = Image.composite(shift_x, im, mx)

    shift_y = ImageChops.offset(step1, 0, size // 2)
    my = horizontal_seam_mask(size, size, band).rotate(90, expand=False)
    return Image.composite(shift_y, step1, my)


def make_normal_map(tile_img: Image.Image, size: int = 512, strength: float = 2.6) -> Image.Image:
    gray = tile_img.convert("L").resize((size, size), Image.Resampling.LANCZOS)
    # Slight blur removes single-pixel JPEG quantization chatter before derivative
    gray = gray.filter(ImageFilter.GaussianBlur(radius=0.6))
    src = gray.tobytes()
    out = bytearray(size * size * 3)
    inv_255 = 1.0 / 255.0

    for y in range(size):
        ym = ((y - 1) % size) * size
        yc = y * size
        yp = ((y + 1) % size) * size
        row_out = y * size * 3
        for x in range(size):
            xm = (x - 1) % size
            xp = (x + 1) % size
            tl = src[ym + xm] * inv_255
            tc = src[ym + x] * inv_255
            tr = src[ym + xp] * inv_255
            ml = src[yc + xm] * inv_255
            mr = src[yc + xp] * inv_255
            bl = src[yp + xm] * inv_255
            bc = src[yp + x] * inv_255
            br = src[yp + xp] * inv_255

            gx = (tr + 2.0 * mr + br - (tl + 2.0 * ml + bl)) * strength
            gy = (bl + 2.0 * bc + br - (tl + 2.0 * tc + tr)) * strength
            nz = 1.0
            inv_len = 1.0 / math.sqrt(gx * gx + gy * gy + nz * nz)
            nx = -gx * inv_len
            ny = gy * inv_len
            nz *= inv_len

            o = row_out + x * 3
            out[o] = max(0, min(255, int(round((nx * 0.5 + 0.5) * 255))))
            out[o + 1] = max(0, min(255, int(round((ny * 0.5 + 0.5) * 255))))
            out[o + 2] = max(0, min(255, int(round((nz * 0.5 + 0.5) * 255))))

    return Image.frombytes("RGB", (size, size), bytes(out))


def make_sky_equirect(
    src_path: Path,
    out_path: Path,
    crop_bottom_ratio: float,
    ground_rgb: tuple[int, int, int],
) -> None:
    im = Image.open(src_path).convert("RGB")
    w, h = im.size
    crop_h = int(h * crop_bottom_ratio)
    sky = im.crop((0, 0, w, crop_h)).resize((2048, 512), Image.Resampling.LANCZOS)

    # First heal the original left/right seam at x=0 BEFORE rolling the sun to center
    sky_shifted = ImageChops.offset(sky, 1024, 0)
    mx = horizontal_seam_mask(2048, 512, 240)
    sky = Image.composite(sky_shifted, sky, mx)

    # Locate brightest solar column in the lower-third horizon band and center it at u=0.5 (x=1024)
    lum = sky.convert("L")
    lum_bytes = lum.tobytes()
    best_x = 1024
    best_score = -1
    for x in range(2048):
        col_sum = 0
        for y in range(280, 505, 4):
            col_sum += lum_bytes[y * 2048 + x]
        if col_sum > best_score:
            best_score = col_sum
            best_x = x
    sky = ImageChops.offset(sky, 1024 - best_x, 0)

    canvas = Image.new("RGB", (2048, 1024), ground_rgb)
    canvas.paste(sky, (0, 0))

    # Mirror & smoothly fade horizon colors below ray.y = 0 (y=512..1024)
    horizon_strip = sky.crop((0, 440, 2048, 512)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    horizon_flip = horizon_strip.resize((2048, 512), Image.Resampling.BICUBIC)
    ground_fill = Image.new("RGB", (2048, 512), ground_rgb)
    fade_col = bytearray(512)
    for y in range(512):
        t = min(1.0, (y / 220.0) ** 0.75)
        fade_col[y] = int(round(t * 255))
    fade_mask = Image.frombytes("L", (1, 512), bytes(fade_col)).resize((2048, 512), Image.Resampling.NEAREST)
    lower = Image.composite(ground_fill, horizon_flip, fade_mask)
    canvas.paste(lower, (0, 512))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, "WEBP", quality=90, method=4)
    print("Saved sky:", out_path)


def main() -> None:
    OUT_TEX.mkdir(parents=True, exist_ok=True)
    OUT_STA.mkdir(parents=True, exist_ok=True)

    # 1. Sky panoramas
    make_sky_equirect(find_asset("saigon_sunset_sky"), OUT_TEX / "saigon_sunset_sky.webp", 0.885, (42, 28, 22))
    make_sky_equirect(find_asset("saigon_monsoon_sky"), OUT_TEX / "saigon_monsoon_sky.webp", 0.925, (28, 52, 44))

    # 2. Seamless tileable PBR materials + Sobel normals
    materials = [
        ("granite_stone_tex", "granite", 1024, 1.8),
        ("concrete_viaduct_tex", "concrete", 1024, 2.8),
        ("asphalt_highway_tex", "asphalt", 1024, 3.2),
        ("tropical_moss_tex", "moss", 1024, 0.0),
        ("oxidized_rust_tex", "rust", 1024, 0.0),
    ]
    for prefix, slug, sz, norm_strength in materials:
        tile = make_seamless_tile(Image.open(find_asset(prefix)), size=sz)
        diff_path = OUT_TEX / f"{slug}_diff.webp"
        tile.save(diff_path, "WEBP", quality=88, method=4)
        print("Saved diffuse:", diff_path)
        if norm_strength > 0:
            norm = make_normal_map(tile, size=512, strength=norm_strength)
            norm_path = OUT_TEX / f"{slug}_norm.webp"
            norm.save(norm_path, "WEBP", quality=90, method=4)
            print("Saved normal:", norm_path)

    # 3. Station lightbox posters
    for prefix, out_name in [
        ("poster_saigon_metro", "poster_metro.webp"),
        ("poster_saigon_coffee", "poster_caphe.webp"),
    ]:
        im = Image.open(find_asset(prefix)).convert("RGB").resize((768, 1024), Image.Resampling.LANCZOS)
        p = OUT_STA / out_name
        im.save(p, "WEBP", quality=90, method=4)
        print("Saved poster:", p)


if __name__ == "__main__":
    main()
