"""Compare panel detection, scan restoration and ink masks on annotated pages."""

import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import platform
import statistics
import subprocess
import sys
import time

import numpy as np
from PIL import Image
import psutil
from scipy import ndimage
from scipy.optimize import linear_sum_assignment
from scipy.special import expit
from skimage.filters import threshold_otsu
from skimage.metrics import structural_similarity

MIB = 1024 ** 2
RFDETR_SHA256 = "38d42cd9717359914aa40376ec554c7741e4abf37c989ce8a16e6c7c9bc37a29"
METHODS = (
    "panels-classical", "panels-onnx-prefilter",
    "restore-input", "restore-classical", "restore-onnx",
    "ink-classical", "ink-onnx",
)


def classic_restore(image):
    sample = image[::3, ::3]
    low, high = np.percentile(sample, [1, 98])
    low = min(low, .24)
    high = max(high, low + .25)
    balanced = np.clip((image - low) / (high - low), 0, 1)
    smoothed = ndimage.gaussian_filter(balanced, .45)
    soft = ndimage.gaussian_filter(smoothed, 1)
    return np.clip(smoothed + .6 * (smoothed - soft), 0, 1)


def ink_mask(image):
    return image < min(.70, float(threshold_otsu(image)))


def classical_boxes(image):
    dark = image < threshold_otsu(image)
    segments = ndimage.binary_closing(dark, structure=np.ones((5, 5), dtype=bool))
    labels, _ = ndimage.label(~segments)
    height, width = image.shape
    counts = np.bincount(labels.ravel())
    boxes = []
    for label, (ys, xs) in enumerate(ndimage.find_objects(labels), 1):
        x1, y1, x2, y2 = xs.start, ys.start, xs.stop, ys.stop
        w, h = x2 - x1, y2 - y1
        if (x1 <= 2 or y1 <= 2 or x2 >= width - 2 or y2 >= height - 2
                or w < width * .12 or h < height * .047
                or counts[label] < max(width * height * .014, w * h * .30)):
            continue
        boxes.append([x1 - 2, y1 - 2, x2 + 2, y2 + 2])
    return boxes


def order_boxes(boxes, width, height, direction):
    midpoint = width / 2
    left = [box for box in boxes if box[2] <= midpoint]
    right = [box for box in boxes if box[0] >= midpoint]
    if width > 1.2 * height and left and right and len(left) + len(right) == len(boxes):
        halves = [right, left] if direction == "rtl" else [left, right]
        return [box for half in halves for box in order_boxes(half, width / 2, height, direction)]
    remaining = sorted(boxes, key=lambda box: box[1])
    ordered = []
    while remaining:
        anchor, *others = remaining
        row = [anchor]
        remaining = []
        for box in others:
            overlap = min(anchor[3], box[3]) - max(anchor[1], box[1])
            if overlap >= .55 * min(anchor[3] - anchor[1], box[3] - box[1]):
                row.append(box)
            else:
                remaining.append(box)
        ordered.extend(sorted(row, key=lambda box: box[0] + box[2], reverse=direction == "rtl"))
    return ordered


def load_session(model):
    import onnxruntime as runtime

    configuration = runtime.SessionOptions()
    configuration.intra_op_num_threads = 1
    configuration.inter_op_num_threads = 1
    return runtime.InferenceSession(str(model), sess_options=configuration,
                                    providers=["CPUExecutionProvider"])


def onnx_restore(session, image):
    return session.run(["restored"], {"image": image[None, None, :, :]})[0][0, 0]


def rfdetr_boxes(session, image):
    height, width = image.shape
    resized = Image.fromarray(np.rint(image * 255).astype(np.uint8)).resize(
        (576, 576), Image.Resampling.BILINEAR
    )
    rgb = np.broadcast_to(np.float32(resized) / np.float32(255), (3, 576, 576))
    mean = np.array([.485, .456, .406], dtype=np.float32)[:, None, None]
    std = np.array([.229, .224, .225], dtype=np.float32)[:, None, None]
    detections, labels = session.run(["dets", "labels"], {"input": ((rgb - mean) / std)[None]})
    boxes = []
    for x, y, w, h in detections[0, expit(labels[0, :, 1]) >= .40]:
        bounds = np.clip([x - w / 2, y - h / 2, x + w / 2, y + h / 2], 0, 1)
        boxes.append((bounds * [width, height, width, height]).tolist())
    return boxes


def operation(method, model, upstream):
    session = None
    restore = classic_restore
    select_boxes = classical_boxes
    if "onnx" in method:
        session = load_session(model)

        def restore(image):
            return onnx_restore(session, image)

    if method == "panels-rfdetr":
        session = load_session(upstream)

        def select_boxes(image):
            return rfdetr_boxes(session, image)

    task = method.split("-", 1)[0]
    if task == "panels":
        def run(image, page):
            if method == "panels-onnx-prefilter":
                image = restore(image)
            boxes = select_boxes(image)
            return order_boxes(boxes, page["width"], page["height"], page["direction"])

        return run
    if task == "ink":
        return lambda image, page: ink_mask(restore(image))
    if method == "restore-input":
        return lambda image, page: image
    return lambda image, page: restore(image)


def iou(first, second):
    width = max(0, min(first[2], second[2]) - max(first[0], second[0]))
    height = max(0, min(first[3], second[3]) - max(first[1], second[1]))
    intersection = width * height
    first_area = (first[2] - first[0]) * (first[3] - first[1])
    second_area = (second[2] - second[0]) * (second[3] - second[1])
    union = first_area + second_area - intersection
    return intersection / union if union else 0


def detection_quality(predicted, truth):
    matches = []
    if predicted and truth:
        scores = np.array([[iou(a, b) for b in truth] for a in predicted])
        # Maximize the number of admissible matches before maximizing their IoU.
        eligible = np.where(scores >= .5, scores + min(scores.shape), 0)
        rows, columns = linear_sum_assignment(eligible, maximize=True)
        matches = [(r, c, float(scores[r, c])) for r, c in zip(rows, columns) if scores[r, c] >= .5]
    concordant = sum(a[1] < b[1] for index, a in enumerate(matches) for b in matches[index + 1:])
    exact = [match[1] for match in matches] == list(range(len(truth))) and len(predicted) == len(truth)
    return {
        "tp": len(matches), "predicted": len(predicted), "truth": len(truth),
        "sumIoU": sum(match[2] for match in matches), "concordant": int(concordant),
        "pairs": math.comb(len(matches), 2), "exact": exact,
        "negative": not truth, "falsePositivePage": not truth and bool(predicted),
    }


def quality(task, output, page, corpus):
    if task == "panels":
        return detection_quality(output, [panel["bbox"] for panel in page["panels"]])
    if task == "restore":
        reference = read_image(corpus / page["clean"])
        return {
            "mse": float(np.mean(np.square(output - reference))),
            "ssim": float(structural_similarity(reference, output, data_range=1.0,
                                                gaussian_weights=True, use_sample_covariance=False)),
        }
    truth = read_image(corpus / page["ink"]) > .5
    return {"tp": int(np.count_nonzero(output & truth)), "predicted": int(np.count_nonzero(output)),
            "truth": int(np.count_nonzero(truth))}


def summarize(method, entries):
    def total(key):
        return sum(entry[key] for entry in entries)

    def ratio(a, b):
        return a / b if b else None

    task = method.split("-", 1)[0]
    elapsed = [entry["ms"] for entry in entries]
    summary = {"pages": len(entries), "p50Ms": statistics.median(elapsed),
               "p95Ms": float(np.percentile(elapsed, 95))}
    if task in ("panels", "ink"):
        tp, predicted, truth = total("tp"), total("predicted"), total("truth")
        summary.update({"truePositive": tp, "predicted": predicted, "truth": truth,
                        "precision": ratio(tp, predicted), "recall": ratio(tp, truth),
                        "f1": ratio(2 * tp, predicted + truth)})
    if task == "panels":
        summary.update({"matchedMeanIoU": ratio(total("sumIoU"), total("tp")),
                        "pairOrder": ratio(total("concordant"), total("pairs")),
                        "orderPairs": total("pairs"), "exactPages": total("exact"),
                        "negativePages": total("negative"), "falsePositivePages": total("falsePositivePage")})
    if task == "restore":
        mse = total("mse") / len(entries)
        summary.update({"psnrDb": -10 * math.log10(mse) if mse else None,
                        "ssim": total("ssim") / len(entries),
                        "perfectPages": sum(entry["mse"] == 0 for entry in entries)})
    return summary


def read_image(path):
    with Image.open(path) as image:
        return np.asarray(image, dtype=np.float32) / np.float32(255)


def process_memory():
    memory = psutil.Process().memory_info()
    if hasattr(memory, "peak_wset"):
        return memory.rss, memory.peak_wset
    import resource

    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return memory.rss, peak if sys.platform == "darwin" else peak * 1024


def benchmark(method, corpus, model, upstream, pages):
    task = method.split("-", 1)[0]
    baseline_rss, _ = process_memory()
    start = time.perf_counter()
    run = operation(method, model, upstream)
    setup_ms = (time.perf_counter() - start) * 1000
    first_page = pages[0]
    run(read_image(corpus / first_page["scan"]), first_page)
    timings = []
    for page in pages:
        scan = read_image(corpus / page["scan"])
        start = time.perf_counter()
        run(scan, page)
        timings.append((time.perf_counter() - start) * 1000)
    last_rss, peak_rss = process_memory()
    entries = []
    for page, elapsed in zip(pages, timings):
        output = run(read_image(corpus / page["scan"]), page)
        details = quality(task, output, page, corpus)
        entries.append({"id": page["id"], "layout": page["layout"], "defect": page["defect"],
                        "ms": elapsed, **details})
    return {
        "setupMs": setup_ms, "baselineRssMiB": baseline_rss / MIB, "lastRssMiB": last_rss / MIB,
        "peakRssMiB": peak_rss / MIB, "peakAboveBaselineMiB": (peak_rss - baseline_rss) / MIB,
        "all": summarize(method, entries),
        "groups": {
            group: {
                name: summarize(method, [entry for entry in entries if entry[group] == name])
                for name in sorted({entry[group] for entry in entries})
            }
            for group in ("layout", "defect")
        },
        "pages": entries,
    }


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify_corpus(folder, pages):
    for page in pages:
        for key in ("scan", "clean", "ink"):
            path = folder / page[key]
            binary = path.read_bytes()
            if hashlib.sha256(binary).hexdigest() != page["sha256"][key]:
                raise ValueError(f"{path}: manifest hash mismatch")
            with Image.open(io.BytesIO(binary)) as image:
                if image.size != (page["width"], page["height"]) or image.mode != "L":
                    raise ValueError(f"{path}: expected grayscale with documented dimensions")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corpus", type=Path, required=True)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--upstream", type=Path, help="Local copy of pinned forkger RF-DETR ONNX")
    parser.add_argument("--output", type=Path, help="JSON report written by the parent process")
    parser.add_argument("--method", choices=(*METHODS, "panels-rfdetr"), help=argparse.SUPPRESS)
    options = parser.parse_args()
    if options.upstream and sha256(options.upstream) != RFDETR_SHA256:
        parser.error("The RF-DETR model SHA-256 differs from the pinned official artifact")
    pages = json.loads((options.corpus / "manifest.json").read_text(encoding="utf-8"))["pages"]
    if options.method:
        print(json.dumps(benchmark(options.method, options.corpus, options.model, options.upstream, pages),
                         allow_nan=False))
        return
    if not options.output:
        parser.error("--output is required")
    verify_corpus(options.corpus, pages)
    methods = list(METHODS)
    if options.upstream:
        methods.append("panels-rfdetr")
    report = {
        "environment": {"platform": platform.platform(), "cpu": platform.processor(),
                        "python": platform.python_version(), "logicalCpus": os.cpu_count(),
                        "onnxProvider": "CPUExecutionProvider", "threadsPerSession": 1},
        "manifestSha256": sha256(options.corpus / "manifest.json"),
        "modelSha256": sha256(options.model),
        "upstreamSha256": RFDETR_SHA256 if options.upstream else None,
        "methods": {},
    }
    for method in methods:
        child = subprocess.run(
            [sys.executable, *sys.argv, "--method", method], check=True,
            stdout=subprocess.PIPE, text=True, encoding="utf-8",
        )
        report["methods"][method] = json.loads(child.stdout)
        print(method, json.dumps(report["methods"][method]["all"]), flush=True)
    options.output.parent.mkdir(exist_ok=True, parents=True)
    options.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
