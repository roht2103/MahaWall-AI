import localStyles from "../data/styles.js";

const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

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

async function errorMessage(response) {
  const body = await response.json().catch(() => null);
  return body?.detail || `The image service returned an error (${response.status}).`;
}

export async function getStyles({ signal } = {}) {
  if (isMockMode()) {
    return localStyles.map(({ id, name, region }) => ({ id, name, region }));
  }

  let response;
  try {
    response = await fetch(`${API_URL}/styles`, { signal });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(`Could not reach the image service at ${API_URL}. Check that the backend is running.`);
  }
  if (!response.ok) throw new Error(await errorMessage(response));

  const styles = await response.json();
  if (!Array.isArray(styles) || styles.some((style) => !style.id || !style.name)) {
    throw new Error("The image service returned an unexpected styles list.");
  }
  return styles;
}

export async function generateWallArt({
  imageFile,
  styleId,
  subject,
  seed,
  scope,
  mode,
  opacity,
  signal,
}) {
  if (isMockMode()) {
    await waitForMock(signal);
    const imageUrl = URL.createObjectURL(imageFile);
    return { artUrl: imageUrl, resultUrl: imageUrl, wallPreviewUrl: imageUrl, seed: seed ?? 0 };
  }

  const formData = new FormData();
  formData.append("image", imageFile);
  formData.append("style", styleId);
  if (subject?.trim()) formData.append("subject", subject.trim());
  if (seed !== undefined) formData.append("seed", String(seed));
  formData.append("scope", scope);
  formData.append("mode", mode);
  formData.append("opacity", String(opacity));

  let response;
  try {
    response = await fetch(`${API_URL}/paint-wall`, {
      method: "POST",
      body: formData,
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      `Could not reach the image service at ${API_URL}. Check that the backend is running.`,
    );
  }
  if (!response.ok) throw new Error(await errorMessage(response));

  const result = await response.json();
  if (
    typeof result.art !== "string" ||
    typeof result.result !== "string" ||
    typeof result.wall_preview !== "string"
  ) {
    throw new Error("The image service returned an unexpected wall-painting response.");
  }
  return {
    artUrl: result.art,
    resultUrl: result.result,
    wallPreviewUrl: result.wall_preview,
    seed: result.seed,
  };
}
