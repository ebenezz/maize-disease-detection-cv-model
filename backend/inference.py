"""TFLite inference service with graceful demo fallback for Maize Leaf Doctor."""

import io
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from . import config

IMG_SIZE = (224, 224)

HEALTHY = "Healthy"
COMMON_RUST = "Common Rust"
GRAY_LEAF_SPOT = "Gray Leaf Spot"
NORTHERN_LEAF_BLIGHT = "Northern Leaf Blight"

_LABEL_ALIASES = {
    "healthy": HEALTHY,
    "common_rust": COMMON_RUST,
    "common rust": COMMON_RUST,
    "gray_leaf_spot": GRAY_LEAF_SPOT,
    "gray leaf spot": GRAY_LEAF_SPOT,
    "northern_leaf_blight": NORTHERN_LEAF_BLIGHT,
    "northern leaf blight": NORTHERN_LEAF_BLIGHT,
    "blight": NORTHERN_LEAF_BLIGHT,
}


def normalize_label(raw_label: str) -> str:
    """Normalize folder-style class names (e.g. Common_Rust) to display names."""
    cleaned = raw_label.strip()
    return _LABEL_ALIASES.get(cleaned.lower(), cleaned.replace("_", " "))


class MaizePredictor:
    """Loads a TFLite model when available or runs a deterministic visual fallback."""

    def __init__(self) -> None:
        self._interpreter: Any = None
        self._input_details: Any = None
        self._output_details: Any = None
        self._loaded_model_mtime: float | None = None
        self.classes: list[str] = list(config.DEFAULT_CLASSES)
        self.model_mode: str = "demo_fallback"

    def _load_labels(self, labels_path: Path) -> list[str]:
        if labels_path.exists():
            lines = [normalize_label(line) for line in labels_path.read_text(encoding="utf-8").splitlines() if line.strip()]
            if lines:
                return lines
        return list(config.DEFAULT_CLASSES)

    def _try_load_tflite(self) -> None:
        model_path = config.MODEL_PATH
        if not model_path.exists():
            self._interpreter = None
            self.model_mode = "demo_fallback"
            self.classes = self._load_labels(config.LABELS_PATH)
            return

        mtime = model_path.stat().st_mtime
        if self._interpreter is not None and self._loaded_model_mtime == mtime:
            return

        interpreter_cls = None
        try:
            import tflite_runtime.interpreter as tflite_rt  # type: ignore

            interpreter_cls = tflite_rt.Interpreter
        except ImportError:
            try:
                import tensorflow as tf  # type: ignore

                tf_lite: Any = getattr(tf, "lite")
                interpreter_cls = tf_lite.Interpreter
            except ImportError:
                interpreter_cls = None

        if interpreter_cls is None:
            self._interpreter = None
            self.model_mode = "demo_fallback"
            self.classes = self._load_labels(config.LABELS_PATH)
            return

        interpreter = interpreter_cls(model_path=str(model_path))
        interpreter.allocate_tensors()
        self._interpreter = interpreter
        self._input_details = interpreter.get_input_details()[0]
        self._output_details = interpreter.get_output_details()[0]
        self._loaded_model_mtime = mtime
        self.classes = self._load_labels(config.LABELS_PATH)
        self.model_mode = "tflite"

    def get_model_info(self, threshold_override: float | None = None) -> dict[str, Any]:
        """Return active model metadata and availability status."""
        self._try_load_tflite()
        return {
            "model_name": "Maize MobileNetV2",
            "version": "1.0.0" if self.model_mode == "tflite" else "demo-fallback-v1",
            "model_mode": self.model_mode,
            "tflite_exists": config.MODEL_PATH.exists(),
            "confusion_matrix_exists": config.CONFUSION_MATRIX_PATH.exists(),
            "confidence_threshold": threshold_override if threshold_override is not None else config.CONFIDENCE_THRESHOLD,
            "classes": self.classes,
        }

    def _heuristic_fallback(self, img_arr: np.ndarray, demo_override: str | None) -> dict[str, float]:
        if demo_override == "low_conf":
            return {
                HEALTHY: 0.22,
                COMMON_RUST: 0.48,
                GRAY_LEAF_SPOT: 0.18,
                NORTHERN_LEAF_BLIGHT: 0.12,
            }
        if demo_override and normalize_label(demo_override) in config.DEFAULT_CLASSES:
            chosen = normalize_label(demo_override)
            remainder = 0.09 / (len(config.DEFAULT_CLASSES) - 1)
            return {cls: (0.91 if cls == chosen else round(remainder, 4)) for cls in config.DEFAULT_CLASSES}

        # Deterministic color-statistics heuristic when no .tflite checkpoint exists yet
        rgb = img_arr / 255.0
        r_mean, g_mean, b_mean = float(rgb[:, :, 0].mean()), float(rgb[:, :, 1].mean()), float(rgb[:, :, 2].mean())
        brightness = float(rgb.mean())
        green_excess = g_mean - max(r_mean, b_mean)
        rust_signal = max(0.0, r_mean - b_mean) * (1.0 - max(0.0, green_excess))

        if brightness < 0.14 or brightness > 0.92:
            # Very dark or washed-out image -> trigger low-confidence guardrail
            return {
                HEALTHY: 0.31,
                COMMON_RUST: 0.27,
                GRAY_LEAF_SPOT: 0.22,
                NORTHERN_LEAF_BLIGHT: 0.20,
            }
        if green_excess > 0.08:
            return {HEALTHY: 0.86, COMMON_RUST: 0.06, GRAY_LEAF_SPOT: 0.04, NORTHERN_LEAF_BLIGHT: 0.04}
        if rust_signal > 0.12:
            return {HEALTHY: 0.08, COMMON_RUST: 0.78, GRAY_LEAF_SPOT: 0.08, NORTHERN_LEAF_BLIGHT: 0.06}
        if abs(r_mean - g_mean) < 0.05 and b_mean > 0.22:
            return {HEALTHY: 0.07, COMMON_RUST: 0.09, GRAY_LEAF_SPOT: 0.74, NORTHERN_LEAF_BLIGHT: 0.10}
        return {HEALTHY: 0.08, COMMON_RUST: 0.11, GRAY_LEAF_SPOT: 0.12, NORTHERN_LEAF_BLIGHT: 0.69}

    def predict(
        self,
        image_bytes: bytes,
        demo_override: str | None = None,
        threshold_override: float | None = None,
    ) -> dict[str, Any]:
        """Run leaf classification on raw uploaded image bytes."""
        self._try_load_tflite()
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize(IMG_SIZE)
        arr = np.asarray(img, dtype=np.float32)

        if self.model_mode == "tflite" and self._interpreter is not None and not demo_override:
            input_tensor = np.expand_dims(arr, axis=0)
            self._interpreter.set_tensor(self._input_details["index"], input_tensor)
            self._interpreter.invoke()
            raw_probs = self._interpreter.get_tensor(self._output_details["index"])[0]
            probs_map = {
                (self.classes[i] if i < len(self.classes) else f"Class {i}"): round(float(prob), 4)
                for i, prob in enumerate(raw_probs)
            }
        else:
            probs_map = self._heuristic_fallback(arr, demo_override)

        best_label = max(probs_map, key=lambda key: probs_map[key])
        confidence = float(probs_map[best_label])
        threshold = threshold_override if threshold_override is not None else config.CONFIDENCE_THRESHOLD
        is_uncertain = confidence < threshold

        return {
            "label": best_label,
            "confidence": round(confidence, 4),
            "confidence_pct": round(confidence * 100, 1),
            "is_uncertain": is_uncertain,
            "probabilities": probs_map,
            "model_mode": self.model_mode if not demo_override else "demo_override",
        }


predictor = MaizePredictor()
