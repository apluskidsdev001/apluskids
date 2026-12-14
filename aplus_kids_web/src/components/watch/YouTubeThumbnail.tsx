"use client";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { youtubeThumbnail } from "./watchModel";

function buildThumbnailCandidates(videoId: string, large: boolean): string[] {
  const cleanId = videoId.trim();
  if (!cleanId) return [];
  const primary = youtubeThumbnail(cleanId, large);
  const urls = large
    ? [
        primary,
        `https://i.ytimg.com/vi/${cleanId}/sddefault.jpg`,
        `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
        `https://i.ytimg.com/vi/${cleanId}/mqdefault.jpg`,
        `https://i.ytimg.com/vi/${cleanId}/0.jpg`,
        `https://img.youtube.com/vi/${cleanId}/hqdefault.jpg`,
      ]
    : [
        primary,
        `https://i.ytimg.com/vi/${cleanId}/mqdefault.jpg`,
        `https://i.ytimg.com/vi/${cleanId}/sddefault.jpg`,
        `https://i.ytimg.com/vi/${cleanId}/0.jpg`,
        `https://img.youtube.com/vi/${cleanId}/hqdefault.jpg`,
        `https://i.ytimg.com/vi/${cleanId}/default.jpg`,
      ];
  return Array.from(new Set(urls));
}

function isPlaceholderImage(src: string, img: HTMLImageElement): boolean {
  if (img.naturalWidth === 0 || img.naturalHeight === 0) return true;
  // YouTube returns a 120x90 grey fallback image when a higher-resolution variant is unavailable.
  if (!src.endsWith("/default.jpg") && img.naturalWidth <= 120 && img.naturalHeight <= 90) {
    return true;
  }
  return false;
}

export default function YouTubeThumbnail({
  videoId,
  title,
  className = "",
  large = false,
  priority = false,
  sizes = "(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 25vw",
}: {
  videoId: string;
  title: string;
  className?: string;
  large?: boolean;
  priority?: boolean;
  sizes?: string;
}) {
  const candidates = useMemo(() => buildThumbnailCandidates(videoId, large), [videoId, large]);
  const [failure, setFailure] = useState<{ key: string; level: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const stateKey = `${videoId}:${large ? "1" : "0"}`;
  const level = failure?.key === stateKey ? failure.level : 0;
  const currentSrc = candidates[level];

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !currentSrc || !img.complete) return;
    if (isPlaceholderImage(currentSrc, img)) {
      const timer = window.setTimeout(() => {
        setFailure((prev) => {
          const prevLevel = prev?.key === stateKey ? prev.level : 0;
          return prevLevel === level ? { key: stateKey, level: level + 1 } : prev;
        });
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [currentSrc, level, stateKey]);

  if (!currentSrc) {
    return (
      <span
        className={className}
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          background: "linear-gradient(135deg, #13233b, #1d3659)",
          color: "#cbdcf0",
          fontSize: "12px",
          fontWeight: 600,
          letterSpacing: "0.02em",
        }}
      >
        A Plus TV
      </span>
    );
  }

  return (
    <Image
      ref={imgRef}
      src={currentSrc}
      alt={title}
      fill
      unoptimized
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding={priority ? "sync" : "async"}
      referrerPolicy="no-referrer"
      className={className}
      onError={() =>
        setFailure((prev) => {
          const prevLevel = prev?.key === stateKey ? prev.level : 0;
          return prevLevel === level ? { key: stateKey, level: level + 1 } : prev;
        })
      }
      onLoad={(event) => {
        if (isPlaceholderImage(currentSrc, event.currentTarget)) {
          setFailure((prev) => {
            const prevLevel = prev?.key === stateKey ? prev.level : 0;
            return prevLevel === level ? { key: stateKey, level: level + 1 } : prev;
          });
        }
      }}
    />
  );
}
