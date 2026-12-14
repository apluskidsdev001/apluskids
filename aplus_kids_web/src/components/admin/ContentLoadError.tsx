"use client";

export default function ContentLoadError({ message, retry }: { message: string; retry?: () => void }) {
  return <section role="alert" className="mx-auto my-28 w-full max-w-xl rounded-2xl border border-red-200 bg-white p-8 text-center text-[#071B63]">
    <h2 className="text-2xl font-bold">Content unavailable</h2>
    <p className="mt-3">{message}</p>
    <button type="button" onClick={retry ?? (() => window.location.reload())} className="mt-5 rounded-xl bg-[#147dff] px-5 py-3 text-white">Try again</button>
  </section>;
}
