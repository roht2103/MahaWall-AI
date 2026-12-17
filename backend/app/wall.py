from collections import OrderedDict
from hashlib import sha256
from threading import RLock

import cv2
import numpy as np
import torch

from .config import CACHE_ENTRIES, SEGMENTATION_LONG_SIDE


def largest_rectangle(free):
    height, width = free.shape
    heights = [0] * width
    best = None
    best_area = 0
    for y, row in enumerate(free.tolist()):
        heights = [current + 1 if value else 0 for current, value in zip(heights, row)]
        stack = []
        for x, current in enumerate(heights + [0]):
            start = x
            while stack and stack[-1][1] >= current:
                start, stacked_height = stack.pop()
                area = stacked_height * (x - start)
                if area > best_area:
                    best_area = area
                    best = (start, y - stacked_height + 1, x - start, stacked_height)
            stack.append((start, current))
    return best


def find_empty_wall(room, wall_mask, canny=(20, 60), margin=0.015):
    gray = cv2.GaussianBlur(cv2.cvtColor(room, cv2.COLOR_RGB2GRAY), (3, 3), 0)
    edges = cv2.dilate(cv2.Canny(gray, *canny), np.ones((5, 5), np.uint8))
    free = ((wall_mask > 0) & (edges == 0)).astype(np.uint8)
    kernel_size = max(3, int(min(room.shape[:2]) * margin)) | 1
    free = cv2.erode(free, np.ones((kernel_size, kernel_size), np.uint8))
    rect = largest_rectangle(free > 0)
    if rect is None or rect[2] < 0.12 * room.shape[1] or rect[3] < 0.15 * room.shape[0]:
        raise ValueError("No large empty wall area found; use a manual polygon or another photo.")

    return rect, free * 255


def wall_region(room, wall_mask, scope="main"):
    mask = (wall_mask > 0).astype(np.uint8)
    box = None
    if scope == "main":
        rect, free = find_empty_wall(room, wall_mask)
        x, y, width, height = rect
        _, labels = cv2.connectedComponents((free > 0).astype(np.uint8))
        ids = np.unique(labels[y : y + height, x : x + width])
        selected = np.isin(labels, ids[ids > 0]).astype(np.uint8)
        bx, by, bw, bh = cv2.boundingRect(selected)
        pad = max(3, int(min(room.shape[:2]) * 0.015))
        box = np.zeros_like(mask)
        box[max(0, by - pad) : by + bh + pad, max(0, bx - pad) : bx + bw + pad] = 1
        mask &= box

    if not np.any(mask):
        raise ValueError("No wall pixels were detected; use a manual polygon or another photo.")

    kernel = np.ones((7, 7), np.uint8)
    grabcut_mask = np.full(mask.shape, cv2.GC_BGD, np.uint8)
    grabcut_mask[cv2.dilate(mask, kernel) > 0] = cv2.GC_PR_BGD
    grabcut_mask[mask > 0] = cv2.GC_PR_FGD
    grabcut_mask[cv2.erode(mask, kernel) > 0] = cv2.GC_FGD
    cv2.setRNGSeed(0)
    cv2.grabCut(
        cv2.cvtColor(room, cv2.COLOR_RGB2BGR),
        grabcut_mask,
        None,
        np.zeros((1, 65), np.float64),
        np.zeros((1, 65), np.float64),
        3,
        cv2.GC_INIT_WITH_MASK,
    )
    refined = np.isin(grabcut_mask, [cv2.GC_FGD, cv2.GC_PR_FGD]).astype(np.uint8)
    if box is not None:
        refined &= box
    return refined * 255


def _fit_art(art, width, height, mode):
    if mode == "pattern":
        tile_height = max(16, height // 2)
        tile_width = max(16, round(tile_height * art.shape[1] / art.shape[0]))
        tile = cv2.resize(art, (tile_width, tile_height), interpolation=cv2.INTER_AREA)
        block = np.vstack(
            [
                np.hstack([tile, tile[:, ::-1]]),
                np.hstack([tile[::-1], tile[::-1, ::-1]]),
            ]
        )
        repeats_y = height // block.shape[0] + 1
        repeats_x = width // block.shape[1] + 1
        return np.tile(block, (repeats_y, repeats_x, 1))[:height, :width]

    scale = max(width / art.shape[1], height / art.shape[0])
    resized = cv2.resize(
        art,
        (int(np.ceil(art.shape[1] * scale)), int(np.ceil(art.shape[0] * scale))),
        interpolation=cv2.INTER_LANCZOS4,
    )
    y = (resized.shape[0] - height) // 2
    x = (resized.shape[1] - width) // 2
    return resized[y : y + height, x : x + width]


def paint_wall(room, art, mask, mode="mural", opacity=0.95):
    y, x = np.where(mask > 0)
    if not len(x):
        raise ValueError("The paintable wall mask is empty.")
    x0, x1 = int(x.min()), int(x.max()) + 1
    y0, y1 = int(y.min()), int(y.max()) + 1
    layer = room.astype(np.float32).copy()
    layer[y0:y1, x0:x1] = _fit_art(art, x1 - x0, y1 - y0, mode)
    luminance = cv2.cvtColor(room, cv2.COLOR_RGB2GRAY).astype(np.float32)
    median = float(np.median(luminance[mask > 0]))
    shade = np.clip(luminance / max(median, 1.0), 0.55, 1.12)[..., None]
    alpha = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 0.8)
    alpha = (alpha * (mask > 0) * opacity)[..., None]
    return (room * (1 - alpha) + np.clip(layer * shade, 0, 255) * alpha).astype(np.uint8)


def green_preview(room, mask):
    overlay = room.astype(np.float32).copy()
    green = np.zeros_like(overlay)
    green[..., 1] = 255
    alpha = (mask > 0)[..., None] * 0.42
    return (overlay * (1 - alpha) + green * alpha).astype(np.uint8)


def manual_polygon_mask(shape, polygon):
    mask = np.zeros(shape[:2], dtype=np.uint8)
    points = np.asarray(polygon, dtype=np.int32)
    cv2.fillPoly(mask, [points], 255)
    return mask


class WallProcessor:
    def __init__(self, model_manager):
        self.model_manager = model_manager
        self._mask_cache = OrderedDict()
        self._cache_lock = RLock()

    def prepare_mask(self, image_bytes, room, scope, polygon=None):
        polygon_key = tuple(tuple(point) for point in polygon) if polygon else None
        key = (sha256(image_bytes).digest(), scope, polygon_key)
        with self._cache_lock:
            cached = self._mask_cache.get(key)
            if cached is not None:
                self._mask_cache.move_to_end(key)
                return cached.copy(), True

        height, width = room.shape[:2]
        scale = min(1.0, SEGMENTATION_LONG_SIDE / max(height, width))
        if scale < 1:
            small_width = max(1, round(width * scale))
            small_height = max(1, round(height * scale))
            small_room = cv2.resize(room, (small_width, small_height), interpolation=cv2.INTER_AREA)
        else:
            small_room = room
        small_height, small_width = small_room.shape[:2]

        if polygon:
            scaled_polygon = [
                (round(x * small_width / width), round(y * small_height / height))
                for x, y in polygon
            ]
            initial_mask = manual_polygon_mask(small_room.shape, scaled_polygon)
        else:
            processor = self.model_manager.segformer_processor
            segformer = self.model_manager.segformer
            inputs = processor(images=small_room, do_resize=False, return_tensors="pt")
            with torch.inference_mode():
                outputs = segformer(**inputs)
            labels = segformer.config.id2label
            wall_ids = [
                int(label_id)
                for label_id, label_name in labels.items()
                if str(label_name).strip().lower() == "wall"
            ]
            if not wall_ids:
                raise RuntimeError("The SegFormer model does not expose an ADE20K wall label.")
            semantic = processor.post_process_semantic_segmentation(
                outputs,
                target_sizes=[(small_height, small_width)],
            )[0].cpu().numpy()
            initial_mask = np.isin(semantic, wall_ids).astype(np.uint8) * 255

        mask = wall_region(small_room, initial_mask, "all" if polygon else scope)
        if mask.shape != (height, width):
            mask = cv2.resize(mask, (width, height), interpolation=cv2.INTER_NEAREST)
        with self._cache_lock:
            self._mask_cache[key] = mask
            self._mask_cache.move_to_end(key)
            while len(self._mask_cache) > CACHE_ENTRIES:
                self._mask_cache.popitem(last=False)
        return mask.copy(), False
