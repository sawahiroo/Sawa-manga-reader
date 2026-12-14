"""Fit and export the original CC0 Sawa scan-restoration ONNX candidate."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

from vision_corpus import TRAIN_SEEDS, page_samples

MODEL_ID = "sawa-scan-restore"
MODEL_VERSION = "1.0.0"
SOURCE = "intelligence/vision_model.py"
RADIUS = 2
KERNEL_SIZE = 2 * RADIUS + 1


def fit_kernel():
    rng = np.random.default_rng(69279)
    dimensions = KERNEL_SIZE ** 2 + 1
    gram = np.zeros((dimensions, dimensions), dtype=np.float64)
    response = np.zeros(dimensions, dtype=np.float64)
    for _, scan, clean, _ in page_samples(TRAIN_SEEDS):
        image = np.asarray(scan, dtype=np.float64) / 255
        target = np.asarray(clean, dtype=np.float64) / 255
        padded = np.pad(image, RADIUS, mode="edge")
        neighborhoods = np.lib.stride_tricks.sliding_window_view(padded, (KERNEL_SIZE, KERNEL_SIZE))
        uniform = rng.integers(0, target.size, 1600)
        dark = np.flatnonzero(target < .80)
        sampled_ink = rng.choice(dark, min(dark.size, 320), replace=False)
        y, x = np.unravel_index(np.concatenate((uniform, sampled_ink)), target.shape)
        patches = neighborhoods[y, x].reshape(len(y), -1)
        samples = np.column_stack((patches, np.ones(len(y))))
        gram += samples.T @ samples
        response += samples.T @ target[y, x]
    penalty = np.eye(dimensions) * 2
    penalty[-1, -1] = 0
    # Quantize the fitted coefficients before export so small BLAS rounding errors
    # do not change the serialized model across the supported research environments.
    coefficients = np.round(np.linalg.solve(gram + penalty, response), 6).astype(np.float32)
    return coefficients[:-1].reshape(1, 1, KERNEL_SIZE, KERNEL_SIZE), coefficients[-1:]


def make_model():
    kernel, intercept = fit_kernel()
    initializers = [
        numpy_helper.from_array(kernel, "weights"),
        numpy_helper.from_array(intercept, "bias"),
        numpy_helper.from_array(np.array([0, 0, RADIUS, RADIUS, 0, 0, RADIUS, RADIUS],
                                         dtype=np.int64), "padding"),
        numpy_helper.from_array(np.array(0, dtype=np.float32), "dark"),
        numpy_helper.from_array(np.array(1, dtype=np.float32), "light"),
    ]
    graph = helper.make_graph(
        [
            helper.make_node("Pad", ["image", "padding"], ["padded"], mode="edge"),
            helper.make_node("Conv", ["padded", "weights", "bias"], ["filtered"]),
            helper.make_node("Clip", ["filtered", "dark", "light"], ["restored"]),
        ],
        MODEL_ID,
        [helper.make_tensor_value_info("image", TensorProto.FLOAT, [1, 1, "height", "width"])],
        [helper.make_tensor_value_info("restored", TensorProto.FLOAT, [1, 1, "height", "width"])],
        initializers,
    )
    model = helper.make_model(
        graph, producer_name="Sawa", producer_version=MODEL_VERSION, ir_version=8,
        opset_imports=[helper.make_operatorsetid("", 13)],
    )
    helper.set_model_props(model, {"license": "CC0-1.0", "source": SOURCE})
    onnx.checker.check_model(model)
    return model.SerializeToString(deterministic=True)


def write_model(output, bundle):
    model = make_model()
    if output:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(model)
        return
    bundle.mkdir(parents=True, exist_ok=True)
    license_text = Path(__file__).with_name("CC0-1.0.txt").read_bytes().replace(b"\r\n", b"\n")
    (bundle / "model.onnx").write_bytes(model)
    (bundle / "LICENSE.txt").write_bytes(license_text)
    manifest = {
        "schemaVersion": 1,
        "id": MODEL_ID,
        "version": MODEL_VERSION,
        "format": "grayscale-f32-nchw-v1",
        "sha256": hashlib.sha256(model).hexdigest(),
        "license": "CC0-1.0",
        "licenseSha256": hashlib.sha256(license_text).hexdigest(),
        "source": SOURCE,
    }
    (bundle / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    destinations = parser.add_mutually_exclusive_group(required=True)
    destinations.add_argument("--output", type=Path)
    destinations.add_argument("--bundle", type=Path)
    options = parser.parse_args()
    write_model(options.output, options.bundle)


if __name__ == "__main__":
    main()
