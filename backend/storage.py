"""Supabase Storage helper for persisting maize leaf images outside the database."""

import base64
import re
import uuid

import httpx

from . import config

_DATA_URL_RE = re.compile(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", re.DOTALL)
_EXT_MAP = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}


def upload_leaf_image_if_configured(
    image_data_url: str | None,
    client_id: str | None = None,
) -> str | None:
    """Upload a base64 data URL to Supabase Storage and return its public URL.

    Falls back to returning the original ``image_data_url`` unchanged when
    Supabase Storage env vars are not set, the input is already an HTTP URL,
    or the upload fails.
    """
    if not image_data_url or image_data_url.startswith(("http://", "https://")):
        return image_data_url
    if not config.SUPABASE_URL or not config.SUPABASE_SERVICE_ROLE_KEY:
        return image_data_url

    match = _DATA_URL_RE.match(image_data_url.strip())
    if not match:
        return image_data_url

    mime_type, b64_payload = match.group(1).lower(), match.group(2)
    try:
        raw_bytes = base64.b64decode(b64_payload)
    except Exception:
        return image_data_url

    ext = _EXT_MAP.get(mime_type, "jpg")
    safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", client_id or "") or uuid.uuid4().hex
    object_path = f"scans/{safe_id}-{uuid.uuid4().hex[:8]}.{ext}"
    bucket = config.SUPABASE_STORAGE_BUCKET

    upload_url = f"{config.SUPABASE_URL}/storage/v1/object/{bucket}/{object_path}"
    headers = {
        "Authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": config.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": mime_type,
        "x-upsert": "true",
    }

    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(upload_url, headers=headers, content=raw_bytes)
        if resp.status_code in (200, 201):
            return f"{config.SUPABASE_URL}/storage/v1/object/public/{bucket}/{object_path}"
    except Exception:
        pass

    return image_data_url
