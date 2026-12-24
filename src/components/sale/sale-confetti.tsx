import { useId } from "react";

/**
 * Decorative festive layer of the sale banners: soft glows, a confetti pattern and a few drifting sparkles.
 * Pure SVG/CSS (no image request, CSP-safe), aria-hidden, and still when the visitor prefers reduced motion.
 */
export function SaleConfetti({ dense = true }: { dense?: boolean }) {
  const id = `kb-sale-confetti-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-32 -left-24 size-[26rem] rounded-full bg-[#ff4d8d]/30 blur-3xl" />
      <div className="absolute -right-20 -bottom-40 size-[30rem] rounded-full bg-amber-400/25 blur-3xl" />
      <svg className="absolute inset-0 size-full opacity-40" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id={id} width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(8)">
            <rect x="12" y="18" width="10" height="4" rx="2" fill="#fcd34d" transform="rotate(32 17 20)" />
            <rect x="74" y="10" width="9" height="4" rx="2" fill="#ffffff" transform="rotate(-24 78 12)" />
            <circle cx="52" cy="46" r="2.6" fill="#fda4af" />
            <rect x="92" y="64" width="10" height="4" rx="2" fill="#f9a8d4" transform="rotate(58 97 66)" />
            <circle cx="20" cy="86" r="2" fill="#ffffff" />
            <rect x="46" y="96" width="8" height="3.5" rx="1.75" fill="#fcd34d" transform="rotate(-48 50 98)" />
            <path d="M100 26 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#fde68a" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
      {dense ? (
        <>
          <span className="kb-sale-spark left-[8%] top-[18%]" />
          <span className="kb-sale-spark left-[46%] top-[10%] [animation-delay:1.2s]" />
          <span className="kb-sale-spark right-[12%] top-[40%] [animation-delay:2.1s]" />
          <span className="kb-sale-spark left-[30%] bottom-[12%] [animation-delay:0.6s]" />
        </>
      ) : null}
    </div>
  );
}
