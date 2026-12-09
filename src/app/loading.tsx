export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 pt-8 sm:px-10">
      <div className="skeleton-shimmer h-12 w-56 rounded-2xl" />
      <div className="skeleton-shimmer h-72 w-full rounded-[32px]" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="skeleton-shimmer h-40 rounded-[28px]" />
        <div className="skeleton-shimmer h-40 rounded-[28px]" />
      </div>
    </div>
  );
}
