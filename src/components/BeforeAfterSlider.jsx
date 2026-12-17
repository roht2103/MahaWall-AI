import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";

export default function BeforeAfterSlider({ beforeUrl, afterUrl, styleName }) {
  const [position, setPosition] = useState(50);
  const sliderRef = useRef(null);
  const activePointer = useRef(null);

  useEffect(() => {
    function handlePointerMove(event) {
      if (activePointer.current === event.pointerId) {
        updatePosition(event.clientX);
      }
    }

    function stopDragging(event) {
      if (activePointer.current === event.pointerId) {
        activePointer.current = null;
      }
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
    };
  }, []);

  function updatePosition(clientX) {
    const bounds = sliderRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const nextPosition = ((clientX - bounds.left) / bounds.width) * 100;
    setPosition(Math.min(100, Math.max(0, nextPosition)));
  }

  return (
    <div
      ref={sliderRef}
      role="slider"
      tabIndex={0}
      aria-label="Compare the original wall with the generated result"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position)}
      aria-valuetext={`${Math.round(position)} percent original`}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;

        // Prevent the image's native drag behaviour and keep receiving moves
        // even when the pointer leaves the handle or image bounds.
        event.preventDefault();
        activePointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus({ preventScroll: true });
        updatePosition(event.clientX);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          setPosition((current) =>
            Math.min(100, Math.max(0, current + (event.key === "ArrowRight" ? 5 : -5))),
          );
        }
      }}
      className="relative aspect-[4/3] w-full cursor-ew-resize touch-none select-none overflow-hidden border border-stone-200 bg-stone-100"
    >
      <img
        src={beforeUrl}
        alt="Original wall"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <img
        src={afterUrl}
        alt={`${styleName} art applied to your wall`}
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        style={{ clipPath: `inset(0 0 0 ${position}%)` }}
      />
      <span className="absolute left-3 top-3 bg-paper/95 px-2 py-1 text-[11px] font-medium">
        Before
      </span>
      <span className="absolute right-3 top-3 bg-paper/95 px-2 py-1 text-[11px] font-medium">
        After
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 top-0 w-px bg-paper"
        style={{ left: `${position}%` }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center border border-stone-300 bg-paper text-ink"
        style={{ left: `${position}%` }}
      >
        <ArrowLeftRight size={18} strokeWidth={1.7} />
      </span>
    </div>
  );
}
