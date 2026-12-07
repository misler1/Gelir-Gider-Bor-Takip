import { cn } from "@/lib/utils";

export function AppBrand({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <img
        src="/uz-finans-192.png?v=10"
        alt=""
        width={40}
        height={40}
        className="size-10 shrink-0 rounded-lg"
      />
      <span className="whitespace-nowrap font-['Arial_Black',Arial,sans-serif] text-lg font-black leading-tight tracking-tight text-[#193657] dark:text-slate-100">
        Uz Finans
      </span>
    </div>
  );
}
