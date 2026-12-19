#!/usr/bin/env python3
"""Extract real-photo albedo textures from docs/refs-tancang photos.

Shared helper for the photo-texture lanes (docs/PHOTO_TEXTURES.md).
No OpenCV on this VM: homography warp is numpy + PIL bilinear sampling.

Usage as a library:
    from photo_extract import warp_quad, white_balance, seamless, save_webp
    img = warp_quad('docs/refs-tancang/V24-03.jpg',
                    [(x0,y0),(x1,y1),(x2,y2),(x3,y3)], 1024, 256)  # TL,TR,BR,BL in px
    img = white_balance(img, strength=0.7)
    img = seamless(img, feather=48)
    save_webp(img, 'public/textures/photo/facade_band.webp')

CLI quick crop:
    python3 scripts/photo_extract.py crop IN.jpg OUT.webp x0 y0 x1 y1 [--wb 0.7] [--seamless 48] [--size WxH]
"""
import sys

import numpy as np
from PIL import Image, ImageFilter


def _homography(src, dst):
    """3x3 homography mapping src points -> dst points (4 pairs)."""
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A.append([-x, -y, -1, 0, 0, 0, u * x, u * y, u])
        A.append([0, 0, 0, -x, -y, -1, v * x, v * y, v])
    _, _, vt = np.linalg.svd(np.array(A, dtype=float))
    H = vt[-1].reshape(3, 3)
    return H / H[2, 2]


def warp_quad(path, quad, out_w, out_h):
    """Perspective-correct quad (TL,TR,BR,BL px in source) to out_w x out_h."""
    im = Image.open(path).convert('RGB')
    arr = np.asarray(im).astype(np.float32)
    h, w = arr.shape[:2]
    dst = [(0, 0), (out_w - 1, 0), (out_w - 1, out_h - 1), (0, out_h - 1)]
    Hinv = np.linalg.inv(_homography(quad, dst))  # dst -> src
    xs, ys = np.meshgrid(np.arange(out_w), np.arange(out_h))
    pts = np.stack([xs.ravel(), ys.ravel(), np.ones(xs.size)])
    src = Hinv @ pts
    sx = (src[0] / src[2]).reshape(out_h, out_w)
    sy = (src[1] / src[2]).reshape(out_h, out_w)
    x0 = np.clip(np.floor(sx).astype(int), 0, w - 2)
    y0 = np.clip(np.floor(sy).astype(int), 0, h - 2)
    fx = np.clip(sx - x0, 0, 1)[..., None]
    fy = np.clip(sy - y0, 0, 1)[..., None]
    out = (
        arr[y0, x0] * (1 - fx) * (1 - fy)
        + arr[y0, x0 + 1] * fx * (1 - fy)
        + arr[y0 + 1, x0] * (1 - fx) * fy
        + arr[y0 + 1, x0 + 1] * fx * fy
    )
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def crop(path, box, size=None):
    im = Image.open(path).convert('RGB').crop(box)
    if size:
        im = im.resize(size, Image.LANCZOS)
    return im


def white_balance(img, strength=0.7, target_luma=None):
    """Neutralise baked-in sunset/indoor cast: grey-world gains, damped.

    strength 0..1 (1 = full grey-world). target_luma optionally re-exposes
    mean luminance to that 0..255 value so the albedo sits neutral under the
    scene's morning/sunset/night lighting instead of doubling the photo light.
    """
    arr = np.asarray(img).astype(np.float32)
    means = arr.reshape(-1, 3).mean(axis=0)
    grey = means.mean()
    gains = 1.0 + (grey / np.maximum(means, 1.0) - 1.0) * strength
    arr *= gains
    if target_luma:
        luma = (arr @ np.array([0.2126, 0.7152, 0.0722])).mean()
        arr *= target_luma / max(luma, 1.0)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def seamless(img, feather=48):
    """Make tileable: offset by half, cross-fade the seams (both axes)."""
    arr = np.asarray(img).astype(np.float32)
    h, w = arr.shape[:2]
    rolled = np.roll(arr, (h // 2, w // 2), axis=(0, 1))
    # distance to nearest edge after roll = seam strength
    dy = np.minimum(np.arange(h), h - 1 - np.arange(h)).astype(np.float32)
    dx = np.minimum(np.arange(w), w - 1 - np.arange(w)).astype(np.float32)
    wy = np.clip(dy / max(feather, 1), 0, 1)
    wx = np.clip(dx / max(feather, 1), 0, 1)
    weight = np.minimum(wy[:, None], wx[None, :])[..., None]
    # rolled image has the original centre at the edges; blend original back
    # in the middle so only the wrapped seam band is cross-faded
    out = rolled * (1 - weight) + arr * weight
    out = np.roll(out, (-(h // 2), -(w // 2)), axis=(0, 1))
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def mirror_tile(img):
    """Mirror-tile to 2x2: perfectly seamless, doubles size. Good for floors."""
    arr = np.asarray(img)
    top = np.concatenate([arr, arr[:, ::-1]], axis=1)
    full = np.concatenate([top, top[::-1]], axis=0)
    return Image.fromarray(full)


def inpaint_patch(img, box, donor_box):
    """Crude occlusion patch: copy a clean donor region over box, feathered."""
    arr = np.asarray(img).astype(np.float32)
    x0, y0, x1, y1 = box
    dx0, dy0, dx1, dy1 = donor_box
    donor = Image.fromarray(arr[dy0:dy1, dx0:dx1].astype(np.uint8)).resize(
        (x1 - x0, y1 - y0), Image.LANCZOS
    )
    mask = Image.new('L', (x1 - x0, y1 - y0), 255).filter(ImageFilter.GaussianBlur(6))
    base = Image.fromarray(arr.astype(np.uint8))
    base.paste(donor, (x0, y0), mask)
    return base


def save_webp(img, path, quality=82):
    img.save(path, 'WEBP', quality=quality, method=6)
    import os

    kb = os.path.getsize(path) / 1024
    print(f'{path}: {img.width}x{img.height} {kb:.0f}KB')
    return kb


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'crop':
        src, out = sys.argv[2], sys.argv[3]
        box = tuple(int(v) for v in sys.argv[4:8])
        rest = sys.argv[8:]
        img = crop(src, box)
        if '--size' in rest:
            w, h = rest[rest.index('--size') + 1].split('x')
            img = img.resize((int(w), int(h)), Image.LANCZOS)
        if '--wb' in rest:
            img = white_balance(img, float(rest[rest.index('--wb') + 1]))
        if '--seamless' in rest:
            img = seamless(img, int(rest[rest.index('--seamless') + 1]))
        save_webp(img, out)
    else:
        print(__doc__)
