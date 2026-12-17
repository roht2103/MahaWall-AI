import gc
from collections import OrderedDict
from threading import RLock
from time import perf_counter

import numpy as np
import torch
from diffusers import DPMSolverMultistepScheduler, StableDiffusionPipeline
from diffusers.models.attention_processor import AttnProcessor2_0
from transformers import AutoImageProcessor, SegformerForSemanticSegmentation

from .config import (
    CACHE_ENTRIES,
    DEFAULT_STEPS,
    IMAGE_SIZE,
    LORA_PATH,
    MODEL_DIR,
    NEGATIVE_PROMPT,
    SEGFORMER_MODEL,
    STYLES,
)


class ModelManager:
    def __init__(self):
        self.pipe = None
        self.segformer_processor = None
        self.segformer = None
        self.device = torch.device("cuda")
        self.dtype = torch.float16
        self._art_cache = OrderedDict()
        self._cache_lock = RLock()
        self.last_generation_ms = 0.0
        self.peak_vram_mb = 0.0

    @property
    def loaded(self):
        return self.pipe is not None and self.segformer is not None

    def load(self):
        if not torch.cuda.is_available():
            raise RuntimeError(
                "CUDA is not available in this Python environment. Install a CUDA-enabled "
                "PyTorch build before starting MahaWall AI."
            )
        if not LORA_PATH.is_file():
            raise FileNotFoundError(f"LoRA weights not found: {LORA_PATH}")

        torch.backends.cuda.matmul.allow_tf32 = True
        torch.set_num_threads(min(4, torch.get_num_threads()))

        pipe = StableDiffusionPipeline.from_pretrained(
            MODEL_DIR,
            torch_dtype=self.dtype,
            use_safetensors=True,
            safety_checker=None,
            requires_safety_checker=False,
        )
        pipe.scheduler = DPMSolverMultistepScheduler.from_config(
            pipe.scheduler.config,
            algorithm_type="dpmsolver++",
            solver_order=2,
        )
        pipe.load_lora_weights(
            str(LORA_PATH.parent),
            weight_name=LORA_PATH.name,
            adapter_name="folk_art",
        )
        pipe.fuse_lora(adapter_names=["folk_art"], lora_scale=1.0)
        pipe.unload_lora_weights()
        pipe.unet.set_attn_processor(AttnProcessor2_0())
        pipe.unet.to(memory_format=torch.channels_last)
        pipe.enable_vae_slicing()

        total_vram = torch.cuda.get_device_properties(0).total_memory
        if total_vram <= 3 * 1024**3:
            pipe.enable_model_cpu_offload(gpu_id=0)
        else:
            pipe.to(self.device)

        processor = AutoImageProcessor.from_pretrained(SEGFORMER_MODEL)
        segformer = SegformerForSemanticSegmentation.from_pretrained(SEGFORMER_MODEL)
        segformer.eval()

        self.pipe = pipe
        self.segformer_processor = processor
        self.segformer = segformer
        self.warmup()

    def warmup(self):
        generator = torch.Generator(device="cuda").manual_seed(0)
        torch.cuda.reset_peak_memory_stats()
        with torch.inference_mode():
            self.pipe(
                prompt=STYLES["warli"]["sample_prompt"],
                negative_prompt=NEGATIVE_PROMPT,
                width=IMAGE_SIZE,
                height=IMAGE_SIZE,
                num_inference_steps=3,
                guidance_scale=7.0,
                generator=generator,
            )
        torch.cuda.synchronize()
        self.peak_vram_mb = torch.cuda.max_memory_reserved() / 1024**2
        gc.collect()
        torch.cuda.empty_cache()

    def generate(
        self,
        style,
        subject=None,
        seed=None,
        width=IMAGE_SIZE,
        height=IMAGE_SIZE,
        steps=DEFAULT_STEPS,
        mural=False,
    ):
        seed = int(seed if seed is not None else torch.randint(0, 2**31 - 1, ()).item())
        subject = (subject or "").strip()
        key = (style, subject, seed, width, height, steps, mural)
        with self._cache_lock:
            cached = self._art_cache.get(key)
            if cached is not None:
                self._art_cache.move_to_end(key)
                self.last_generation_ms = 0.0
                return cached.copy(), seed, True

        if mural:
            prompt = (
                f'{STYLES[style]["mural_prompt"]}, wide wall mural, '
                "flat artwork filling the whole image, edge to edge"
            )
        else:
            prompt = STYLES[style]["sample_prompt"]
        if subject:
            prompt = f"{prompt}, featuring {subject}"

        generator = torch.Generator(device="cuda").manual_seed(seed)
        torch.cuda.reset_peak_memory_stats()
        started = perf_counter()
        with torch.inference_mode():
            image = self.pipe(
                prompt=prompt,
                negative_prompt=NEGATIVE_PROMPT,
                width=width,
                height=height,
                num_inference_steps=steps,
                guidance_scale=7.0,
                generator=generator,
            ).images[0]
        torch.cuda.synchronize()
        self.last_generation_ms = (perf_counter() - started) * 1000
        self.peak_vram_mb = max(
            self.peak_vram_mb,
            torch.cuda.max_memory_reserved() / 1024**2,
        )
        array = np.asarray(image.convert("RGB"), dtype=np.uint8)
        if array.std() < 1.0:
            raise RuntimeError(
                "The diffusion pipeline produced an empty image. Try another seed or step count."
            )
        with self._cache_lock:
            self._art_cache[key] = array
            self._art_cache.move_to_end(key)
            while len(self._art_cache) > CACHE_ENTRIES:
                self._art_cache.popitem(last=False)
        return array.copy(), seed, False

    def gpu_info(self):
        if not torch.cuda.is_available():
            return {"name": None, "vram_mb": None, "peak_vram_mb": self.peak_vram_mb}
        props = torch.cuda.get_device_properties(0)
        return {
            "name": props.name,
            "vram_mb": round(props.total_memory / 1024**2),
            "allocated_vram_mb": round(torch.cuda.memory_allocated() / 1024**2, 1),
            "reserved_vram_mb": round(torch.cuda.memory_reserved() / 1024**2, 1),
            "peak_vram_mb": round(self.peak_vram_mb, 1),
        }
