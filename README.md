# Wall art visualizer

A mobile-first React app for previewing traditional Indian art styles on a wall photo.

## Run locally

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env`.
3. Install dependencies with `npm install`.
4. Start the development server with `npm run dev`.

The app is available at the local URL printed by Vite.

## Start the backend

The FastAPI backend and trained four-style LoRA are in `backend/`. Follow
[backend/README.md](./backend/README.md) to install its dependencies and run it.
The diffusion and wall-detection models download on the first generation.

## Mock and real API

Mock mode is enabled by default in `.env.example` for frontend-only testing:

```env
VITE_USE_MOCK=true
```

The mock waits about 2.5 seconds and returns the uploaded image so you can test the flow without a backend.

To use the local backend, set `VITE_USE_MOCK=false` and `VITE_API_URL=http://localhost:8000` in `.env`, then restart Vite. The frontend sends a `POST` request to `/generate` as multipart form data with `image` and `style` fields. The endpoint returns JSON in this shape:

```json
{ "imageUrl": "https://example.com/generated-image.png" }
```

Style card thumbnails are bundled from `src/public/` (`gond.jpg`, `jaipur.jpg`,
`nirmal.jpg`, and `warli.jpg`); missing images show a local neutral placeholder.
