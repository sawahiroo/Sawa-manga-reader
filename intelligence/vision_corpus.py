"""Reproduce the original CC0 manga scan and panel annotation corpus."""

import argparse
import hashlib
import io
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def rectangle(x1, y1, x2, y2):
    return [(x1, y1), (x2, y1), (x2, y2), (x1, y2)]


# The position of each polygon in these lists is the annotated reading order.
LAYOUTS = {
    "ltr": (416, 600, "ltr", [
        rectangle(19, 17, 394, 168),
        rectangle(19, 184, 185, 348),
        rectangle(200, 190, 394, 348),
        rectangle(19, 365, 394, 580),
    ]),
    "rtl": (416, 600, "rtl", [
        rectangle(217, 25, 394, 201),
        rectangle(20, 17, 201, 201),
        rectangle(20, 218, 394, 359),
        rectangle(234, 376, 394, 579),
        rectangle(20, 391, 217, 579),
    ]),
    "irregular": (416, 600, "rtl", [
        [(45, 28), (393, 21), (374, 151), (60, 213)],
        [(245, 204), (393, 165), (394, 394), (262, 356)],
        [(20, 237), (230, 207), (248, 369), (19, 398)],
        [(19, 418), (392, 423), (371, 578), (27, 562)],
    ]),
    "tall": (416, 1250, "ltr", [
        rectangle(38, 22, 385, 216),
        rectangle(66, 284, 396, 461),
        rectangle(34, 562, 379, 829),
        rectangle(67, 938, 393, 1218),
    ]),
    "spread": (800, 580, "rtl", [
        rectangle(428, 19, 779, 161),
        rectangle(625, 176, 779, 333),
        rectangle(427, 185, 607, 432),
        rectangle(428, 449, 779, 561),
        rectangle(21, 21, 372, 206),
        rectangle(21, 223, 372, 561),
    ]),
    "unframed": (416, 600, "rtl", [
        rectangle(24, 21, 393, 208),
        rectangle(76, 254, 390, 385),
        rectangle(22, 423, 378, 576),
    ]),
    "failed": (416, 600, "ltr", []),
}
DEFECTS = ("pristine", "grain", "faded", "jpeg", "blur", "skew", "compound", "lowres")
EVAL_SEEDS = (713, 829)
TRAIN_SEEDS = (49, 293, 631)


def bounds(polygon):
    xs, ys = zip(*polygon)
    return [min(xs), min(ys), max(xs), max(ys)]


def sketch(width, height, rng, motif):
    tones = Image.new("L", (width, height), 255)
    ink = Image.new("L", (width, height), 255)
    shade = ImageDraw.Draw(tones)
    pen = ImageDraw.Draw(ink)

    def point(x, y):
        return int(x * width), int(y * height)

    def box(x1, y1, x2, y2):
        return (*point(x1, y1), *point(x2, y2))

    def path(line):
        return [point(x, y) for x, y in line]

    for y in range(3, height, 5):
        for x in range(3 + 2 * (y % 2), width, 6):
            if y > height * (.44 + .10 * math.sin(x / width * 6)):
                shade.point((x, y), fill=int(rng.integers(114, 173)))
    k = max(1, round(width / 130))
    if motif % 3 == 0:
        # A portrait, with a mask for the face so shadows stay out of the ink reference.
        center = rng.uniform(.40, .59)
        shade.ellipse(box(center - .18, .24, center + .18, .76), fill=238)
        pen.ellipse(box(center - .17, .24, center + .17, .76), outline=26, width=k)
        pen.line(path([(center - .15, .55), (center - .2, .40), (center - .11, .26),
                       (center + .05, .18), (center + .20, .30), (center + .12, .48),
                       (center + .05, .32), (center - .01, .49)]), fill=21, width=k + 1)
        for eye in (center - .075, center + .07):
            pen.arc(box(eye - .05, .47, eye + .05, .58), 188, 346, fill=25, width=k)
            pen.ellipse(box(eye - .012, .49, eye + .012, .54), fill=31)
        pen.line(path([(center, .51), (center - .025, .61), (center + .01, .61)]),
                 fill=57, width=k)
        pen.arc(box(center - .045, .61, center + .047, .69), 15, 155, fill=44, width=k)
        pen.line(path([(.12, .96), (center - .18, .82), (center - .06, .77),
                       (center + .07, .78), (center + .24, .85), (.87, .96)]), fill=34, width=k + 1)
    elif motif % 3 == 1:
        # A city skyline, with window strokes and a moon.
        pen.ellipse(box(.65, .12, .78, .29), outline=45, width=k)
        for x in np.linspace(.10, .83, 8):
            roof = rng.uniform(.28, .72)
            breadth = min(.12, rng.uniform(.075, .14))
            shade.rectangle(box(x, roof, x + breadth, .92), fill=int(rng.integers(156, 235)))
            pen.rectangle(box(x, roof, x + breadth, .92), outline=29, width=k)
            for y in np.arange(roof + .08, .86, .09):
                pen.line(path([(x + .02, y), (x + .05, y)]), fill=45, width=k)
        pen.line(path([(.04, .92), (.95, .92)]), fill=35, width=k)
    else:
        # A moving object and converging speed lines.
        center = rng.uniform(.40, .68)
        for x in np.linspace(.03, .97, 13):
            y = rng.choice([.08, .94])
            end_y = .65 * y + .35 * .50
            pen.line(path([(x, y), (.60 * x + .40 * center, end_y)]), fill=51, width=k)
        pen.ellipse(box(center - .19, .37, center + .19, .64), outline=20, width=k + 1)
        shade.ellipse(box(center - .12, .41, center + .12, .60), fill=161)
        pen.line(path([(center - .21, .5), (center - .09, .27), (center + .1, .34),
                       (center + .16, .55), (center + .02, .72)]), fill=31, width=k)
    bubble_x = rng.uniform(.07, .22)
    bubble = box(bubble_x, .08, bubble_x + .23, .27)
    shade.ellipse(bubble, fill=255)
    pen.ellipse(bubble, fill=255, outline=41, width=k)
    pen.line(path([(bubble_x + .07, .26), (bubble_x + .055, .30),
                   (bubble_x + .105, .27)]), fill=41, width=k)
    for x in (.05, .10, .15):
        pen.line(path([(bubble_x + x, .14), (bubble_x + x + .025, .15),
                       (bubble_x + x + .01, .19), (bubble_x + x + .028, .20)]), fill=46, width=k)
    return tones, ink


def draw_page(layout, seed):
    width, height, direction, polygons = LAYOUTS[layout]
    rng = np.random.default_rng(seed)
    pixels = Image.new("L", (width, height), 255)
    ink = Image.new("L", pixels.size, 255)
    shift_x, shift_y = rng.integers(-4, 5, size=2).tolist()
    panels = [[(x + shift_x, y + shift_y) for x, y in polygon] for polygon in polygons]
    for index, polygon in enumerate(panels):
        x1, y1, x2, y2 = bounds(polygon)
        art, strokes = sketch(x2 - x1 + 1, y2 - y1 + 1, rng, int(rng.integers(0, 12)))
        local = [(x - x1, y - y1) for x, y in polygon]
        mask = Image.new("L", art.size, 0)
        ImageDraw.Draw(mask).polygon(local, fill=255)
        pixels.paste(art, (x1, y1), mask)
        ink.paste(strokes, (x1, y1), mask)
        if layout != "unframed":
            ImageDraw.Draw(ink).line([*polygon, polygon[0]], fill=int(rng.integers(16, 44)),
                                     width=int(rng.integers(3, 6)), joint="curve")
    if layout == "spread":
        ImageDraw.Draw(pixels).rectangle((390, 0, 407, height), fill=220)
        ImageDraw.Draw(pixels).line([(400, 0), (400, height)], fill=174, width=3)
    if layout == "failed":
        # Sparse front-matter ornament. There are deliberately no panels.
        pen = ImageDraw.Draw(ink)
        pen.arc((151, 252, 265, 348), 22, 318, fill=47, width=3)
        pen.line([(173, 341), (207, 362), (247, 344)], fill=41, width=3)
    composite = np.minimum(np.asarray(pixels), np.asarray(ink))
    return Image.fromarray(composite), ink.point(lambda value: 255 if value < 128 else 0), panels, direction


def distort(clean, ink, panels, defect, seed):
    rng = np.random.default_rng(seed)
    angle = float(rng.choice([-1, 1]) * rng.uniform(2, 4)) if defect == "skew" else 0.0
    width, height = clean.size
    if angle:
        clean = clean.rotate(angle, Image.Resampling.BICUBIC, fillcolor=255)
        ink = ink.rotate(angle, Image.Resampling.NEAREST, fillcolor=0)
        radians = math.radians(angle)
        cx, cy = width / 2, height / 2
        panels = [[(round(cx + (x - cx) * math.cos(radians) + (y - cy) * math.sin(radians)),
                    round(cy - (x - cx) * math.sin(radians) + (y - cy) * math.cos(radians)))
                   for x, y in polygon] for polygon in panels]
        panels = [[(max(0, min(width, x)), max(0, min(height, y))) for x, y in polygon]
                  for polygon in panels]
    scan = clean.copy()
    if defect == "lowres":
        scan = scan.resize((width // 2, height // 2), Image.Resampling.BOX)
        scan = scan.resize((width, height), Image.Resampling.BICUBIC)
    if defect in {"blur", "compound"}:
        radius = rng.uniform(.65, 1.45) if defect == "blur" else rng.uniform(.3, .65)
        scan = scan.filter(ImageFilter.GaussianBlur(radius))
    if defect in {"faded", "grain", "compound"}:
        luminance = np.asarray(scan).astype(np.float32)
        if defect in {"faded", "compound"}:
            x = np.arange(width, dtype=np.float32) / width
            paper = 235 - 26 * np.cos(x * np.pi * 1.5 + rng.uniform(0, 2 * np.pi))
            luminance = luminance * rng.uniform(.50, .72) + paper - 143
        if defect in {"grain", "compound"}:
            luminance += rng.normal(0, rng.uniform(7, 17), size=luminance.shape)
            specks = rng.random(size=luminance.shape)
            luminance[specks < .003] -= 115
            luminance[specks > .998] += 115
        scan = Image.fromarray(np.uint8(np.clip(luminance, 0, 255)))
    if defect in {"jpeg", "compound"}:
        with io.BytesIO() as data:
            scan.save(data, format="JPEG", quality=int(rng.integers(12, 31)))
            data.seek(0)
            scan = Image.open(data).convert("L")
    return scan, clean, ink, panels, angle


def page_samples(seeds):
    for layout_index, layout in enumerate(LAYOUTS):
        for seed in seeds:
            drawing_seed = seed + layout_index * 10000
            clean, ink, panels, direction = draw_page(layout, drawing_seed)
            for index, defect in enumerate(DEFECTS):
                scan, target, ink_mask, boxes, angle = distort(
                    clean, ink, panels, defect, drawing_seed + (index + 1) * 100000
                )
                page = {
                    "id": f"{layout}-{seed}-{defect}", "layout": layout, "direction": direction,
                    "width": scan.width, "height": scan.height, "defect": defect,
                    "angleDegrees": angle,
                    "panels": [
                        {"id": f"p{index + 1}", "bbox": bounds(polygon), "polygon": polygon}
                        for index, polygon in enumerate(boxes)
                    ],
                }
                yield page, scan, target, ink_mask


def write_corpus(output):
    output.mkdir(parents=True, exist_ok=True)
    manifest = {
        "schemaVersion": 1,
        "license": "CC0-1.0",
        "source": "intelligence/vision_corpus.py",
        "evaluationSeeds": list(EVAL_SEEDS),
        "pages": [],
    }
    for page, scan, clean, ink in page_samples(EVAL_SEEDS):
        page["sha256"] = {}
        for name, image in (("scan", scan), ("clean", clean), ("ink", ink)):
            relative = Path(page["id"]) / f"{name}.png"
            target = output / relative
            target.parent.mkdir(exist_ok=True)
            image.save(target)
            page[name] = relative.as_posix()
            page["sha256"][name] = hashlib.sha256(target.read_bytes()).hexdigest()
        manifest["pages"].append(page)
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    (output / "LICENSE.txt").write_bytes(Path(__file__).with_name("CC0-1.0.txt").read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    options = parser.parse_args()
    write_corpus(options.output)


if __name__ == "__main__":
    main()
