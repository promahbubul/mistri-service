/** Shown inside the admin shell while a page's code and first data load. */
export default function AdminLoading() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
      <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
      <div className="mt-2 h-11 w-full max-w-xl animate-pulse rounded-lg bg-muted" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
      <span className="sr-only">পেজ খোলা হচ্ছে…</span>
    </div>
  );
}
