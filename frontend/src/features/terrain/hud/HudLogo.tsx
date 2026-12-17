import { BrandLockup } from "@/components/brand";
import { cn } from "@/lib/utils";

/** Top-left wordmark, small like the reference: the identity artwork for the dark stage, never live text. */
export function HudLogo({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none", className)}>
      <BrandLockup
        variant="stage"
        size="sm"
        className="w-[5rem] opacity-95 sm:w-[6.25rem]"
      />
    </div>
  );
}
