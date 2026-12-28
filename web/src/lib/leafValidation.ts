/**
 * Fast client-side pre-inference check on uploaded/captured leaf images.
 * Mirrors backend `_validate_leaf_image` so non-plant, dark, or overexposed
 * photos are flagged immediately on upload and in offline mode.
 */
export async function validateLeafBlob(
  blob: Blob
): Promise<{ isValid: boolean; reason: string | null }> {
  if (typeof document === "undefined") {
    return { isValid: true, reason: null };
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image"));
      el.src = url;
    });

    const size = 112;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { isValid: true, reason: null };

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    const totalPixels = size * size;

    let brightnessSum = 0;
    let plantCount = 0;
    let centerPlantCount = 0;
    let centerTotal = 0;
    const cMin = Math.floor(size / 4);
    const cMax = Math.floor((3 * size) / 4);

    for (let i = 0; i < data.length; i += 4) {
      const pxIdx = i / 4;
      const py = Math.floor(pxIdx / size);
      const px = pxIdx % size;
      const inCenter = px >= cMin && px < cMax && py >= cMin && py < cMax;
      if (inCenter) centerTotal += 1;

      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;

      brightnessSum += (r + g + b) / 3;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const delta = maxC - minC;
      const sat = maxC > 1e-5 ? delta / maxC : 0;

      let hue = 0;
      if (delta > 1e-5) {
        if (maxC === r) {
          hue = 60 * (((g - b) / delta) % 6);
          if (hue < 0) hue += 360;
        } else if (maxC === g) {
          hue = 60 * ((b - r) / delta + 2);
        } else {
          hue = 60 * ((r - g) / delta + 4);
        }
      }

      if (hue >= 28 && hue <= 165 && sat >= 0.14 && maxC >= 0.12) {
        plantCount += 1;
        if (inCenter) centerPlantCount += 1;
      }
    }

    const avgBrightness = brightnessSum / totalPixels;
    if (avgBrightness < 0.08 || avgBrightness > 0.94) {
      return {
        isValid: false,
        reason:
          "Image is too dark or overexposed. Please retake the photo in even natural light.",
      };
    }

    const plantRatio = plantCount / totalPixels;
    const centerPlantRatio = centerTotal > 0 ? centerPlantCount / centerTotal : plantRatio;
    if (plantRatio < 0.25 || centerPlantRatio < 0.22) {
      return {
        isValid: false,
        reason:
          "No maize leaf detected in the center of the frame. Please frame a single maize leaf clearly.",
      };
    }

    return { isValid: true, reason: null };
  } catch {
    return { isValid: true, reason: null };
  } finally {
    URL.revokeObjectURL(url);
  }
}
