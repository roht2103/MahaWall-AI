import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import Header from "./components/Header.jsx";
import PhotoPicker from "./components/PhotoPicker.jsx";
import StyleGrid from "./components/StyleGrid.jsx";
import GenerateBar from "./components/GenerateBar.jsx";
import BeforeAfterSlider from "./components/BeforeAfterSlider.jsx";
import ResultActions from "./components/ResultActions.jsx";
import ErrorNotice from "./components/ErrorNotice.jsx";
import localStyles from "./data/styles.js";
import useObjectUrl from "./hooks/useObjectUrl.js";
import { generateWallArt, getStyles } from "./services/api.js";
import resizeImage from "./utils/resizeImage.js";

function getStyleName(styleId, styles) {
  return styles.find((style) => style.id === styleId)?.name ?? "your chosen style";
}

function revokeBlobUrls(urls) {
  for (const url of new Set(urls)) {
    if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
  }
}

async function createPngDownload(imageUrl) {
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error("The image could not be downloaded.");

  const sourceBlob = await response.blob();
  const sourceUrl = URL.createObjectURL(sourceBlob);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The image could not be prepared for download."));
      image.src = sourceUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare the download.");
    context.drawImage(image, 0, 0);

    const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("Your browser could not prepare the download.");
    return png;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export default function App() {
  const [step, setStep] = useState(1);
  const [photoFile, setPhotoFile] = useState(null);
  const [uploadFile, setUploadFile] = useState(null);
  const [photoError, setPhotoError] = useState("");
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState("");
  const [styleOptions, setStyleOptions] = useState([]);
  const [stylesLoading, setStylesLoading] = useState(true);
  const [stylesError, setStylesError] = useState("");
  const [subject, setSubject] = useState("");
  const [seed, setSeed] = useState("");
  const [scope, setScope] = useState("main");
  const [mode, setMode] = useState("mural");
  const [opacity, setOpacity] = useState(0.95);
  const [generationStatus, setGenerationStatus] = useState("idle");
  const [generationError, setGenerationError] = useState("");
  const [artUrl, setArtUrl] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [wallPreviewUrl, setWallPreviewUrl] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [downloadError, setDownloadError] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
  const generationController = useRef(null);
  const photoPreparationId = useRef(0);
  const generationStartedAt = useRef(0);
  const photoUrl = useObjectUrl(photoFile);

  async function loadStyles(signal) {
    setStylesLoading(true);
    setStylesError("");
    try {
      const availableStyles = await getStyles({ signal });
      const localStylesById = new Map(localStyles.map((style) => [style.id, style]));
      setStyleOptions(
        availableStyles.map((style) => ({
          ...localStylesById.get(style.id),
          ...style,
          thumbnail: localStylesById.get(style.id)?.thumbnail,
        })),
      );
    } catch (error) {
      if (error.name !== "AbortError") {
        setStylesError(error.message || "The available art styles could not be loaded.");
      }
    } finally {
      if (!signal?.aborted) setStylesLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    loadStyles(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => () => revokeBlobUrls([artUrl, resultUrl, wallPreviewUrl]), [
    artUrl,
    resultUrl,
    wallPreviewUrl,
  ]);

  useEffect(
    () => () => generationController.current?.abort(),
    [],
  );

  useEffect(() => {
    if (generationStatus !== "loading") return undefined;
    const timer = window.setInterval(() => {
      setElapsedSeconds((Date.now() - generationStartedAt.current) / 1000);
    }, 250);
    return () => window.clearInterval(timer);
  }, [generationStatus]);

  async function handlePhotoSelected(file, error) {
    setPhotoError(error);
    if (!file) return;

    const preparationId = ++photoPreparationId.current;
    setPhotoFile(file);
    setUploadFile(null);
    setIsPreparingPhoto(true);
    try {
      const resizedFile = await resizeImage(file);
      if (preparationId === photoPreparationId.current) setUploadFile(resizedFile);
    } catch (resizeError) {
      if (preparationId === photoPreparationId.current) {
        setPhotoError(resizeError.message || "This image could not be prepared.");
      }
    } finally {
      if (preparationId === photoPreparationId.current) setIsPreparingPhoto(false);
    }
  }

  function removePhoto() {
    photoPreparationId.current += 1;
    setPhotoFile(null);
    setUploadFile(null);
    setPhotoError("");
    setIsPreparingPhoto(false);
  }

  async function handleGenerate(seedOverride) {
    if (!uploadFile || !selectedStyle || isPreparingPhoto || stylesLoading) return;
    const requestedSeed =
      typeof seedOverride === "number" ? seedOverride : seed.trim() ? Number(seed) : undefined;
    if (
      requestedSeed !== undefined &&
      (!Number.isInteger(requestedSeed) || requestedSeed < 0 || requestedSeed > 2147483647)
    ) {
      setGenerationError("Seed must be a whole number between 0 and 2147483647.");
      setGenerationStatus("error");
      setStep(3);
      return;
    }

    generationController.current?.abort();
    const controller = new AbortController();
    generationController.current = controller;
    setStep(3);
    setGenerationStatus("loading");
    setGenerationError("");
    setArtUrl("");
    setResultUrl("");
    setWallPreviewUrl("");
    setDownloadError("");
    setElapsedSeconds(0);
    generationStartedAt.current = Date.now();

    try {
      const result = await generateWallArt({
        imageFile: uploadFile,
        styleId: selectedStyle,
        subject,
        seed: requestedSeed,
        scope,
        mode,
        opacity,
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        revokeBlobUrls([result.artUrl, result.resultUrl, result.wallPreviewUrl]);
        return;
      }
      setArtUrl(result.artUrl);
      setResultUrl(result.resultUrl);
      setWallPreviewUrl(result.wallPreviewUrl);
      if (result.seed !== undefined) setSeed(String(result.seed));
      setGenerationStatus("success");
    } catch (error) {
      if (error.name === "AbortError") return;
      setGenerationError(error.message || "We couldn't create your preview. Please try again.");
      setGenerationStatus("error");
    } finally {
      if (generationController.current === controller) generationController.current = null;
    }
  }

  function cancelGeneration() {
    generationController.current?.abort();
    generationController.current = null;
    setGenerationStatus("idle");
    setStep(2);
  }

  function tryAnotherStyle() {
    setArtUrl("");
    setResultUrl("");
    setWallPreviewUrl("");
    setGenerationStatus("idle");
    setGenerationError("");
    setStep(2);
  }

  function startOver() {
    generationController.current?.abort();
    generationController.current = null;
    photoPreparationId.current += 1;
    setPhotoFile(null);
    setUploadFile(null);
    setPhotoError("");
    setIsPreparingPhoto(false);
    setSelectedStyle("");
    setSubject("");
    setSeed("");
    setScope("main");
    setMode("mural");
    setOpacity(0.95);
    setArtUrl("");
    setResultUrl("");
    setWallPreviewUrl("");
    setGenerationError("");
    setGenerationStatus("idle");
    setDownloadError("");
    setStep(1);
  }

  async function handleDownload() {
    if (!resultUrl || isDownloading) return;
    setIsDownloading(true);
    setDownloadError("");
    try {
      const png = await createPngDownload(resultUrl);
      const downloadUrl = URL.createObjectURL(png);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = `wall-art-${selectedStyle}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (error) {
      setDownloadError(error.message || "The image could not be downloaded. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  }

  function handleRegenerate() {
    const nextSeed = seed.trim()
      ? (Number(seed) + 1) % 2147483648
      : Math.floor(Math.random() * 2147483648);
    setSeed(String(nextSeed));
    handleGenerate(nextSeed);
  }

  const selectedStyleName = getStyleName(selectedStyle, styleOptions);

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <Header step={step} />
      <main
        className={`mx-auto max-w-[1100px] px-5 pb-10 pt-8 sm:px-8 sm:pt-12 ${
          step === 2 ? "pb-28" : ""
        }`}
      >
        {step === 1 && (
          <div className="max-w-3xl">
            <PhotoPicker
              photoUrl={photoUrl}
              onPhotoSelected={handlePhotoSelected}
              onPhotoRemoved={removePhoto}
              error={photoError}
              isPreparingPhoto={isPreparingPhoto}
            />
            {photoFile && (
              <button
                type="button"
                disabled={!uploadFile || isPreparingPhoto}
                onClick={() => setStep(2)}
                className="mt-6 min-h-11 bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-stone-700 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-700"
              >
                Choose an art style
              </button>
            )}
          </div>
        )}

        {step === 2 && (
          <>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="mb-6 inline-flex min-h-10 items-center gap-2 text-sm text-stone-700 hover:text-ink"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Change photo
            </button>
            <StyleGrid
              styles={styleOptions}
              selectedStyle={selectedStyle}
              onSelect={setSelectedStyle}
            />
            {stylesLoading && (
              <p className="mt-4 text-sm text-stone-600" role="status">
                Loading styles…
              </p>
            )}
            {stylesError && (
              <div className="mt-4 max-w-md">
                <ErrorNotice>{stylesError}</ErrorNotice>
                <button
                  type="button"
                  onClick={() => loadStyles()}
                  className="mt-2 min-h-10 border border-stone-300 px-4 text-sm hover:border-ink"
                >
                  Retry loading styles
                </button>
              </div>
            )}
            <div className="mt-7 grid max-w-3xl gap-4 border border-stone-200 p-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium uppercase tracking-[0.1em] text-stone-500">
                  Subject (optional)
                </span>
                <input
                  type="text"
                  maxLength={160}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="e.g. peacocks and flowering trees"
                  className="min-h-11 w-full border border-stone-300 bg-paper px-3 text-sm"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium uppercase tracking-[0.1em] text-stone-500">
                  Seed (optional)
                </span>
                <input
                  type="number"
                  min="0"
                  max="2147483647"
                  step="1"
                  value={seed}
                  onChange={(event) => setSeed(event.target.value)}
                  placeholder="Random"
                  className="min-h-11 w-full border border-stone-300 bg-paper px-3 text-sm"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium uppercase tracking-[0.1em] text-stone-500">
                  Wall scope
                </span>
                <select
                  value={scope}
                  onChange={(event) => setScope(event.target.value)}
                  className="min-h-11 w-full border border-stone-300 bg-paper px-3 text-sm"
                >
                  <option value="main">Main wall</option>
                  <option value="all">All visible walls</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium uppercase tracking-[0.1em] text-stone-500">
                  Application mode
                </span>
                <select
                  value={mode}
                  onChange={(event) => setMode(event.target.value)}
                  className="min-h-11 w-full border border-stone-300 bg-paper px-3 text-sm"
                >
                  <option value="mural">Mural</option>
                  <option value="pattern">Repeating pattern</option>
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 flex justify-between text-xs font-medium uppercase tracking-[0.1em] text-stone-500">
                  <span>Opacity</span>
                  <span>{Math.round(opacity * 100)}%</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={opacity}
                  onChange={(event) => setOpacity(Number(event.target.value))}
                  className="w-full accent-terracotta"
                />
              </label>
            </div>
            <GenerateBar
              styleName={selectedStyle ? selectedStyleName : ""}
              disabled={
                !uploadFile ||
                !selectedStyle ||
                isPreparingPhoto ||
                stylesLoading ||
                Boolean(stylesError)
              }
              onGenerate={handleGenerate}
            />
          </>
        )}

        {step === 3 && (
          <section aria-labelledby="result-heading" className="max-w-4xl">
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
              Step 3
            </p>
            <h1 id="result-heading" className="font-serif text-3xl leading-tight sm:text-4xl">
              Your wall, reimagined
            </h1>
            <p className="mt-3 text-sm text-stone-700">
              {selectedStyleName} · Move the handle to compare.
            </p>

            {generationStatus === "loading" && (
              <div className="mt-7" aria-live="polite">
                <div className="relative aspect-[4/3] w-full overflow-hidden border border-stone-200 bg-stone-200">
                  <img
                    src={photoUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover opacity-30"
                  />
                  <div className="soft-pulse absolute inset-0 bg-stone-200/70" />
                </div>
                <p className="mt-4 text-sm text-stone-700">
                  Applying {selectedStyleName} art to your wall… {elapsedSeconds.toFixed(1)}s
                </p>
                <button
                  type="button"
                  onClick={cancelGeneration}
                  className="mt-3 min-h-11 border border-stone-300 px-4 text-sm font-medium hover:border-ink"
                >
                  Cancel
                </button>
              </div>
            )}

            {generationStatus === "error" && (
              <div className="mt-7 border border-stone-200 px-5 py-5">
                <p className="font-serif text-xl">We couldn’t make that preview</p>
                <ErrorNotice>{generationError}</ErrorNotice>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="mt-5 min-h-11 bg-ink px-5 text-sm font-medium text-white hover:bg-stone-700"
                >
                  <RotateCcw size={15} className="mr-2 inline" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            {generationStatus === "success" && resultUrl && artUrl && wallPreviewUrl && (
              <>
                <div className="mt-7">
                  <BeforeAfterSlider
                    beforeUrl={photoUrl}
                    afterUrl={resultUrl}
                    styleName={selectedStyleName}
                  />
                </div>
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  {[
                    { label: "Original", url: photoUrl, alt: "Original room photo" },
                    { label: "Generated art", url: artUrl, alt: `${selectedStyleName} generated art` },
                    { label: "Painted wall", url: resultUrl, alt: "Art applied to the room wall" },
                  ].map((item) => (
                    <figure key={item.label}>
                      <img
                        src={item.url}
                        alt={item.alt}
                        className="aspect-[4/3] w-full border border-stone-200 bg-stone-100 object-contain"
                      />
                      <figcaption className="mt-2 text-sm font-medium">{item.label}</figcaption>
                    </figure>
                  ))}
                </div>
                <figure className="mt-6 max-w-2xl">
                  <img
                    src={wallPreviewUrl}
                    alt="Green overlay shows the wall area selected for painting"
                    className="w-full border border-stone-200"
                  />
                  <figcaption className="mt-2 text-sm text-stone-600">
                    Green overlay: the detected wall area that will be painted.
                  </figcaption>
                </figure>
                <ResultActions
                  onDownload={handleDownload}
                  onRegenerate={handleRegenerate}
                  onTryAnotherStyle={tryAnotherStyle}
                  onStartOver={startOver}
                  downloadError={downloadError}
                  downloading={isDownloading}
                />
              </>
            )}
          </section>
        )}
      </main>
      <footer className="mx-auto max-w-[1100px] px-5 pb-6 pt-2 text-xs text-stone-500 sm:px-8">
        A small study in art and place.
      </footer>
    </div>
  );
}
