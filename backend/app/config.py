import os
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[1]
MODEL_DIR = os.getenv(
    "MODEL_DIR",
    "stable-diffusion-v1-5/stable-diffusion-v1-5",
)
LORA_PATH = Path(
    os.getenv(
        "LORA_PATH",
        str(BACKEND_DIR / "indian_art_lora" / "pytorch_lora_weights.safetensors"),
    )
)
SEGFORMER_MODEL = os.getenv(
    "SEGFORMER_MODEL",
    "nvidia/segformer-b5-finetuned-ade-640-640",
)
FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").split(",")
    if origin.strip()
]

DEFAULT_STEPS = int(os.getenv("DEFAULT_STEPS", "22"))
MAX_STEPS = 30
IMAGE_SIZE = 512
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_DIMENSION = 1536
SEGMENTATION_LONG_SIDE = 768
GPU_QUEUE_CAPACITY = 2
CACHE_ENTRIES = 8

STYLES = {
    "nirmal": {
        "name": "Nirmal",
        "region": "Telangana",
        "trigger": "nirmalstyle",
        "sample_prompt": (
            "nirmalstyle, a beautiful traditional Nirmal painting from Telangana, Indian folk art, "
            "intricate floral and decorative motifs, rich warm colors, fine hand-painted details, "
            "high quality artwork"
        ),
        "mural_prompt": (
            "nirmalstyle, traditional Nirmal painting from Telangana, peacocks and flowering trees, "
            "gold and rich natural colours"
        ),
    },
    "warli": {
        "name": "Warli",
        "region": "Maharashtra",
        "trigger": "warlistyle",
        "sample_prompt": (
            "warlistyle, a traditional Warli painting from Maharashtra, white stick figures dancing "
            "in a circle, geometric patterns, village life, terracotta background, high quality artwork"
        ),
        "mural_prompt": (
            "warlistyle, Warli tribal art from Maharashtra, white stick figures dancing, village life, "
            "on a terracotta background"
        ),
    },
    "gond": {
        "name": "Gond",
        "region": "Madhya Pradesh",
        "trigger": "gondstyle",
        "sample_prompt": (
            "gondstyle, a traditional Gond painting from Madhya Pradesh, stylized tree and birds, "
            "dotted and dashed line patterns, vibrant colors, high quality artwork"
        ),
        "mural_prompt": (
            "gondstyle, Gond tribal painting from Madhya Pradesh, stylized tree of life with birds and "
            "animals, dotted line patterns, vibrant colours"
        ),
    },
    "jaipur": {
        "name": "Jaipur",
        "region": "Rajasthan",
        "trigger": "jaipurstyle",
        "sample_prompt": (
            "jaipurstyle, a traditional Jaipur painting from Rajasthan, ornate floral border, fine "
            "miniature details, rich jewel colors and gold, high quality artwork"
        ),
        "mural_prompt": (
            "jaipurstyle, Jaipur Rajasthani painting, ornate floral motifs, fine miniature details, "
            "rich jewel colours and gold"
        ),
    },
}

NEGATIVE_PROMPT = (
    "room, photograph, picture frame, canvas edge, border margin, text, watermark, "
    "blurry, low quality"
)
