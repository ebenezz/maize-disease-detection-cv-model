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
            from ai_edge_litert.interpreter import Interpreter as LiteRtInterpreter  # type: ignore

            interpreter_cls = LiteRtInterpreter
        except ImportError:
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

    @staticmethod
    def _validate_leaf_image(img_arr: np.ndarray) -> tuple[bool, str | None]:
        """Pre-inference check to reject non-plant, blank, or poorly exposed photos."""
        rgb = img_arr / 255.0
        brightness = float(rgb.mean())
        if brightness < 0.08 or brightness > 0.94:
            return (
                False,
                "Image is too dark or overexposed. Please retake the photo in even natural light.",
            )

        r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
        max_c = np.maximum(np.maximum(r, g), b)
        min_c = np.minimum(np.minimum(r, g), b)
        delta = max_c - min_c
        sat = np.where(max_c > 1e-5, delta / np.maximum(max_c, 1e-5), 0.0)

        hue = np.zeros_like(max_c)
        non_zero = delta > 1e-5
        r_mask = non_zero & (max_c == r)
        g_mask = non_zero & (max_c == g)
        b_mask = non_zero & (max_c == b)
        hue[r_mask] = (60.0 * (((g[r_mask] - b[r_mask]) / delta[r_mask]) % 6.0))
        hue[g_mask] = (60.0 * (((b[g_mask] - r[g_mask]) / delta[g_mask]) + 2.0))
        hue[b_mask] = (60.0 * (((r[b_mask] - g[b_mask]) / delta[b_mask]) + 4.0))

        # Accept healthy greens and diseased yellow-green / olive / rust-tan / brown leaf tones
        plant_mask = (hue >= 12.0) & (hue <= 165.0) & (sat >= 0.14) & (max_c >= 0.10)
        plant_ratio = float(plant_mask.mean())

        h, w = plant_mask.shape
        center_mask = plant_mask[h // 4 : (3 * h) // 4, w // 4 : (3 * w) // 4]
        center_plant_ratio = float(center_mask.mean())

        if plant_ratio < 0.25 or center_plant_ratio < 0.22:
            return (
                False,
                "No maize leaf detected in the center of the frame. Please frame a single maize leaf clearly.",
            )
        return True, None

    @staticmethod
    def _normalized_entropy(probs_map: dict[str, float]) -> float:
        probs = np.array([max(1e-7, float(p)) for p in probs_map.values()], dtype=np.float64)
        probs /= probs.sum()
        if len(probs) <= 1:
            return 0.0
        return float(-np.sum(probs * np.log(probs)) / np.log(len(probs)))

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

        if not demo_override:
            is_leaf, reason = self._validate_leaf_image(arr)
            if not is_leaf:
                return {
                    "label": "Not a Maize Leaf",
                    "confidence": 0.0,
                    "confidence_pct": 0.0,
                    "is_uncertain": True,
                    "is_valid_leaf": False,
                    "rejection_reason": reason,
                    "probabilities": {},
                    "model_mode": self.model_mode,
                }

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

        sorted_probs = sorted(probs_map.values(), reverse=True)
        best_label = max(probs_map, key=lambda key: probs_map[key])
        confidence = float(probs_map[best_label])
        margin = confidence - (float(sorted_probs[1]) if len(sorted_probs) > 1 else 0.0)
        norm_entropy = self._normalized_entropy(probs_map)
        threshold = threshold_override if threshold_override is not None else config.CONFIDENCE_THRESHOLD

        # If real TFLite model has very low confidence (< 42%) and near-uniform entropy,
        # reject as non-maize rather than showing a misleading disease guess.
        if (
            self.model_mode == "tflite"
            and not demo_override
            and (confidence < 0.42 or (norm_entropy > 0.92 and margin < 0.10))
        ):
            return {
                "label": "Not a Maize Leaf",
                "confidence": 0.0,
                "confidence_pct": 0.0,
                "is_uncertain": True,
                "is_valid_leaf": False,
                "rejection_reason": (
                    "Could not recognize a maize leaf with sufficient confidence. "
                    "Please retake the photo showing a single maize leaf clearly."
                ),
                "probabilities": {},
                "model_mode": self.model_mode,
            }

        is_uncertain = confidence < threshold or (norm_entropy > 0.88 and margin < 0.12)

        return {
            "label": best_label,
            "confidence": round(confidence, 4),
            "confidence_pct": round(confidence * 100, 1),
            "is_uncertain": is_uncertain,
            "is_valid_leaf": True,
            "rejection_reason": None,
            "probabilities": probs_map,
            "model_mode": self.model_mode if not demo_override else "demo_override",
        }


predictor = MaizePredictor()
