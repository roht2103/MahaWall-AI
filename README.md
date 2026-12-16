# Wall art visualizer

A mobile-first React app for previewing traditional Indian art styles on a wall photo.

## Run locally

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env`.
3. Install dependencies with `npm install`.
4. Start the development server with `npm run dev`.

The app is available at the local URL printed by Vite.

## Mock and real API

Mock mode is enabled by default in `.env.example`:

```env
VITE_USE_MOCK=true
```

The mock waits about 2.5 seconds and returns the uploaded image so you can test the flow without a backend.

To use a backend, set `VITE_USE_MOCK=false` and point `VITE_API_URL` at its base URL. The frontend sends a `POST` request to `/generate` as multipart form data with `image` and `style` fields. The endpoint should return JSON in this shape:

```json
{ "imageUrl": "https://example.com/generated-image.png" }
```

Style thumbnails are read from `public/styles/<style-id>.jpg`. Missing thumbnails use a local neutral placeholder.
