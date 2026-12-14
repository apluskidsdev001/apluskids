import type { SVGProps } from "react";

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  filled?: boolean;
}

function baseProps(size: number, props: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    ...props,
  };
}

export function MenuIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <line x1="4" y1="6.5" x2="20" y2="6.5" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17.5" x2="20" y2="17.5" />
    </svg>
  );
}

export function HomeIcon({ size = 19, filled = false, ...props }: IconProps) {
  return (
    <svg
      {...baseProps(size, props)}
      fill={filled ? "currentColor" : "none"}
      strokeWidth={filled ? 1.5 : 1.9}
    >
      <path d="M3.5 10.5 12 3.5l8.5 7v9a1.5 1.5 0 0 1-1.5 1.5h-4.5v-6h-5v6H5a1.5 1.5 0 0 1-1.5-1.5v-9Z" />
    </svg>
  );
}

export function ShortsIcon({ size = 19, filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <svg {...baseProps(size, props)} fill="currentColor" stroke="none">
        <path
          fillRule="evenodd"
          d="M8 2.5h8a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-13a3 3 0 0 1 3-3Zm2.2 6.6v5.8L15.4 12l-5.2-2.9Z"
        />
      </svg>
    );
  }
  return (
    <svg {...baseProps(size, props)} fill="none" strokeWidth={1.9}>
      <rect x="5" y="2.5" width="14" height="19" rx="3" />
      <polygon points="10.2 9.2 15.2 12 10.2 14.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PlaylistsIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <line x1="4" y1="6" x2="18" y2="6" />
      <line x1="4" y1="11" x2="18" y2="11" />
      <line x1="4" y1="16" x2="12" y2="16" />
      <polygon points="15.5 13.8 20.5 16.5 15.5 19.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ThumbUpIcon({ size = 19, filled = false, ...props }: IconProps) {
  return (
    <svg
      {...baseProps(size, props)}
      fill={filled ? "currentColor" : "none"}
      strokeWidth={filled ? 1.5 : 1.9}
    >
      <path d="M7 10.5v9.5H4a1.5 1.5 0 0 1-1.5-1.5v-6.5A1.5 1.5 0 0 1 4 10.5h3Z" />
      <path d="M7 10.5 11.4 3.8a1.7 1.7 0 0 1 3 .9l-.6 4.8h5.1a2 2 0 0 1 2 2.4l-1.3 6.2a2.2 2.2 0 0 1-2.1 1.9H7" />
    </svg>
  );
}

export function BookmarkIcon({ size = 19, filled = false, ...props }: IconProps) {
  return (
    <svg
      {...baseProps(size, props)}
      fill={filled ? "currentColor" : "none"}
      strokeWidth={filled ? 1.5 : 1.9}
    >
      <path d="M6.5 4.2A1.7 1.7 0 0 1 8.2 2.5h7.6a1.7 1.7 0 0 1 1.7 1.7v17.1l-5.5-3.6-5.5 3.6V4.2Z" />
    </svg>
  );
}

export function CommentIcon({ size = 20, filled = false, ...props }: IconProps) {
  return (
    <svg
      {...baseProps(size, props)}
      fill={filled ? "currentColor" : "none"}
      strokeWidth={filled ? 1.5 : 1.9}
    >
      <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.5-5.1A8.5 8.5 0 1 1 21 11.5Z" />
    </svg>
  );
}

export function ShareIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M14.5 5.5 20.5 11l-6 5.5v-3.3c-4.5 0-7.8 1.5-10.5 5.3 1-5.2 4.1-9.5 10.5-10.2V5.5Z" />
    </svg>
  );
}

export function TvIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="3" y="6.5" width="18" height="12.5" rx="2.2" />
      <path d="m8.5 3 3.5 3.5L15.5 3" />
      <line x1="8" y1="21.5" x2="16" y2="21.5" />
    </svg>
  );
}

export function SearchIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <circle cx="11" cy="11" r="7" />
      <line x1="20.5" y1="20.5" x2="16.1" y2="16.1" />
    </svg>
  );
}

export function CloseIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  );
}

export function PlayIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)} fill="currentColor" stroke="none">
      <path d="M6.8 4.8a1.2 1.2 0 0 1 1.8-1l11.2 6.8a1.2 1.2 0 0 1 0 2l-11.2 6.8a1.2 1.2 0 0 1-1.8-1V4.8Z" />
    </svg>
  );
}

export function PauseIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)} fill="currentColor" stroke="none">
      <rect x="6" y="4.5" width="4.2" height="15" rx="1.2" />
      <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" />
    </svg>
  );
}

export function VolumeOnIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polygon points="11 5.5 6.5 9.2 3.5 9.2 3.5 14.8 6.5 14.8 11 18.5 11 5.5" fill="currentColor" stroke="none" />
      <path d="M15.2 8.8a4.6 4.6 0 0 1 0 6.4" />
      <path d="M18 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}

export function VolumeOffIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polygon points="11 5.5 6.5 9.2 3.5 9.2 3.5 14.8 6.5 14.8 11 18.5 11 5.5" fill="currentColor" stroke="none" />
      <line x1="15.5" y1="9" x2="21" y2="15" />
      <line x1="21" y1="9" x2="15.5" y2="15" />
    </svg>
  );
}

export function ExternalLinkIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M14.5 4.5h5v5" />
      <path d="M19.5 4.5 10.5 13.5" />
      <path d="M17.5 13.5v4.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 6 6.5h4.5" />
    </svg>
  );
}

export function ExpandVideoIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polyline points="15 4 20 4 20 9" />
      <polyline points="9 20 4 20 4 15" />
      <line x1="20" y1="4" x2="14" y2="10" />
      <line x1="4" y1="20" x2="10" y2="14" />
    </svg>
  );
}

export function TheaterIcon({ size = 17, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
    </svg>
  );
}

export function UserIcon({ size = 17, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M4.8 19.5a7.2 7.2 0 0 1 14.4 0" />
    </svg>
  );
}

export function ChevronUpIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polyline points="6 15 12 9 18 15" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polyline points="15 6 9 12 15 18" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polyline points="9 6 15 12 9 18" />
    </svg>
  );
}

export function PinIcon({ size = 13, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a1.5 1.5 0 0 0 0-3H8a1.5 1.5 0 0 0 0 3h1v4.76Z" />
    </svg>
  );
}

export function SendIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M21 3 10 14" />
      <path d="M21 3 14.5 21 10 14 3 9.5 21 3Z" />
    </svg>
  );
}

export function TrendingIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </svg>
  );
}
