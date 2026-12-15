import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type DynamicSceneData = Record<string, unknown>;

export function fitLabel(val: unknown, fallback: string, maxLen: number): string {
  const raw = typeof val === "string" && val.trim() ? val.trim() : fallback;
  return raw.length > maxLen ? `${raw.slice(0, maxLen - 1).trim()}…` : raw;
}

export function clampNum(val: unknown, fallback: number, min = 0, max = 100): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

// =============================================================================
// SHARED KURZGESAGT COSMIC & ICON PRIMITIVES (ZERO BIRDS, CRISP BEZIER VECTORS)
// =============================================================================

export const SpaceStarfield: React.FC<{ bgColor?: string }> = ({
  bgColor = "#040b24",
}) => {
  const frame = useCurrentFrame();
  const stars = [
    { x: 90, y: 120, r: 5, c: "#60a5fa", p: 0.2 },
    { x: 250, y: 210, r: 3.5, c: "#93c5fd", p: 1.1 },
    { x: 430, y: 95, r: 4, c: "#3b82f6", p: 2.0 },
    { x: 660, y: 140, r: 5.5, c: "#60a5fa", p: 0.6 },
    { x: 870, y: 110, r: 4, c: "#93c5fd", p: 1.7 },
    { x: 990, y: 260, r: 6, c: "#3b82f6", p: 2.6 },
    { x: 110, y: 460, r: 4.5, c: "#93c5fd", p: 0.9 },
    { x: 940, y: 490, r: 5, c: "#60a5fa", p: 1.4 },
    { x: 140, y: 920, r: 5, c: "#3b82f6", p: 2.2 },
    { x: 950, y: 950, r: 4.5, c: "#93c5fd", p: 0.4 },
    { x: 210, y: 1320, r: 6, c: "#60a5fa", p: 1.8 },
    { x: 860, y: 1380, r: 5, c: "#3b82f6", p: 2.5 },
    { x: 100, y: 1620, r: 5.5, c: "#93c5fd", p: 0.7 },
    { x: 960, y: 1680, r: 4.5, c: "#60a5fa", p: 1.3 },
    { x: 540, y: 1560, r: 3.5, c: "#bfdbfe", p: 2.9 },
  ];

  return (
    <g>
      <rect width="1080" height="1920" fill={bgColor} />
      {stars.map((s, i) => {
        const op = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(frame / 14 + s.p));
        return <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.c} opacity={op} />;
      })}
    </g>
  );
};

export const KurzgesagtEarth: React.FC<{
  cx: number;
  cy: number;
  r: number;
  clipId: string;
}> = ({ cx, cy, r, clipId }) => {
  const frame = useCurrentFrame();
  const drift = ((frame * 1.15) % (r * 3.0)) - r * 1.5;
  const cloudDrift = ((frame * 1.7) % (r * 3.0)) - r * 1.5;

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
      </defs>
      <circle cx={cx} cy={cy} r={r * 2.15} fill="#0a1c54" opacity="0.34" />
      <circle cx={cx} cy={cy} r={r * 1.72} fill="#0e2a78" opacity="0.44" />
      <circle cx={cx} cy={cy} r={r * 1.34} fill="#143b9e" opacity="0.58" />
      <circle cx={cx} cy={cy} r={r} fill="#1d85c7" />
      <g clipPath={`url(#${clipId})`}>
        {[0, r * 3.0].map((offset) => (
          <g key={offset} transform={`translate(${drift - offset + r * 0.4}, 0)`}>
            <rect x={cx - r * 0.95} y={cy - r * 0.62} width={r * 0.92} height={r * 0.25} rx={r * 0.125} fill="#44bd32" />
            <rect x={cx - r * 0.42} y={cy - r * 0.42} width={r * 0.56} height={r * 0.19} rx={r * 0.095} fill="#44bd32" />
            <rect x={cx - r * 0.72} y={cy - r * 0.25} width={r * 0.78} height={r * 0.22} rx={r * 0.11} fill="#44bd32" />
            <rect x={cx - r * 1.1} y={cy + r * 0.18} width={r * 0.68} height={r * 0.18} rx={r * 0.09} fill="#44bd32" />
            <rect x={cx - r * 0.28} y={cy + r * 0.34} width={r * 0.96} height={r * 0.26} rx={r * 0.13} fill="#44bd32" />
            <rect x={cx + r * 0.15} y={cy + r * 0.56} width={r * 0.85} height={r * 0.22} rx={r * 0.11} fill="#44bd32" />
            <rect x={cx + r * 0.42} y={cy - r * 0.12} width={r * 0.72} height={r * 0.22} rx={r * 0.11} fill="#44bd32" />
          </g>
        ))}
        {[0, r * 3.0].map((offset) => (
          <g key={`c-${offset}`} transform={`translate(${cloudDrift - offset + r * 0.2}, 0)`}>
            <rect x={cx - r * 0.18} y={cy - r * 0.5} width={r * 0.54} height={r * 0.13} rx={r * 0.065} fill="#e8f4fc" opacity="0.92" />
            <rect x={cx - r * 0.85} y={cy - r * 0.05} width={r * 0.56} height={r * 0.13} rx={r * 0.065} fill="#e8f4fc" opacity="0.9" />
            <rect x={cx - r * 0.35} y={cy + r * 0.12} width={r * 0.78} height={r * 0.14} rx={r * 0.07} fill="#e8f4fc" opacity="0.92" />
            <rect x={cx + r * 0.45} y={cy - r * 0.32} width={r * 0.48} height={r * 0.12} rx={r * 0.06} fill="#e8f4fc" opacity="0.88" />
          </g>
        ))}
        <rect x={cx} y={cy - r} width={r} height={r * 2} fill="#040b24" opacity="0.34" />
      </g>
    </g>
  );
};

export const CleanHumanHandIcon: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  color?: string;
  shadowColor?: string;
}> = ({ cx, cy, scale = 1, color = "#fdba74", shadowColor = "#f59e0b" }) => (
  <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
    <rect x="-24" y="34" width="48" height="40" rx="14" fill={color} />
    <path d="M -36 -4 C -36 -18, 36 -18, 36 -4 L 34 34 C 34 50, -34 50, -34 34 Z" fill={color} />
    <path d="M -34 28 C -56 22, -66 4, -56 -8 C -48 -18, -32 -8, -28 8 Z" fill={color} />
    <rect x="-34" y="-58" width="14" height="58" rx="7" fill={color} />
    <rect x="-15" y="-68" width="14" height="68" rx="7" fill={color} />
    <rect x="4" y="-62" width="14" height="62" rx="7" fill={shadowColor} opacity="0.92" />
    <rect x="22" y="-48" width="13" height="48" rx="6.5" fill={shadowColor} opacity="0.92" />
    <path d="M 4 -14 C 24 -14, 36 -10, 36 -4 L 34 34 C 34 48, 16 50, 4 50 Z" fill={shadowColor} opacity="0.35" />
  </g>
);

export const CleanSideShoeIcon: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  accent?: string;
}> = ({ cx, cy, scale = 1, accent = "#0ea5e9" }) => (
  <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
    <path d="M -52 -64 L -12 -64 L -10 -16 L -50 -16 Z" fill="#f1f5f9" />
    <rect x="-51" y="-44" width="40" height="7" fill="#ef4444" />
    <path
      d="M -56 -22 C -56 -32, -46 -32, -38 -24 C -24 -10, -14 -28, -4 -26 C 14 -10, 40 -4, 62 4 C 76 9, 80 22, 74 32 L -56 32 Z"
      fill={accent}
    />
    <path d="M -32 8 L 28 -2 L 32 8 L -28 18 Z" fill="#ffffff" opacity="0.88" />
    <path d="M -60 28 L 78 28 C 82 28, 82 44, 72 44 L -54 44 C -62 44, -64 36, -60 28 Z" fill="#f8fafc" />
    <rect x="-56" y="40" width="130" height="6" rx="3" fill="#94a3b8" />
  </g>
);

/** 22 Studio-Grade Flat-Vector Icons for Any Topic */
export const KurzVectorIcon: React.FC<{
  name: string;
  cx: number;
  cy: number;
  scale?: number;
  accent?: string;
}> = ({ name, cx, cy, scale = 1, accent = "#38bdf8" }) => {
  const k = (name || "earth").toLowerCase().trim();

  if (k === "hand") return <CleanHumanHandIcon cx={cx} cy={cy} scale={scale * 0.95} />;
  if (k === "foot" || k === "shoe") return <CleanSideShoeIcon cx={cx} cy={cy} scale={scale * 0.95} accent={accent} />;

  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      {k === "gravity" && (
        <g>
          <circle cx="0" cy="-26" r="24" fill="#38bdf8" />
          <path d="M 0 -50 A 24 24 0 0 1 0 -2 Z" fill="#0284c7" />
          <path d="M 0 4 L 0 54 M -22 34 L 0 56 L 22 34" fill="none" stroke={accent} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="-46" y="64" width="92" height="10" rx="5" fill="#64748b" />
        </g>
      )}
      {k === "rocket" && (
        <g transform="rotate(-18)">
          <path d="M 0 -66 C 24 -42, 28 -8, 24 34 L -24 34 C -28 -8, -24 -42, 0 -66 Z" fill="#f8fafc" />
          <path d="M 0 -66 C 24 -42, 28 -8, 24 34 L 0 34 Z" fill="#cbd5e1" />
          <path d="M -24 8 L -46 38 L -22 36 Z" fill="#ef4444" />
          <path d="M 24 8 L 46 38 L 22 36 Z" fill="#dc2626" />
          <circle cx="0" cy="-14" r="13" fill="#0ea5e9" stroke="#1e293b" strokeWidth="5" />
          <path d="M -14 38 Q 0 74 14 38 Z" fill="#facc15" />
        </g>
      )}
      {k === "sun" && (
        <g>
          <circle cx="0" cy="0" r="36" fill="#facc15" />
          <path d="M 0 -36 A 36 36 0 0 1 0 36 Z" fill="#f59e0b" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <rect key={deg} x="-5" y="-62" width="10" height="18" rx="5" fill="#fde047" transform={`rotate(${deg})`} />
          ))}
        </g>
      )}
      {k === "moon" && (
        <g>
          <path d="M 16 -54 A 54 54 0 1 0 46 34 A 42 42 0 1 1 16 -54 Z" fill="#fef08a" />
          <circle cx="-18" cy="-12" r="10" fill="#eab308" opacity="0.45" />
          <circle cx="-6" cy="24" r="7" fill="#eab308" opacity="0.45" />
        </g>
      )}
      {k === "clock" && (
        <g>
          <circle cx="0" cy="0" r="54" fill="#1e293b" stroke={accent} strokeWidth="9" />
          <line x1="0" y1="0" x2="0" y2="-30" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" />
          <line x1="0" y1="0" x2="24" y2="14" stroke={accent} strokeWidth="8" strokeLinecap="round" />
          <circle cx="0" cy="0" r="7" fill="#ffffff" />
        </g>
      )}
      {k === "wifi" && (
        <g transform="translate(0, 14)">
          <path d="M -56 -22 Q 0 -72 56 -22" fill="none" stroke={accent} strokeWidth="11" strokeLinecap="round" />
          <path d="M -38 -2 Q 0 -38 38 -2" fill="none" stroke={accent} strokeWidth="11" strokeLinecap="round" />
          <path d="M -18 18 Q 0 2 18 18" fill="none" stroke={accent} strokeWidth="11" strokeLinecap="round" />
          <circle cx="0" cy="36" r="10" fill="#ffffff" />
        </g>
      )}
      {k === "lightning" && (
        <path d="M 10 -64 L -36 6 L -2 6 L -14 64 L 38 -8 L 4 -8 Z" fill="#facc15" />
      )}
      {k === "water" && (
        <g>
          <path d="M 0 -62 C 34 -16, 46 12, 46 26 A 46 46 0 1 1 -46 26 C -46 12, -34 -16, 0 -62 Z" fill="#38bdf8" />
          <path d="M 0 -62 C 34 -16, 46 12, 46 26 A 46 46 0 0 1 0 72 Z" fill="#0284c7" />
        </g>
      )}
      {k === "brain" && (
        <g>
          <path
            d="M -52 2 C -58 -38, -14 -56, 0 -38 C 14 -56, 58 -38, 52 2 C 58 34, 24 52, 0 36 C -24 52, -58 34, -52 2 Z"
            fill="#fb7185"
          />
          <path
            d="M 0 -38 C 14 -56, 58 -38, 52 2 C 58 34, 24 52, 0 36 Z"
            fill="#e11d48"
          />
          <line x1="0" y1="-34" x2="0" y2="34" stroke="#881337" strokeWidth="5" opacity="0.45" />
        </g>
      )}
      {k === "heart" && (
        <g>
          <path
            d="M 0 54 C -60 16, -64 -44, -26 -52 C -8 -56, 0 -38, 0 -32 C 0 -38, 8 -56, 26 -52 C 64 -44, 60 16, 0 54 Z"
            fill="#ef4444"
          />
          <path
            d="M 0 54 C 60 16, 64 -44, 26 -52 C 8 -56, 0 -38, 0 -32 Z"
            fill="#dc2626"
          />
        </g>
      )}
      {k === "sleep" && (
        <g>
          <path d="M -44 -20 A 38 38 0 1 0 12 36 A 30 30 0 1 1 -44 -20 Z" fill="#a78bfa" />
          <text x="12" y="-12" fill="#facc15" fontSize="42" fontWeight="900">Z</text>
          <text x="38" y="-42" fill="#fde047" fontSize="28" fontWeight="900">z</text>
        </g>
      )}
      {k === "money" && (
        <g>
          <circle cx="0" cy="0" r="54" fill="#22c55e" />
          <path d="M 0 -54 A 54 54 0 0 1 0 54 Z" fill="#16a34a" />
          <text x="0" y="20" textAnchor="middle" fill="#ffffff" fontSize="62" fontWeight="900">$</text>
        </g>
      )}
      {k === "car" && (
        <g>
          <path d="M -56 16 L -50 -6 L -28 -32 L 24 -32 L 46 -6 L 58 4 L 58 24 L -56 24 Z" fill={accent} />
          <path d="M -22 -24 L 20 -24 L 36 -6 L -38 -6 Z" fill="#0f172a" />
          <circle cx="-32" cy="26" r="15" fill="#0f172a" />
          <circle cx="-32" cy="26" r="7" fill="#94a3b8" />
          <circle cx="32" cy="26" r="15" fill="#0f172a" />
          <circle cx="32" cy="26" r="7" fill="#94a3b8" />
        </g>
      )}
      {k === "fire" && (
        <g>
          <path d="M 0 -64 C 36 -28, 52 2, 42 34 C 34 56, 18 64, 0 64 C -24 64, -46 44, -44 16 C -42 -12, -18 -24, 0 -64 Z" fill="#f97316" />
          <path d="M 0 -18 C 18 4, 24 22, 18 42 C 14 54, 6 58, 0 58 C -14 58, -22 46, -20 30 C -18 14, -8 4, 0 -18 Z" fill="#fde047" />
        </g>
      )}
      {k === "shield" && (
        <g>
          <path d="M 0 -60 L 48 -40 L 44 10 C 40 38, 20 56, 0 64 C -20 56, -40 38, -44 10 L -48 -40 Z" fill="#38bdf8" />
          <path d="M 0 -60 L 48 -40 L 44 10 C 40 38, 20 56, 0 64 Z" fill="#0284c7" />
          <path d="M -18 2 L -4 16 L 22 -14" fill="none" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {k === "eye" && (
        <g>
          <path d="M -60 0 Q 0 -48 60 0 Q 0 48 -60 0 Z" fill="#f8fafc" />
          <circle cx="0" cy="0" r="24" fill="#38bdf8" />
          <circle cx="0" cy="0" r="12" fill="#0f172a" />
          <circle cx="-6" cy="-6" r="5" fill="#ffffff" />
        </g>
      )}
      {k === "phone" && (
        <g>
          <rect x="-34" y="-58" width="68" height="116" rx="16" fill="#1e293b" stroke={accent} strokeWidth="6" />
          <rect x="-24" y="-42" width="48" height="78" rx="8" fill="#38bdf8" opacity="0.35" />
          <circle cx="0" cy="46" r="5" fill="#94a3b8" />
        </g>
      )}
      {k === "food" && (
        <g>
          <path d="M -46 8 A 46 46 0 0 0 46 8 Z" fill="#f97316" />
          <path d="M -46 2 C -46 -32, 46 -32, 46 2 Z" fill="#fde047" />
          <rect x="-50" y="-4" width="100" height="12" rx="6" fill="#22c55e" />
        </g>
      )}
      {k === "magnet" && (
        <g>
          <path d="M -38 -42 L -38 8 A 38 38 0 0 0 38 8 L 38 -42" fill="none" stroke="#ef4444" strokeWidth="22" strokeLinecap="butt" />
          <rect x="-49" y="-52" width="22" height="18" rx="4" fill="#cbd5e1" />
          <rect x="27" y="-52" width="22" height="18" rx="4" fill="#cbd5e1" />
        </g>
      )}
      {(k === "earth" ||
        ![
          "gravity",
          "rocket",
          "sun",
          "moon",
          "clock",
          "wifi",
          "lightning",
          "water",
          "brain",
          "heart",
          "sleep",
          "money",
          "car",
          "fire",
          "shield",
          "eye",
          "phone",
          "food",
          "magnet",
        ].includes(k)) && (
        <g>
          <circle cx="0" cy="0" r="52" fill="#1d85c7" />
          <rect x="-38" y="-26" width="42" height="16" rx="8" fill="#44bd32" />
          <rect x="-12" y="8" width="44" height="16" rx="8" fill="#44bd32" />
          <path d="M 0 -52 A 52 52 0 0 1 0 52 Z" fill="#040b24" opacity="0.28" />
        </g>
      )}
    </g>
  );
};

// =============================================================================
// 1. UNIVERSAL SCENE: WORLD RULE CHANGE (Kurzgesagt Earth + Dynamic Rule Swap)
// =============================================================================
export const DynamicWorldRuleScene: React.FC<{
  brandColor: string;
  sceneData?: DynamicSceneData;
  onScreenText?: string;
}> = ({ brandColor, sceneData, onScreenText }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: Math.max(frame - 6, 0), fps, config: { damping: 14, stiffness: 130 } });

  const beforeIcon = fitLabel(sceneData?.beforeIcon, "earth", 20);
  const afterIcon = fitLabel(sceneData?.afterIcon, "lightning", 20);
  const beforeLabel = fitLabel(sceneData?.beforeLabel, "NORMAL", 16).toUpperCase();
  const afterLabel = fitLabel(sceneData?.afterLabel, onScreenText || "ANOMALI!", 16).toUpperCase();
  const strikeBefore = sceneData?.strikeBefore !== false;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <SpaceStarfield bgColor="#040b24" />
      <KurzgesagtEarth cx={540} cy={800} r={255} clipId="dyn-world-earth" />

      <g transform={`translate(540, 1345) scale(${pop})`}>
        {/* Left Card: Normal / Lost */}
        <g transform="translate(-218, 0)">
          <rect x="-168" y="-122" width="336" height="244" rx="36" fill="#0f172a" stroke={strikeBefore ? "#ef4444" : "#38bdf8"} strokeWidth="5" />
          <KurzVectorIcon name={beforeIcon} cx={0} cy={-24} scale={0.95} accent="#38bdf8" />
          {strikeBefore && (
            <g opacity="0.9">
              <circle cx="0" cy="-24" r="72" fill="none" stroke="#ef4444" strokeWidth="9" />
              <line x1="-48" y1="-72" x2="48" y2="24" stroke="#ef4444" strokeWidth="10" strokeLinecap="round" />
            </g>
          )}
          <text x="0" y="92" textAnchor="middle" fill={strikeBefore ? "#fca5a5" : "#bae6fd"} fontSize="24" fontWeight="900" letterSpacing="1.5">
            {beforeLabel}
          </text>
        </g>

        {/* Transition Arrow */}
        <path d="M -26 0 L 22 0 M 6 -16 L 24 0 L 6 16" fill="none" stroke={brandColor} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />

        {/* Right Card: New Anomaly State */}
        <g transform="translate(218, 0)">
          <rect x="-168" y="-122" width="336" height="244" rx="36" fill="#0f172a" stroke={brandColor} strokeWidth="5" />
          <KurzVectorIcon name={afterIcon} cx={0} cy={-24} scale={0.95} accent={brandColor} />
          <text x="0" y="92" textAnchor="middle" fill={brandColor} fontSize="24" fontWeight="900" letterSpacing="1.5">
            {afterLabel}
          </text>
        </g>
      </g>
    </svg>
  );
};

// =============================================================================
// 2. UNIVERSAL SCENE: CITY PHYSICS & ENVIRONMENT (Zero-G, Blackout, Heatwave, Flood, Traffic)
// =============================================================================
export const DynamicCityPhysicsScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
  sceneData?: DynamicSceneData;
  onScreenText?: string;
  voiceover?: string;
}> = ({ brandColor, durationInFrames, sceneData, onScreenText, voiceover }) => {
  const frame = useCurrentFrame();
  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);

  const combinedText = `${onScreenText || ""} ${voiceover || ""}`.toLowerCase();
  const rawMood = typeof sceneData?.mood === "string" ? sceneData.mood.toLowerCase() : "";
  const mood =
    ["zero_gravity", "blackout", "heatwave", "flood", "traffic", "sunny"].includes(rawMood)
      ? rawMood
      : /gravitasi|melayang|terbang|nol g/.test(combinedText)
        ? "zero_gravity"
        : /listrik|internet|gelap|mati lampu|blackout|malam/.test(combinedText)
          ? "blackout"
          : /panas|matahari|suhu|api|terbakar|derajat/.test(combinedText)
            ? "heatwave"
            : /banjir|air|laut|tsunami|hujan|tenggelam/.test(combinedText)
              ? "flood"
              : "traffic";

  const hudBadge = fitLabel(
    sceneData?.hudBadge,
    mood === "zero_gravity"
      ? "0 GRAVITASI"
      : mood === "blackout"
        ? "POWER OFFLINE"
        : mood === "heatwave"
          ? "SUHU EKSTREM!"
          : mood === "flood"
            ? "AIR MELUAP!"
            : "DAMPAK KOTA",
    22,
  ).toUpperCase();

  const impactLabel = fitLabel(
    sceneData?.impactLabel,
    onScreenText || "KONDISI KACAU!",
    26,
  ).toUpperCase();

  // Dynamic Physics Transforms
  const isZeroG =
    mood === "zero_gravity" ||
    /melayang|0\s*gravitasi|tanpa gravitasi|nol gravitasi/.test(
      `${combinedText} ${impactLabel.toLowerCase()}`,
    );
  const isBlackout = mood === "blackout";
  const isHeatwave = mood === "heatwave";
  const isFlood = mood === "flood";

  const floatLift = isZeroG
    ? interpolate(progress, [0.1, 0.9], [0, -290], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 0;
  const floatTilt = isZeroG ? Math.sin(frame / 10) * 18 : 0;
  const carDriveX = isZeroG
    ? 440 + Math.sin(frame / 14) * 35
    : interpolate(progress, [0, 0.85], [140, 620], { extrapolateRight: "clamp" });
  const floodRise = isFlood
    ? interpolate(progress, [0.1, 0.85], [150, -45], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 300;
  const flickerOn = !isBlackout || (progress < 0.25 && frame % 6 < 3);

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="dynCitySky" x1="0" y1="0" x2="0" y2="1">
          {isBlackout ? (
            <>
              <stop offset="0%" stopColor="#020617" />
              <stop offset="100%" stopColor="#0f172a" />
            </>
          ) : isHeatwave ? (
            <>
              <stop offset="0%" stopColor="#7c2d12" />
              <stop offset="55%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#fde047" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="32%" stopColor="#1e3a8a" />
              <stop offset="72%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#fed7aa" />
            </>
          )}
        </linearGradient>
      </defs>

      <rect width="1080" height="1920" fill="url(#dynCitySky)" />

      {/* Heatwave Blazing Sun */}
      {isHeatwave && (
        <g transform="translate(830, 500)">
          <circle cx="0" cy="0" r={125 + Math.sin(frame / 6) * 12} fill="#fde047" opacity="0.28" />
          <circle cx="0" cy="0" r="82" fill="#fef08a" />
        </g>
      )}

      {/* Top HUD Badge */}
      <g transform="translate(540, 385)">
        <rect
          x="-210"
          y="-44"
          width="420"
          height="88"
          rx="44"
          fill="#0f172a"
          opacity="0.9"
          stroke={isBlackout || isHeatwave ? "#ef4444" : "#38bdf8"}
          strokeWidth="3.5"
        />
        <text x="0" y="13" textAnchor="middle" fill="#ffffff" fontSize="34" fontWeight="900" letterSpacing="2">
          {hudBadge}
        </text>
      </g>

      {/* City Skyline */}
      <g fill={isBlackout ? "#090d1a" : "#1e293b"} opacity={isBlackout ? 0.95 : 0.6}>
        <rect x="30" y="670" width="120" height="460" rx="8" />
        <rect x="175" y="590" width="140" height="540" rx="8" />
        <rect x="340" y="720" width="110" height="410" rx="8" />
        <rect x="475" y="620" width="150" height="510" rx="8" />
        <rect x="650" y="685" width="125" height="445" rx="8" />
        <rect x="805" y="565" width="150" height="565" rx="8" />
        <rect x="975" y="700" width="95" height="430" rx="8" />
      </g>

      {/* Lit Building Windows (Turn off during Blackout!) */}
      {flickerOn && (
        <g fill="#fde68a" opacity="0.52">
          {[200, 240, 280, 505, 545, 585, 835, 875, 915].map((bx) =>
            [650, 700, 750, 800].map((by) => (
              <rect key={`${bx}-${by}`} x={bx} y={by} width="18" height="24" rx="4" />
            )),
          )}
        </g>
      )}

      {/* Zero-Gravity Rising Arrows in Background */}
      {isZeroG && (
        <g opacity="0.55" stroke="#38bdf8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none">
          {[180, 420, 680, 900].map((ax, i) => {
            const ay = 1080 - ((frame * 6 + i * 110) % 440);
            return (
              <g key={i} transform={`translate(${ax}, ${ay})`}>
                <line x1="0" y1="44" x2="0" y2="0" />
                <polyline points="-16,18 0,0 16,18" />
              </g>
            );
          })}
        </g>
      )}

      {/* Roadside Trees */}
      {[120, 390, 730].map((tx, idx) => (
        <g key={idx} transform={`translate(${tx}, ${1015 + (isZeroG ? floatLift * 0.45 : 0)}) rotate(${isZeroG ? (idx - 1) * 14 : 0})`}>
          <rect x="-10" y="10" width="20" height="105" rx="6" fill="#475569" />
          <circle cx="0" cy="-15" r="60" fill={isBlackout ? "#064e3b" : "#15803d"} />
          <circle cx="-16" cy="-22" r="44" fill={isBlackout ? "#065f46" : "#22c55e"} />
        </g>
      ))}

      {/* Sidewalk + Road */}
      <rect x="0" y="1105" width="1080" height="58" fill={isBlackout ? "#1e293b" : "#cbd5e1"} />
      <rect x="0" y="1163" width="1080" height="757" fill="#1e293b" />
      <rect x="0" y="1163" width="1080" height="14" fill="#334155" />

      {/* Sleek Modern Yellow Car (Drives normally, or FLOATS in Zero-G, or bobs in Flood!) */}
      <g
        transform={`translate(${carDriveX}, ${
          1215 + floatLift + (isFlood ? Math.sin(frame / 6) * 14 + Math.min(floodRise, 0) : 0)
        }) rotate(${floatTilt + (isFlood ? Math.sin(frame / 8) * 6 : 0)})`}
      >
        {!isZeroG && <ellipse cx="0" cy="84" rx="165" ry="18" fill="#020617" opacity="0.5" />}
        <path
          d="M -165 44 L -158 -6 C -152 -24, -126 -36, -96 -42 L -42 -96 C -24 -112, 10 -116, 56 -112 C 96 -108, 124 -80, 144 -34 L 172 -22 C 186 -16, 192 2, 190 28 L 186 48 C 184 58, 174 62, 158 62 L -148 62 C -162 62, -168 54, -165 44 Z"
          fill={brandColor}
        />
        <path d="M -82 -34 L -36 -86 C -20 -100, 8 -102, 50 -98 C 82 -95, 104 -74, 120 -34 Z" fill="#0f172a" />
        <circle cx="10" cy="-64" r="18" fill="#38bdf8" />
        <rect x="172" y="-6" width="18" height="22" rx="6" fill="#fef9c3" />
        {isBlackout && (
          <polygon points="190,4 420,-42 420,56" fill="#fef08a" opacity="0.22" />
        )}
        {[-95, 102].map((wx) => (
          <g key={wx} transform={`translate(${wx}, 60)`}>
            <circle cx="0" cy="0" r="38" fill="#0f172a" />
            <circle cx="0" cy="0" r="21" fill="#94a3b8" />
          </g>
        ))}
      </g>

      {/* Human Silhouette (Stands or floats in Zero-G!) */}
      <g
        transform={`translate(865, ${1145 + floatLift * 0.88}) rotate(${isZeroG ? -floatTilt * 1.1 : 0})`}
      >
        <rect x="-18" y="42" width="14" height="72" rx="7" fill="#1e3a8a" />
        <rect x="4" y="42" width="14" height="72" rx="7" fill="#1e3a8a" />
        <rect x="-24" y="-28" width="48" height="78" rx="18" fill="#fb923c" />
        <circle cx="0" cy="-54" r="24" fill="#fdba74" />
        <path d="M -24 -58 C -22 -84, 22 -84, 24 -58 Z" fill="#1e293b" />
      </g>

      {/* Rising Flood Water Overlay */}
      {isFlood && (
        <g transform={`translate(0, ${1260 + floodRise})`} opacity="0.82">
          <path
            d={`M -60 20 Q 120 ${-25 + Math.sin(frame / 5) * 18} 300 20 T 660 20 T 1020 20 T 1200 20 L 1200 700 L -60 700 Z`}
            fill="#0284c7"
          />
          <path
            d={`M -60 55 Q 150 ${10 + Math.cos(frame / 6) * 16} 360 55 T 780 55 T 1200 55 L 1200 700 L -60 700 Z`}
            fill="#0369a1"
            opacity="0.85"
          />
        </g>
      )}

      {/* Heatwave Shimmering Lines */}
      {isHeatwave && (
        <g stroke="#fde047" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.55">
          {[220, 540, 860].map((hx, idx) => {
            const hy = 1120 - ((frame * 4 + idx * 90) % 240);
            return <path key={idx} d={`M ${hx} ${hy} Q ${hx + 18} ${hy - 30} ${hx} ${hy - 60} Q ${hx - 18} ${hy - 90} ${hx} ${hy - 120}`} />;
          })}
        </g>
      )}

      {/* Bottom Impact Pill */}
      <g transform="translate(540, 1485)">
        <rect x="-320" y="-42" width="640" height="84" rx="42" fill="#450a0a" stroke="#fb7185" strokeWidth="4" />
        <text x="0" y="13" textAnchor="middle" fill="#ffffff" fontSize="32" fontWeight="900" letterSpacing="1.5">
          {impactLabel}
        </text>
      </g>
    </svg>
  );
};

// =============================================================================
// 3. UNIVERSAL SCENE: HUMAN ANATOMY SCAN (Brain, Heart, Lungs, Hand vs Foot, Full Body)
// =============================================================================
export const DynamicHumanAnatomyScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
  sceneData?: DynamicSceneData;
  onScreenText?: string;
}> = ({ brandColor, durationInFrames, sceneData, onScreenText }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  const targetPart = fitLabel(sceneData?.targetPart, "brain", 20).toLowerCase();
  const cardATitle = fitLabel(sceneData?.cardATitle, "KONDISI NORMAL", 20).toUpperCase();
  const cardAValue = fitLabel(sceneData?.cardAValue, "STABIL ✓", 18);
  const cardASub = fitLabel(sceneData?.cardASub, "Respon tubuh optimal", 30);
  const cardAPct = clampNum(sceneData?.cardAPct, 45, 10, 100);

  const cardBTitle = fitLabel(sceneData?.cardBTitle, onScreenText || "SAAT ANOMALI", 20).toUpperCase();
  const cardBValue = fitLabel(sceneData?.cardBValue, "TERGANGGU!", 18);
  const cardBSub = fitLabel(sceneData?.cardBSub, "Efek langsung ke tubuh", 30);
  const cardBPct = clampNum(sceneData?.cardBPct, 92, 10, 100);

  const pulse = 1 + Math.sin(frame / 5) * 0.14;
  const barFill = interpolate(progress, [0.1, 0.72], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="dynMedBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#041826" />
          <stop offset="50%" stopColor="#08283d" />
          <stop offset="100%" stopColor="#041524" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#dynMedBg)" />

      <g opacity="0.22">
        <circle cx="300" cy="780" r="350" fill="none" stroke="#22d3ee" strokeWidth="2" />
        <circle cx="300" cy="780" r="235" fill="none" stroke="#22d3ee" strokeWidth="2" strokeDasharray="12 10" />
      </g>

      {/* Clean Anatomical Human Silhouette */}
      <g opacity={enter}>
        <circle cx="300" cy="535" r="76" fill="#163b57" />
        <rect x="278" y="602" width="44" height="44" rx="16" fill="#163b57" />
        <path d="M 190 662 C 190 634, 410 634, 410 662 L 385 955 C 382 985, 218 985, 215 955 Z" fill="#163b57" />
        <path d="M 192 666 C 170 672, 160 698, 160 735 L 154 935 C 154 958, 194 958, 196 935 L 208 725 Z" fill="#163b57" />
        <path d="M 408 666 C 430 672, 440 698, 440 735 L 446 935 C 446 958, 406 958, 404 935 L 392 725 Z" fill="#163b57" />
        <path d="M 218 955 L 288 955 L 278 1420 C 276 1445, 224 1445, 222 1420 Z" fill="#163b57" />
        <path d="M 312 955 L 382 955 L 372 1420 C 370 1445, 318 1445, 316 1420 Z" fill="#163b57" />
        <path d="M 222 1412 L 278 1412 L 278 1446 L 195 1446 C 188 1432, 202 1416, 222 1412 Z" fill="#1e4d70" />
        <path d="M 316 1412 L 372 1412 C 392 1416, 406 1432, 399 1446 L 316 1446 Z" fill="#1e4d70" />

        {/* Glowing Targeted Organ Highlight */}
        {(targetPart === "brain" || targetPart === "full_body" || targetPart === "hand_vs_foot") && (
          <g transform={`translate(300, 526) scale(${pulse})`}>
            <circle cx="0" cy="0" r="64" fill="#fb7185" opacity="0.25" />
            <path d="M -40 4 C -44 -30, -8 -40, 0 -26 C 8 -40, 44 -30, 40 4 C 42 26, 16 36, 0 24 C -16 36, -42 26, -40 4 Z" fill="#fb7185" />
          </g>
        )}
        {(targetPart === "heart" || targetPart === "full_body") && (
          <g transform={`translate(320, 745) scale(${pulse})`}>
            <circle cx="0" cy="0" r="56" fill="#ef4444" opacity="0.28" />
            <path d="M 0 32 C -34 10, -36 -26, -14 -30 C -4 -32, 0 -22, 0 -18 C 0 -22, 4 -32, 14 -30 C 36 -26, 34 10, 0 32 Z" fill="#ef4444" />
          </g>
        )}
        {targetPart === "lungs" && (
          <g transform={`translate(300, 755) scale(${0.94 + Math.sin(frame / 10) * 0.08})`}>
            <ellipse cx="-44" cy="0" rx="34" ry="62" fill="#38bdf8" opacity="0.85" />
            <ellipse cx="44" cy="0" rx="34" ry="62" fill="#0ea5e9" opacity="0.85" />
          </g>
        )}
        {/* Vertical nerve line */}
        <line x1="300" y1="560" x2="300" y2="1280" stroke="#2dd4bf" strokeWidth="7" strokeDasharray="14 12" opacity="0.55" />
        <circle cx="300" cy={560 + ((frame * 12) % 720)} r="13" fill={brandColor} />
      </g>

      {/* Right-Side Dynamic Metric Cards */}
      <g transform="translate(770, 780)">
        <g transform="translate(0, -105)">
          <rect x="-220" y="-100" width="440" height="205" rx="30" fill="#0b2236" stroke="#2dd4bf" strokeWidth="4.5" />
          <text x="-182" y="-44" fill="#5eead4" fontSize="22" fontWeight="900" letterSpacing="1.8">
            {cardATitle}
          </text>
          <text x="-182" y="16" fill="#ffffff" fontSize="42" fontWeight="900">
            {cardAValue}
          </text>
          <rect x="-182" y="44" width="364" height="18" rx="9" fill="#163b57" />
          <rect x="-182" y="44" width={364 * (cardAPct / 100) * barFill} height="18" rx="9" fill="#2dd4bf" />
          <text x="-182" y="84" fill="#94a3b8" fontSize="19" fontWeight="700">
            {cardASub}
          </text>
        </g>

        <g transform="translate(0, 175)">
          <rect x="-220" y="-100" width="440" height="205" rx="30" fill="#241026" stroke="#fb7185" strokeWidth="4.5" />
          <text x="-182" y="-44" fill="#fda4af" fontSize="22" fontWeight="900" letterSpacing="1.8">
            {cardBTitle}
          </text>
          <text x="-182" y="16" fill={brandColor} fontSize="42" fontWeight="900">
            {cardBValue}
          </text>
          <rect x="-182" y="44" width="364" height="18" rx="9" fill="#3b1636" />
          <rect x="-182" y="44" width={364 * (cardBPct / 100) * barFill} height="18" rx="9" fill="#fb7185" />
          <text x="-182" y="84" fill="#fbcfe8" fontSize="19" fontWeight="700">
            {cardBSub}
          </text>
        </g>
      </g>
    </svg>
  );
};

// =============================================================================
// 4. UNIVERSAL SCENE: BLUEPRINT MECHANISM & SYSTEM REDESIGN
// =============================================================================
export const DynamicBlueprintMechanismScene: React.FC<{
  brandColor: string;
  sceneData?: DynamicSceneData;
  onScreenText?: string;
}> = ({ brandColor, sceneData, onScreenText }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  const headerLabel = fitLabel(sceneData?.headerLabel, "BLUEPRINT MEKANISME · SKALA 1:1", 34).toUpperCase();
  const leftIcon = fitLabel(sceneData?.leftIcon, "lightning", 20);
  const leftTitle = fitLabel(sceneData?.leftTitle, "TAHAP AWAL", 18).toUpperCase();
  const leftValue = fitLabel(sceneData?.leftValue, "SISTEM BERUBAH", 20);
  const leftSub = fitLabel(sceneData?.leftSub, "Pemicu utama anomali", 28);

  const rightIcon = fitLabel(sceneData?.rightIcon, "shield", 20);
  const rightTitle = fitLabel(sceneData?.rightTitle, "DAMPAK SISTEM", 18).toUpperCase();
  const rightValue = fitLabel(sceneData?.rightValue, onScreenText || "ADAPTASI TOTAL", 20);
  const rightSub = fitLabel(sceneData?.rightSub, "Konsekuensi langsung", 28);

  const dashOffset = -(frame * 3);

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="dynBpBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#09152b" />
          <stop offset="100%" stopColor="#0f2547" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#dynBpBg)" />
      <g stroke="#38bdf8" strokeWidth="1" opacity="0.13">
        {Array.from({ length: 13 }).map((_, i) => (
          <line key={`v-${i}`} x1={i * 90} y1="0" x2={i * 90} y2="1920" />
        ))}
        {Array.from({ length: 22 }).map((_, i) => (
          <line key={`h-${i}`} x1="0" y1={i * 90} x2="1080" y2={i * 90} />
        ))}
      </g>

      <text x="540" y="380" textAnchor="middle" fill="#7dd3fc" fontSize="24" fontWeight="800" letterSpacing="4">
        {headerLabel}
      </text>

      {/* Animated Schematic Mechanism Flow Diagram */}
      <g transform={`translate(540, 815) scale(${0.92 + enter * 0.08})`}>
        {/* Blueprint Schematic Outer Frame */}
        <rect x="-435" y="-265" width="870" height="530" rx="44" fill="#0b1d3a" stroke="#38bdf8" strokeWidth="4" opacity="0.92" />

        {/* Left Node */}
        <g transform="translate(-235, 0)">
          <circle cx="0" cy="-24" r="105" fill="#132d56" stroke="#38bdf8" strokeWidth="5" />
          <KurzVectorIcon name={leftIcon} cx={0} cy={-24} scale={1.08} accent="#38bdf8" />
          <text x="0" y="130" textAnchor="middle" fill="#7dd3fc" fontSize="24" fontWeight="900">
            {leftTitle}
          </text>
        </g>

        {/* Animated Flow Pipe Between Nodes */}
        <line
          x1="-115"
          y1="-24"
          x2="115"
          y2="-24"
          stroke={brandColor}
          strokeWidth="10"
          strokeDasharray="18 14"
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
        <polyline points="88,-44 118,-24 88,-4" fill="none" stroke={brandColor} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />

        {/* Right Node */}
        <g transform="translate(235, 0)">
          <circle cx="0" cy="-24" r="105" fill="#132d56" stroke={brandColor} strokeWidth="5" />
          <KurzVectorIcon name={rightIcon} cx={0} cy={-24} scale={1.08} accent={brandColor} />
          <text x="0" y="130" textAnchor="middle" fill={brandColor} fontSize="24" fontWeight="900">
            {rightTitle}
          </text>
        </g>
      </g>

      {/* Technical Callout Cards Below */}
      <g transform="translate(540, 1320)" opacity={enter}>
        <g transform="translate(-235, 0)">
          <rect x="-200" y="-92" width="400" height="184" rx="30" fill="#0f172a" stroke="#38bdf8" strokeWidth="4" />
          <text x="0" y="-32" textAnchor="middle" fill="#38bdf8" fontSize="22" fontWeight="900" letterSpacing="1.8">
            {leftTitle}
          </text>
          <text x="0" y="16" textAnchor="middle" fill="#ffffff" fontSize="27" fontWeight="800">
            {leftValue}
          </text>
          <text x="0" y="56" textAnchor="middle" fill="#94a3b8" fontSize="20" fontWeight="600">
            {leftSub}
          </text>
        </g>

        <g transform="translate(235, 0)">
          <rect x="-200" y="-92" width="400" height="184" rx="30" fill="#0f172a" stroke={brandColor} strokeWidth="4" />
          <text x="0" y="-32" textAnchor="middle" fill={brandColor} fontSize="22" fontWeight="900" letterSpacing="1.8">
            {rightTitle}
          </text>
          <text x="0" y="16" textAnchor="middle" fill="#ffffff" fontSize="27" fontWeight="800">
            {rightValue}
          </text>
          <text x="0" y="56" textAnchor="middle" fill="#94a3b8" fontSize="20" fontWeight="600">
            {rightSub}
          </text>
        </g>
      </g>
    </svg>
  );
};

// =============================================================================
// 5. UNIVERSAL SCENE: KURZGESAGT ANIMATED FACT & DATA BAR CHART
// =============================================================================
export const DynamicFactDataChartScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
  sceneData?: DynamicSceneData;
  onScreenText?: string;
}> = ({ brandColor, durationInFrames, sceneData, onScreenText }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);
  const grow = interpolate(progress, [0.08, 0.55], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const chartTitle = fitLabel(sceneData?.chartTitle, onScreenText || "DATA & FAKTA NYATA", 30).toUpperCase();
  const footnote = fitLabel(sceneData?.footnote, "Berdasarkan kalkulasi sains & fisika nyata", 44);

  const rawItems = Array.isArray(sceneData?.items) ? sceneData.items : [];
  const items =
    rawItems.length >= 2
      ? rawItems.slice(0, 3).map((item, idx) => {
          const rec = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
          const tone = String(rec.tone || (idx === 0 ? "cyan" : idx === 1 ? "coral" : "yellow"));
          const color =
            tone === "coral" || tone === "red"
              ? "#fb7185"
              : tone === "yellow" || tone === "amber"
                ? brandColor
                : tone === "green"
                  ? "#4ade80"
                  : "#38bdf8";
          return {
            label: fitLabel(rec.label, `Faktor ${idx + 1}`, 24),
            value: fitLabel(rec.value, `${30 + idx * 30}%`, 16),
            pct: clampNum(rec.pct, 35 + idx * 28, 12, 100),
            color,
          };
        })
      : [
          { label: "Kondisi Normal", value: "100%", pct: 45, color: "#38bdf8" },
          { label: "Dampak Awal", value: "2.5×", pct: 78, color: "#fb7185" },
          { label: "Kondisi Puncak", value: "EKSTREM", pct: 96, color: brandColor },
        ];

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="dynChartBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#071329" />
          <stop offset="100%" stopColor="#0e1f45" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#dynChartBg)" />

      {/* Concentric subtle halo */}
      <circle cx="540" cy="900" r="460" fill="#172b5e" opacity="0.25" />

      <g transform="translate(540, 880)">
        <rect x="-440" y="-410" width="880" height="820" rx="48" fill="#0b1736" stroke="#1e3a6e" strokeWidth="4" />
        <text x="0" y="-325" textAnchor="middle" fill="#93c5fd" fontSize="26" fontWeight="900" letterSpacing="3">
          {chartTitle}
        </text>

        {items.map((item, idx) => {
          const y = -180 + idx * 195;
          const cardPop = spring({
            frame: Math.max(frame - idx * 7, 0),
            fps,
            config: { damping: 14, stiffness: 130 },
          });
          return (
            <g key={idx} transform={`translate(0, ${y}) scale(${0.95 + cardPop * 0.05})`} opacity={cardPop}>
              <text x="-365" y="-22" fill="#e2e8f0" fontSize="30" fontWeight="800">
                {item.label}
              </text>
              <text x="365" y="-22" textAnchor="end" fill={item.color} fontSize="34" fontWeight="900">
                {item.value}
              </text>
              {/* Bar Track */}
              <rect x="-365" y="6" width="730" height="44" rx="22" fill="#172554" />
              {/* Animated Bar Fill */}
              <rect
                x="-365"
                y="6"
                width={Math.max(44, 730 * (item.pct / 100) * grow)}
                height="44"
                rx="22"
                fill={item.color}
              />
            </g>
          );
        })}

        {/* Footnote Pill */}
        <rect x="-365" y="310" width="730" height="62" rx="31" fill="#132248" />
        <text x="0" y="350" textAnchor="middle" fill="#bae6fd" fontSize="22" fontWeight="700">
          {footnote}
        </text>
      </g>
    </svg>
  );
};

// =============================================================================
// 6. UNIVERSAL SCENE: VERSUS COMPARISON (Side-by-Side A vs B Cards)
// =============================================================================
export const DynamicVersusComparisonScene: React.FC<{
  brandColor: string;
  sceneData?: DynamicSceneData;
}> = ({ brandColor, sceneData }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  const headerLabel = fitLabel(sceneData?.headerLabel, "PERBANDINGAN FAKTA", 28).toUpperCase();
  const leftIcon = fitLabel(sceneData?.leftIcon, "shield", 20);
  const leftTitle = fitLabel(sceneData?.leftTitle, "KONDISI NORMAL", 16).toUpperCase();
  const leftBadge = fitLabel(sceneData?.leftBadge, "STABIL ✓", 16).toUpperCase();
  const leftSub = fitLabel(sceneData?.leftSub, "Terjaga otomatis", 24);

  const rightIcon = fitLabel(sceneData?.rightIcon, "fire", 20);
  const rightTitle = fitLabel(sceneData?.rightTitle, "SAAT ANOMALI", 16).toUpperCase();
  const rightBadge = fitLabel(sceneData?.rightBadge, "BERUBAH TOTAL", 16).toUpperCase();
  const rightSub = fitLabel(sceneData?.rightSub, "Dampak langsung", 24);

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <SpaceStarfield bgColor="#040b24" />
      <g opacity={enter}>
        <text x="540" y="450" textAnchor="middle" fill="#93c5fd" fontSize="26" fontWeight="800" letterSpacing="4">
          {headerLabel}
        </text>

        {/* Left Card */}
        <g transform="translate(295, 920)">
          <rect x="-210" y="-340" width="420" height="680" rx="44" fill="#0d1d42" stroke="#2dd4bf" strokeWidth="5" />
          <circle cx="0" cy="-95" r="126" fill="none" stroke="#2dd4bf" strokeWidth="3" opacity="0.25" />
          <circle cx="0" cy="-95" r="88" fill="none" stroke="#2dd4bf" strokeWidth="3" strokeDasharray="8 8" opacity="0.55" />
          <KurzVectorIcon name={leftIcon} cx={0} cy={-95} scale={1.35} accent="#2dd4bf" />
          <text x="0" y="128" textAnchor="middle" fill="#5eead4" fontSize="30" fontWeight="900">
            {leftTitle}
          </text>
          <rect x="-155" y="160" width="310" height="54" rx="27" fill="#134e4a" />
          <text x="0" y="196" textAnchor="middle" fill="#99f6e4" fontSize="22" fontWeight="900">
            {leftBadge}
          </text>
          <text x="0" y="262" textAnchor="middle" fill="#cbd5e1" fontSize="22" fontWeight="600">
            {leftSub}
          </text>
        </g>

        {/* Right Card */}
        <g transform="translate(785, 920)">
          <rect x="-210" y="-340" width="420" height="680" rx="44" fill="#0d1d42" stroke={brandColor} strokeWidth="5" />
          <circle cx="0" cy="-95" r="126" fill="none" stroke={brandColor} strokeWidth="3" opacity="0.25" />
          <circle cx="0" cy="-95" r="88" fill="none" stroke={brandColor} strokeWidth="3" strokeDasharray="8 8" opacity="0.55" />
          <KurzVectorIcon name={rightIcon} cx={0} cy={-95} scale={1.35} accent={brandColor} />
          <text x="0" y="128" textAnchor="middle" fill={brandColor} fontSize="30" fontWeight="900">
            {rightTitle}
          </text>
          <rect x="-155" y="160" width="310" height="54" rx="27" fill="#422006" />
          <text x="0" y="196" textAnchor="middle" fill={brandColor} fontSize="22" fontWeight="900">
            {rightBadge}
          </text>
          <text x="0" y="262" textAnchor="middle" fill="#cbd5e1" fontSize="22" fontWeight="600">
            {rightSub}
          </text>
        </g>
      </g>
    </svg>
  );
};

// =============================================================================
// 7. UNIVERSAL SCENE: ICONIC KURZGESAGT EARTH OUTRO + DYNAMIC CTA
// =============================================================================
export const DynamicCosmicOutroScene: React.FC<{
  brandColor: string;
  sceneData?: DynamicSceneData;
}> = ({ brandColor, sceneData }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const ctaBounce = Math.sin(frame / 7) * 8;
  const ctaText = fitLabel(sceneData?.ctaText, "TULIS ANOMALI NEXT DI KOMEN ↓", 32).toUpperCase();

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <SpaceStarfield bgColor="#040b24" />
      <g opacity={enter}>
        <KurzgesagtEarth cx={540} cy={835} r={260} clipId="dyn-outro-earth" />
        <g transform={`translate(540, ${1355 + ctaBounce})`}>
          <rect x="-370" y="-54" width="740" height="108" rx="54" fill="#0f1d45" stroke={brandColor} strokeWidth="5" />
          <text x="0" y="12" textAnchor="middle" fill="#ffffff" fontSize="30" fontWeight="900" letterSpacing="1.2">
            {ctaText}
          </text>
        </g>
      </g>
    </svg>
  );
};
