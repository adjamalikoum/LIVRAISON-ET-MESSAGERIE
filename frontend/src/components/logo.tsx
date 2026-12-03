import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/** Marque : un colis stylisé orange + vert, aux couleurs de la Côte d'Ivoire. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn("group inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 40 40" className="size-10 shrink-0 transition-transform group-hover:-rotate-3" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="hsl(var(--brand))" />
        <path d="M8 15.5 20 9l12 6.5v13L20 35 8 28.5z" fill="none" stroke="#0A1F18" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M8 15.5 20 22l12-6.5M20 22v13" fill="none" stroke="#0A1F18" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="31" cy="9" r="3.4" fill="#12A150" stroke="#fff" strokeWidth="1.6" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] font-extrabold tracking-tight">AS Livraison</span>
        <span className="mt-0.5 text-[11px] font-medium opacity-70">Koumassi, Abidjan</span>
      </span>
    </Link>
  );
}
