# MahaWall AI backend

FastAPI service for generating Indian folk-art designs and compositing them onto a room photo.
The Stable Diffusion pipeline, fused four-style LoRA, and SegFormer wall model load once at
startup. The first startup downloads/caches the base model and SegFormer weights if they are
not already available.

## Windows PowerShell setup

Run these commands from the repository root:

```powershell
py -3.10 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install --upgrade pip
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt --extra-index-url https://download.pytorch.org/whl/cu117
```

The pinned PyTorch build uses CUDA 11.7. On the tested GTX 1650 with NVIDIA driver 516.40,
PyTorch CUDA is available. A 4 GB card keeps the FP16 diffusion pipeline on CUDA and uses
PyTorch SDPA and VAE slicing; cards with 3 GB or less use model CPU offload.

The LoRA must be at `backend\indian_art_lora\pytorch_lora_weights.safetensors`. It is not
included in source control.

### Optional: pre-download the base model

The default model ID is cached by Hugging Face in the current user's cache directory. To
pre-download it to a chosen folder and have the backend load from there:

```powershell
$env:MODEL_DIR = 'D:\models\stable-diffusion-v1-5'
backend\.venv\Scripts\python.exe -c "from huggingface_hub import snapshot_download; snapshot_download(repo_id='stable-diffusion-v1-5/stable-diffusion-v1-5', local_dir=r'D:\models\stable-diffusion-v1-5')"
```

If Hugging Face requires access approval for the base model, authenticate using `hf auth login`
before downloading. Never put access tokens in this repository.

### Start the backend

In a PowerShell window:

```powershell
$env:FRONTEND_ORIGIN = 'http://localhost:5173'
# Optional: point at the pre-downloaded model directory.
# $env:MODEL_DIR = 'D:\models\stable-diffusion-v1-5'
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Startup loads and warms both models. Wait for Uvicorn's “Application startup complete” message
before sending requests.

### Start the frontend

In a second PowerShell window at the repository root:

```powershell
bun install
Copy-Item .env.example .env
bun run dev
```

Open the Vite URL (normally `http://localhost:5173`). The frontend calls `/styles` for the
available styles and `/paint-wall` for the wall preview.

## API

- `GET /health` reports model readiness, GPU name/VRAM, and available style IDs.
- `GET /styles` returns style IDs, display names, regions, and LoRA trigger words.
- `POST /generate` accepts JSON `{ "style": "warli", "subject": "...", "seed": 42, "width": 512, "height": 512, "steps": 22 }` and returns a PNG. Dimensions must be multiples of 8 from 256 through 512; steps are 10–30.
- `POST /paint-wall` accepts multipart fields `image`, `style`, `subject`, `seed`, `scope` (`main`/`all`), `mode` (`mural`/`pattern`), `opacity`, `steps`, and optional `manual_polygon` (JSON array of `[x, y]` points in the uploaded image's post-downscale pixel coordinates). Its JSON response contains PNG data URLs in `art`, `result`, and `wall_preview`, plus the chosen seed, cache flags, and timings.

Uploads are limited to 10 MB and JPG, PNG, or WebP. Images wider or taller than 1536 px are
downscaled before processing. The wall model and GrabCut operate at up to 768 px on the long
side; the final composition uses the downscaled room image at up to 1536 px.

Generation uses a warmed FP16 Stable Diffusion 1.5 pipeline, a fused LoRA, PyTorch SDPA, a
DPM-Solver++ multistep scheduler, 22 steps by default, and in-memory LRU caches. Wall murals
use 64-pixel-aligned landscape canvases with a minimum 320 px side; portrait walls use a
square 512 px canvas because portrait generation produced invalid FP16 pixels on the tested
GTX 1650. The art is fitted to the detected wall during compositing. Identical generation
inputs reuse the generated art; the same room and wall options reuse the mask.
Only one GPU job runs at a time; one additional job may queue, and further requests receive
HTTP 429.

## Configuration

- `MODEL_DIR`: Hugging Face model ID (default) or local Stable Diffusion model directory.
- `LORA_PATH`: LoRA safetensors path (defaults to the final adapter under `indian_art_lora`).
- `SEGFORMER_MODEL`: wall segmentation model ID.
- `FRONTEND_ORIGIN`: comma-separated allowed frontend origins (default `http://localhost:5173`).
- `DEFAULT_STEPS`: generation steps (default `22`, maximum `30`).
