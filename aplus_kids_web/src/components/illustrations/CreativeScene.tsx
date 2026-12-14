import type { ReactNode } from "react";
import Image from "next/image";
import { sitePath } from "@/utils/sitePath";
import styles from "./CreativeScene.module.css";

type CreativeSceneProps = {
  variant?: "imagination" | "birthday" | "art";
  className?: string;
  priority?: boolean;
  animate?: boolean;
};

type OrbitItemProps = {
  startDeg: number;
  radius: number;
  durationSec: number;
  reverse?: boolean;
  children: ReactNode;
};

function OrbitSatellite({
  startDeg,
  radius,
  durationSec,
  reverse = false,
  children,
}: OrbitItemProps) {
  const durationStyle = { animationDuration: `${durationSec}s` };

  return (
    <g transform={`rotate(${startDeg})`}>
      <g
        className={reverse ? styles.orbitArmReverse : styles.orbitArm}
        style={durationStyle}
      >
        <g transform={`translate(${radius} 0)`}>
          <g
            className={reverse ? styles.orbitCounterReverse : styles.orbitCounter}
            style={durationStyle}
          >
            <g transform={`rotate(${-startDeg})`}>
              {/* Cancel outer scale(1 0.7727) and rotate(-8) so every icon stays crisp and upright */}
              <g transform="scale(1 1.2941) rotate(8)">{children}</g>
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}

function ImaginationArtwork() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 640 520"
      fill="none"
      className={`${styles.artwork} ${styles.imaginationSvg}`}
      focusable="false"
    >
      {/* Ground shadow synced with gentle TV float */}
      <g className={styles.tvShadow}>
        <ellipse cx="330" cy="443" rx="226" ry="24" fill="#DDECF4" className={styles.groundShadowShape} />
      </g>

      {/* Soft sky cloud backdrop */}
      <g className={styles.backdropBlob}>
        <path
          d="M101 279C64 200 131 102 238 104C331 25 477 79 521 173C606 230 577 359 479 394L186 410C115 409 67 344 101 279Z"
          fill="#E7F5FA"
          className={styles.cloudBlobShape}
        />
      </g>

      {/* Warm golden sun gliding gently behind top-right of the TV */}
      <g className={styles.sunFloat}>
        <circle cx="451" cy="125" r="55" fill="#FFDB70" />
        <path
          d="M460 77C438 85 421 105 421 128C421 150 434 169 453 179C482 177 505 153 506 125C506 105 488 81 460 77Z"
          fill="#FFE69B"
        />
      </g>

      {/* Top-left playful orange burst rays */}
      <g className={styles.burstRays}>
        <path
          d="M149 123L165 157M114 156L139 170M180 105L185 137"
          stroke="#F5AE59"
          strokeWidth="8"
          strokeLinecap="round"
        />
      </g>

      {/* Central retro blue TV with gentle cozy float */}
      <g className={styles.tvFloat}>
        <g transform="rotate(-8 325 275)">
          <path
            d="M213 390L199 439M431 393L451 438"
            stroke="#264E75"
            strokeWidth="22"
            strokeLinecap="round"
            className={styles.tvDarkStroke}
          />
          <g className={styles.antennaWiggle}>
            <path
              d="M284 148L262 117M298 148L326 105"
              stroke="#264E75"
              strokeWidth="9"
              strokeLinecap="round"
              className={styles.tvDarkStroke}
            />
            <circle cx="259" cy="112" r="8" fill="#F9B95A" />
            <circle cx="331" cy="99" r="8" fill="#F48D81" />
          </g>
          <rect x="153" y="151" width="347" height="250" rx="44" fill="#2575A3" />
          <rect x="143" y="141" width="347" height="250" rx="44" fill="#47B8DF" />
          <path d="M181 157H452" stroke="#83D4EB" strokeWidth="10" strokeLinecap="round" />
          <rect x="166" y="166" width="259" height="195" rx="29" fill="#214B77" className={styles.tvBezelFill} />
          <rect x="176" y="176" width="239" height="175" rx="22" fill="#FFF9E9" />
          <path d="M199 311C199 205 391 205 391 311" stroke="#F3927D" strokeWidth="20" />
          <path d="M220 311C220 230 370 230 370 311" stroke="#FFD16B" strokeWidth="20" />
          <path d="M241 311C241 257 349 257 349 311" stroke="#82C9BD" strokeWidth="20" />
          <path d="M260 311C260 282 330 282 330 311" stroke="#B8A0DE" strokeWidth="18" />
          <g className={styles.screenClouds}>
            <path
              d="M177 321C189 306 210 306 222 320C230 291 269 295 274 318C294 309 316 324 316 351H198C186 350 177 340 177 321Z"
              fill="#FFF"
            />
            <path
              d="M321 332C328 311 353 307 367 321C376 299 404 308 414 325V350H315Z"
              fill="#FFF"
            />
          </g>
          <circle cx="450" cy="207" r="17" fill="#FFDC80" />
          <path d="M450 198V210" stroke="#C99243" strokeWidth="5" strokeLinecap="round" />
          <circle cx="450" cy="254" r="12" fill="#FC9E8D" />
          <path
            d="M439 303H460M439 316H460M439 329H454"
            stroke="#22749D"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      </g>

      {/* Playful swooping rocket with flickering thruster flame */}
      <g className={styles.rocketFlight}>
        <g transform="rotate(19 505 291)">
          <path d="M479 289L462 317L485 314M528 289L546 317L523 314" fill="#F79B84" />
          <g className={styles.rocketFlame}>
            <path d="M484 317L493 354L502 338L511 357L520 317" fill="#FFD16B" />
          </g>
          <path
            d="M479 300C475 257 488 228 503 215C519 230 532 259 528 300L518 321H489Z"
            fill="#FFFDF4"
          />
          <path d="M485 242C490 229 497 220 503 215C510 222 517 232 521 243Z" fill="#F48D81" />
          <circle cx="504" cy="276" r="13" fill="#A2DCE5" stroke="#3D95B5" strokeWidth="6" />
        </g>
      </g>

      {/* Bottom-left teal curly ribbon swaying smoothly */}
      <g className={styles.swirlFloat}>
        <path
          d="M126 366C81 367 75 339 95 329C110 323 129 333 126 351C122 370 96 394 80 396"
          stroke="#91C8BC"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>

      {/* Elliptical orbits around the TV clearing bezel, antennas, and legs */}
      <g transform="translate(325 268) rotate(-8) scale(1 0.7727)">
        {/* Clockwise ring: stars, cyan sparkle, cyan hollow ring */}
        <OrbitSatellite startDeg={185} radius={260} durationSec={18}>
          <g className={styles.starSpinSlow}>
            <path
              d="M0.5 -20L5.5 -6L20.5 -5L8.5 5L12.5 20L-0.5 11L-12.5 20L-9.5 5L-20.5 -4L-5.5 -6Z"
              fill="#F8BF57"
            />
          </g>
        </OrbitSatellite>

        <OrbitSatellite startDeg={285} radius={260} durationSec={18}>
          <g className={styles.starSpinFast}>
            <path
              d="M0.5 -17.5L5.5 -5.5L18.5 -4.5L8.5 4.5L11.5 17.5L0.5 10.5L-11.5 17.5L-7.5 4.5L-18.5 -4.5L-4.5 -5.5Z"
              fill="#F8BF57"
            />
          </g>
        </OrbitSatellite>

        <OrbitSatellite startDeg={326} radius={262} durationSec={18}>
          <g className={styles.sparklePulse}>
            <path
              d="M0 -11L2.8 -2.8L11 0L2.8 2.8L0 11L-2.8 2.8L-11 0L-2.8 -2.8Z"
              fill="#12A8DF"
            />
          </g>
        </OrbitSatellite>

        <OrbitSatellite startDeg={146} radius={262} durationSec={18}>
          <circle cx="0" cy="0" r="6.5" stroke="#12A8DF" strokeWidth="3" fill="none" />
        </OrbitSatellite>

        {/* Counter-clockwise ring: mint, purple, and peach accent dots */}
        <OrbitSatellite startDeg={232} radius={268} durationSec={22} reverse>
          <circle cx="0" cy="0" r="6.5" fill="#82C9BD" />
        </OrbitSatellite>

        <OrbitSatellite startDeg={352} radius={268} durationSec={22} reverse>
          <circle cx="0" cy="0" r="6.5" fill="#B8A0DE" />
        </OrbitSatellite>

        <OrbitSatellite startDeg={32} radius={268} durationSec={22} reverse>
          <circle cx="0" cy="0" r="8" fill="#F4A48D" />
        </OrbitSatellite>
      </g>
    </svg>
  );
}

/** Decorative vector artwork: pure CSS GPU-composited motion with zero video or canvas loop. */
export default function CreativeScene({
  variant = "imagination",
  className = "",
  priority = false,
  animate = true,
}: CreativeSceneProps) {
  return (
    <div
      className={`${styles.scene} ${styles[variant]} ${className}`}
      data-animated={animate}
      aria-hidden="true"
    >
      {variant === "imagination" ? (
        <ImaginationArtwork />
      ) : (
        <>
          <Image
            src={sitePath(`/illustrations/${variant}.svg`)}
            alt=""
            width={640}
            height={520}
            priority={priority}
            className={styles.artwork}
          />
          <span className={styles.sparkle} />
          <span className={styles.orbit} />
        </>
      )}
    </div>
  );
}
