"""Export a trained Keras maize model to TFLite and verify inference."""

import argparse
from pathlib import Path
from typing import Any

import numpy as np
import tensorflow as tf
from PIL import Image

tf_lite: Any = getattr(tf, "lite")


IMG_SIZE = (224, 224)


def convert_to_tflite(model_path: Path, output_path: Path, float16: bool = True) -> None:
    """Convert a .keras model to .tflite with optional float16 quantization."""
    model = tf.keras.models.load_model(model_path)
    converter = tf_lite.TFLiteConverter.from_keras_model(model)
    converter.optimizations = [tf_lite.Optimize.DEFAULT]
    if float16:
        converter.target_spec.supported_types = [tf.float16]

    tflite_model = converter.convert()
    output_path.write_bytes(tflite_model)
    size_mb = len(tflite_model) / (1024 * 1024)
    print(f"Exported TFLite model to {output_path} ({size_mb:.2f} MB)")


def verify_tflite(tflite_path: Path, labels_path: Path, sample_image: Path | None) -> None:
    """Run a single inference pass with TFLite Interpreter to verify shapes and outputs."""
    interpreter = tf_lite.Interpreter(model_path=str(tflite_path))
    interpreter.allocate_tensors()

    input_details = interpreter.get_input_details()[0]
    output_details = interpreter.get_output_details()[0]

    if sample_image and sample_image.exists():
        img = Image.open(sample_image).convert("RGB").resize(IMG_SIZE)
        arr = np.asarray(img, dtype=np.float32)
    else:
        rng = np.random.default_rng()
        arr = rng.uniform(0, 255, size=(*IMG_SIZE, 3)).astype(np.float32)

    input_tensor = np.expand_dims(arr, axis=0)
    interpreter.set_tensor(input_details["index"], input_tensor)
    interpreter.invoke()

    probs = interpreter.get_tensor(output_details["index"])[0]
    pred_idx = int(np.argmax(probs))

    labels = labels_path.read_text(encoding="utf-8").splitlines() if labels_path.exists() else []
    label = labels[pred_idx] if pred_idx < len(labels) else f"class_{pred_idx}"
    print(f"Verification prediction: {label} ({probs[pred_idx] * 100:.1f}%)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Export trained maize model to TFLite.")
    parser.add_argument("--model_path", type=Path, default=Path("./checkpoints/maize_mobilenetv2.keras"))
    parser.add_argument("--output_dir", type=Path, default=Path("./checkpoints"))
    parser.add_argument("--sample_image", type=Path, default=None)
    parser.add_argument("--no_float16", action="store_true")
    args = parser.parse_args()

    if not args.model_path.exists():
        raise FileNotFoundError(f"Model file not found: {args.model_path}")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    tflite_path = args.output_dir / "maize_mobilenetv2.tflite"
    labels_path = args.output_dir / "labels.txt"

    convert_to_tflite(args.model_path, tflite_path, float16=not args.no_float16)
    verify_tflite(tflite_path, labels_path, args.sample_image)


if __name__ == "__main__":
    main()
