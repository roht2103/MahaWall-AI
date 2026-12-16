import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import Header from "./components/Header.jsx";
import PhotoPicker from "./components/PhotoPicker.jsx";
import StyleGrid from "./components/StyleGrid.jsx";
import GenerateBar from "./components/GenerateBar.jsx";
import BeforeAfterSlider from "./components/BeforeAfterSlider.jsx";
import ResultActions from "./components/ResultActions.jsx";
import ErrorNotice from "./components/ErrorNotice.jsx";
import styles from "./data/styles.js";
import useObjectUrl from "./hooks/useObjectUrl.js";
import { generateWallArt } from "./services/api.js";
import resizeImage from "./utils/resizeImage.js";

function getStyleName(styleId) {
  return styles.find((style) => style.id === styleId)?.name ?? "your chosen style";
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
  const [generationStatus, setGenerationStatus] = useState("idle");
  const [generationError, setGenerationError] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
  const generationController = useRef(null);
  const photoPreparationId = useRef(0);
  const photoUrl = useObjectUrl(photoFile);

  useEffect(
    () => () => {
      if (resultUrl.startsWith("blob:")) URL.revokeObjectURL(resultUrl);
    },
    [resultUrl],
  );

  useEffect(
    () => () => generationController.current?.abort(),
    [],
  );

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

  async function handleGenerate() {
    if (!uploadFile || !selectedStyle || isPreparingPhoto) return;

    generationController.current?.abort();
    const controller = new AbortController();
    generationController.current = controller;
    setStep(3);
    setGenerationStatus("loading");
    setGenerationError("");
    setResultUrl("");
    setDownloadError("");

    try {
      const result = await generateWallArt({
        imageFile: uploadFile,
        styleId: selectedStyle,
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        if (result.imageUrl.startsWith("blob:")) URL.revokeObjectURL(result.imageUrl);
        return;
      }
      setResultUrl(result.imageUrl);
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
    setResultUrl("");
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
    setResultUrl("");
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

  const selectedStyleName = getStyleName(selectedStyle);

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
            <StyleGrid selectedStyle={selectedStyle} onSelect={setSelectedStyle} />
            <GenerateBar
              styleName={selectedStyle ? selectedStyleName : ""}
              disabled={!uploadFile || !selectedStyle || isPreparingPhoto}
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
                  Applying {selectedStyleName} art to your wall…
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

            {generationStatus === "success" && resultUrl && (
              <>
                <div className="mt-7">
                  <BeforeAfterSlider
                    beforeUrl={photoUrl}
                    afterUrl={resultUrl}
                    styleName={selectedStyleName}
                  />
                </div>
                <ResultActions
                  onDownload={handleDownload}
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
