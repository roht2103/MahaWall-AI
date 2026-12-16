const steps = [
  { number: 1, label: "Photo" },
  { number: 2, label: "Style" },
  { number: 3, label: "Result" },
];

export default function StepIndicator({ step }) {
  return (
    <nav aria-label="Your progress" className="flex items-center gap-2 text-xs sm:text-sm">
      {steps.map((item, index) => (
        <span key={item.number} className="flex items-center gap-2">
          <span
            aria-current={step === item.number ? "step" : undefined}
            className={step === item.number ? "font-semibold text-terracotta" : "text-stone-500"}
          >
            {item.number} {item.label}
          </span>
          {index < steps.length - 1 && <span className="text-stone-300">—</span>}
        </span>
      ))}
    </nav>
  );
}
