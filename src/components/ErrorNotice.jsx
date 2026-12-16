export default function ErrorNotice({ children, className = "" }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className={`mt-3 border-l-2 border-terracotta pl-3 text-sm leading-6 text-stone-700 ${className}`}
    >
      {children}
    </p>
  );
}
