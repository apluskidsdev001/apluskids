"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export default function InitialLoadingScreen() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const startedAt = performance.now();
    const finish = async () => {
      if (document.fonts) await document.fonts.ready.catch(() => undefined);
      const remaining = Math.max(0, 380 - (performance.now() - startedAt));
      window.setTimeout(() => setVisible(false), remaining);
    };
    if (document.readyState === "complete") void finish();
    else window.addEventListener("load", () => void finish(), { once: true });
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[10000] grid place-items-center bg-[#F5FBFF] px-6" role="status" aria-live="polite" aria-label="Loading A Plus Kids">
      <div className="text-center">
        <div className="mx-auto grid size-28 place-items-center rounded-[30px] bg-white shadow-[0_18px_50px_rgba(37,136,244,0.16)]">
          <Image src="/icons/taskBar/a-plus-tv.png" alt="A Plus Kids" width={168} height={78} priority className="h-auto w-20 object-contain" />
        </div>
        <p className="mt-5 text-base font-semibold text-[#183560]">A Plus Kids</p>
        <p className="mt-1 text-sm text-[#66809F]">Getting everything ready for you</p>
        <span className="mx-auto mt-5 block h-1.5 w-36 overflow-hidden rounded-full bg-[#DDEEFF]"><span className="block h-full w-1/2 animate-[loading-slide_1.1s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-[#2588F4] to-[#7047E8]" /></span>
      </div>
    </div>
  );
}
