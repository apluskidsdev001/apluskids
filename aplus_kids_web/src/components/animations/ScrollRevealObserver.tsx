"use client";

import { useEffect } from "react";

export default function ScrollRevealObserver() {
  useEffect(() => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const observedElements = new WeakSet<HTMLElement>();

    function revealNow() {
      document
        .querySelectorAll<HTMLElement>("[data-scroll-reveal]")
        .forEach((element) => element.classList.add("is-visible"));
    }

    if (reduceMotion) {
      revealNow();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: "0px 0px -6% 0px",
        threshold: 0.06,
      },
    );

    function observeNewElements() {
      const viewportHeight = window.innerHeight || 800;
      document
        .querySelectorAll<HTMLElement>("[data-scroll-reveal]")
        .forEach((element) => {
          if (observedElements.has(element)) {
            return;
          }

          observedElements.add(element);
          const rect = element.getBoundingClientRect();
          if (rect.top < viewportHeight * 0.96 && rect.bottom > 0) {
            element.classList.add("is-visible");
            return;
          }
          observer.observe(element);
        });
    }

    const frameId = requestAnimationFrame(observeNewElements);

    const mutationObserver = new MutationObserver(observeNewElements);
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      mutationObserver.disconnect();
    };
  }, []);

  return null;
}
