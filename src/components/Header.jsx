import StepIndicator from "./StepIndicator.jsx";

export default function Header({ step }) {
  return (
    <header className="border-b border-stone-200">
      <div className="mx-auto flex max-w-[1100px] flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <a
          href="/"
          className="w-fit font-serif text-[21px] leading-none tracking-tight text-ink"
          aria-label="Wall art visualizer home"
        >
          Wall studies
        </a>
        <StepIndicator step={step} />
      </div>
    </header>
  );
}
