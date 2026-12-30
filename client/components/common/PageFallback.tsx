export function PageFallback() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="h-3 w-32 rounded-full bg-tint/[0.07]" />
      <div className="mt-4 h-11 w-72 max-w-full rounded-xl bg-tint/[0.06]" />
      <div className="mt-3 h-4 w-[520px] max-w-full rounded-lg bg-tint/[0.045]" />
      <div className="mt-8 grid gap-4 xl:grid-cols-[minmax(0,1.58fr)_minmax(300px,0.78fr)]">
        <div className="h-72 rounded-2xl border border-line bg-tint/[0.035]" />
        <div className="h-72 rounded-2xl border border-line bg-tint/[0.035]" />
      </div>
    </div>
  );
}
