import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-xl place-items-center px-6 py-28 text-center">
      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-widest text-[#0877ef]">404</p>
        <h1 className="mt-2 text-2xl font-bold text-[#071B63]">Page not found</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          The page you are looking for does not exist or may have moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="rounded-full bg-[#0877ef] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0663c7]"
          >
            Go to Home
          </Link>
          <Link
            href="/watch"
            className="rounded-full border border-slate-200 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Explore Watch
          </Link>
        </div>
      </div>
    </main>
  );
}
