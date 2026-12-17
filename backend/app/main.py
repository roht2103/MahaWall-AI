import asyncio
import base64
import json
import math
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from io import BytesIO
from threading import BoundedSemaphore
from time import perf_counter
from typing import Annotated

import cv2
import numpy as np
import torch
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field

from .config import (
    DEFAULT_STEPS,
    FRONTEND_ORIGINS,
    IMAGE_SIZE,
    MAX_IMAGE_DIMENSION,
    MAX_STEPS,
    MAX_UPLOAD_BYTES,
    STYLES,
)
from .model import ModelManager
from .wall import WallProcessor, green_preview, paint_wall

class GenerateRequest(BaseModel):
    style: str
    subject: str | None = Field(default=None, max_length=160)
    seed: int | None = Field(default=None, ge=0, le=2**31 - 1)
    width: int = Field(default=IMAGE_SIZE, ge=256, le=IMAGE_SIZE, multiple_of=8)
    height: int = Field(default=IMAGE_SIZE, ge=256, le=IMAGE_SIZE, multiple_of=8)
    steps: int = Field(default=DEFAULT_STEPS, ge=10, le=MAX_STEPS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="mahawall-gpu")
    app.state.capacity = BoundedSemaphore(2)
    app.state.models = ModelManager()
    loop = asyncio.get_running_loop()
    await loop.run_in_executor(app.state.executor, app.state.models.load)
    app.state.wall_processor = WallProcessor(app.state.models)
    try:
        yield
    finally:
        app.state.executor.shutdown(wait=True, cancel_futures=True)


app = FastAPI(title="MahaWall AI", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _encode_png(array):
    buffer = BytesIO()
    Image.fromarray(array.astype(np.uint8), mode="RGB").save(buffer, format="PNG")
    return buffer.getvalue()


def _data_url(array):
    encoded = base64.b64encode(_encode_png(array)).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def _read_room(image_bytes):
    try:
        with Image.open(BytesIO(image_bytes)) as source:
            source.verify()
        with Image.open(BytesIO(image_bytes)) as source:
            room = ImageOps.exif_transpose(source).convert("RGB")
            room.thumbnail(
                (MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION),
                Image.Resampling.LANCZOS,
            )
            return np.asarray(room, dtype=np.uint8)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError("The uploaded file is not a valid, supported image.") from error


def _parse_polygon(value, width, height):
    if not value:
        return None
    try:
        polygon = json.loads(value)
    except json.JSONDecodeError as error:
        raise ValueError("manual_polygon must be a JSON array of [x, y] points.") from error
    if not isinstance(polygon, list) or not 3 <= len(polygon) <= 100:
        raise ValueError("manual_polygon must contain between 3 and 100 points.")
    points = []
    for point in polygon:
        if (
            not isinstance(point, list)
            or len(point) != 2
            or any(not isinstance(value, (int, float)) for value in point)
            or any(not math.isfinite(value) for value in point)
        ):
            raise ValueError("Each manual_polygon point must be a numeric [x, y] pair.")
        x, y = point
        if not (0 <= x < width and 0 <= y < height):
            raise ValueError("manual_polygon points must be inside the uploaded image.")
        points.append((int(x), int(y)))
    return points


async def _run_in_gpu_worker(request, function, *args):
    if not request.app.state.capacity.acquire(blocking=False):
        raise HTTPException(
            status_code=429,
            detail="The image worker is busy. Wait for the current request and try again.",
        )
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(request.app.state.executor, function, *args)
    except torch.cuda.OutOfMemoryError as error:
        torch.cuda.empty_cache()
        raise HTTPException(
            status_code=503,
            detail="The GPU ran out of memory. Close other GPU applications and retry.",
        ) from error
    finally:
        request.app.state.capacity.release()


def _validate_style(style):
    if style not in STYLES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported style '{style}'. Choose one of: {', '.join(STYLES)}.",
        )


@app.get("/health")
async def health(request: Request):
    models = request.app.state.models
    return {
        "status": "ok" if models.loaded else "loading",
        "model_loaded": models.loaded,
        "gpu": models.gpu_info(),
        "styles": list(STYLES),
    }


@app.get("/styles")
async def styles():
    return [
        {"id": style_id, **details}
        for style_id, details in STYLES.items()
    ]


@app.post("/generate")
async def generate(payload: GenerateRequest, request: Request):
    _validate_style(payload.style)

    def generate_art():
        return request.app.state.models.generate(
            style=payload.style,
            subject=payload.subject,
            seed=payload.seed,
            width=payload.width,
            height=payload.height,
            steps=payload.steps,
        )

    started = perf_counter()
    image, seed, cache_hit = await _run_in_gpu_worker(request, generate_art)
    elapsed_ms = (perf_counter() - started) * 1000
    return Response(
        content=_encode_png(image),
        media_type="image/png",
        headers={
            "X-Generation-Ms": str(round(elapsed_ms, 1)),
            "X-Generation-Seed": str(seed),
            "X-Generation-Cache": "hit" if cache_hit else "miss",
        },
    )


@app.post("/paint-wall")
async def paint_wall_endpoint(
    request: Request,
    image: Annotated[UploadFile, File(...)],
    style: Annotated[str, Form(...)],
    subject: Annotated[str | None, Form(max_length=160)] = None,
    seed: Annotated[int | None, Form(ge=0, le=2**31 - 1)] = None,
    scope: Annotated[str, Form()] = "main",
    mode: Annotated[str, Form()] = "mural",
    opacity: Annotated[float, Form(ge=0, le=1)] = 0.95,
    steps: Annotated[int, Form(ge=10, le=MAX_STEPS)] = DEFAULT_STEPS,
    manual_polygon: Annotated[str | None, Form()] = None,
):
    _validate_style(style)
    if scope not in {"main", "all"}:
        raise HTTPException(status_code=422, detail="scope must be 'main' or 'all'.")
    if mode not in {"mural", "pattern"}:
        raise HTTPException(status_code=422, detail="mode must be 'mural' or 'pattern'.")
    if image.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=400, detail="Upload a JPG, PNG, or WebP room image.")
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_UPLOAD_BYTES + 1024 * 64:
                raise HTTPException(status_code=400, detail="The upload exceeds the 10 MB limit.")
        except ValueError as error:
            raise HTTPException(status_code=400, detail="Invalid Content-Length header.") from error
    image_bytes = await image.read(MAX_UPLOAD_BYTES + 1)
    if len(image_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="The upload exceeds the 10 MB limit.")

    def process_wall():
        room = _read_room(image_bytes)
        polygon = _parse_polygon(manual_polygon, room.shape[1], room.shape[0])
        mask_started = perf_counter()
        mask, mask_cache_hit = request.app.state.wall_processor.prepare_mask(
            image_bytes,
            room,
            scope,
            polygon,
        )
        mask_ms = (perf_counter() - mask_started) * 1000
        bounds = cv2.boundingRect(mask)
        if bounds[2] == 0 or bounds[3] == 0:
            raise ValueError("No paintable wall area was found in the photo.")
        x, y, width, height = bounds
        aspect = min(max(width / height, 0.67), 2.0)
        if aspect >= 1:
            gen_width = IMAGE_SIZE
            gen_height = max(320, round((IMAGE_SIZE / aspect) / 64) * 64)
        else:
            gen_width = IMAGE_SIZE
            gen_height = IMAGE_SIZE
        art, actual_seed, art_cache_hit = request.app.state.models.generate(
            style=style,
            subject=subject,
            seed=seed,
            width=gen_width,
            height=gen_height,
            steps=steps,
            mural=True,
        )
        result = paint_wall(room, art, mask, mode=mode, opacity=opacity)
        preview = green_preview(room, mask)
        return {
            "art": _data_url(art),
            "result": _data_url(result),
            "wall_preview": _data_url(preview),
            "seed": actual_seed,
            "cache": {"wall_mask": mask_cache_hit, "art": art_cache_hit},
            "timings_ms": {
                "wall_mask": round(mask_ms, 1),
                "generation": round(request.app.state.models.last_generation_ms, 1),
            },
        }

    try:
        return await _run_in_gpu_worker(request, process_wall)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.exception_handler(RuntimeError)
async def runtime_error_handler(request: Request, error: RuntimeError):
    return JSONResponse(
        status_code=503,
        content={"detail": f"The image operation could not complete: {error}"},
    )
