import { useRef, useState } from "react";
import { Camera, ImagePlus } from "lucide-react";
import ErrorNotice from "./ErrorNotice.jsx";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function PhotoPicker({
  photoUrl,
  onPhotoSelected,
  onPhotoRemoved,
  error,
  isPreparingPhoto,
}) {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  function selectFile(file) {
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      onPhotoSelected(null, "Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      onPhotoSelected(null, "Choose an image smaller than 10 MB.");
      return;
    }
    onPhotoSelected(file, "");
  }

  function handleInputChange(event) {
    selectFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files?.[0]);
  }

  return (
    <section aria-labelledby="photo-heading">
      <div className="mb-7">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
          Step 1
        </p>
        <h1 id="photo-heading" className="font-serif text-3xl leading-tight sm:text-4xl">
          Add a photo of your wall
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-stone-700">
          A clear, straight-on photo helps you picture each art style in your space.
        </p>
      </div>

      <input
        ref={cameraInputRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInputChange}
        aria-label="Take a photo of your wall"
      />
      <input
        ref={galleryInputRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleInputChange}
        aria-label="Choose a photo from your gallery"
      />

      {photoUrl ? (
        <div className="max-w-3xl">
          <div className="overflow-hidden border border-stone-200 bg-stone-100">
            <img
              src={photoUrl}
              alt="Your selected wall"
              className="max-h-[55dvh] w-full object-contain"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-11 border border-stone-300 px-4 text-sm font-medium transition-colors hover:border-ink"
            >
              Change photo
            </button>
            <button
              type="button"
              onClick={onPhotoRemoved}
              className="min-h-11 px-2 text-sm text-stone-700 underline decoration-stone-300 underline-offset-4 hover:text-ink"
            >
              Remove photo
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`max-w-3xl border border-dashed px-5 py-10 text-center transition-colors sm:px-10 sm:py-14 ${
            isDragging ? "border-terracotta bg-stone-100" : "border-stone-300"
          }`}
        >
          <p className="font-serif text-xl">Choose a photo to begin</p>
          <p className="mt-2 text-sm text-stone-500">JPG, PNG or WebP · up to 10 MB</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-11 items-center justify-center gap-2 bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-stone-700"
            >
              <Camera size={17} strokeWidth={1.7} aria-hidden="true" />
              Take photo
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex min-h-11 items-center justify-center gap-2 border border-stone-300 px-5 text-sm font-medium transition-colors hover:border-ink"
            >
              <ImagePlus size={17} strokeWidth={1.7} aria-hidden="true" />
              Upload from gallery
            </button>
          </div>
          <p className="mt-5 hidden text-xs text-stone-500 md:block">
            Or drag and drop an image here
          </p>
          <ErrorNotice>{error}</ErrorNotice>
        </div>
      )}
      {photoUrl && isPreparingPhoto && (
        <p role="status" aria-live="polite" className="mt-3 text-sm text-stone-700">
          Preparing your photo…
        </p>
      )}
      {photoUrl && <ErrorNotice>{error}</ErrorNotice>}
    </section>
  );
}
