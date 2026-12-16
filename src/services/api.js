const API_PATH = "/generate";
const IMAGE_FIELD = "image";
const STYLE_FIELD = "style";

function isMockMode() {
  return import.meta.env.VITE_USE_MOCK === "true";
}

function waitForMock(signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      window.clearTimeout(timeout);
      reject(new DOMException("Generation cancelled.", "AbortError"));
    };
    const timeout = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, 2500);

    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) {
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("Generation cancelled.", "AbortError"));
    }
  });
}

export async function generateWallArt({ imageFile, styleId, signal }) {
  if (isMockMode()) {
    await waitForMock(signal);
    return { imageUrl: URL.createObjectURL(imageFile) };
  }

  const apiUrl = import.meta.env.VITE_API_URL;
  if (!apiUrl) throw new Error("Set VITE_API_URL to connect to the image service.");

  const formData = new FormData();
  formData.append(IMAGE_FIELD, imageFile);
  formData.append(STYLE_FIELD, styleId);

  const response = await fetch(`${apiUrl.replace(/\/$/, "")}${API_PATH}`, {
    method: "POST",
    body: formData,
    signal,
  });
  if (!response.ok) {
    throw new Error(`The image service returned an error (${response.status}).`);
  }

  const result = await response.json();
  if (typeof result.imageUrl !== "string" || !result.imageUrl) {
    throw new Error("The image service returned an unexpected response.");
  }
  return { imageUrl: result.imageUrl };
}
