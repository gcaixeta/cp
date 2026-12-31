import { cn } from "@/lib/utils";

/** CP mark, for the brand blue background (#353C6B). The "P" follows the text color. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="365 240 570 580"
      fill="none"
      role="img"
      aria-label="Carolina Peres Assessoria e Cobrança"
      className={cn("shrink-0", className)}
    >
      <path
        d="M564 421A173 173 0 1 1 736 612H563M563 477V747"
        stroke="currentColor"
        strokeWidth="36"
      />
      <path d="M721 549A173 173 0 1 0 724 684" stroke="#EBB840" strokeWidth="36" />
      <path d="M726 646L762 685H687Z" fill="#EBB840" />
    </svg>
  );
}
