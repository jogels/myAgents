import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  DynamicBlueprintMechanismScene,
  DynamicCityPhysicsScene,
  DynamicCosmicOutroScene,
  DynamicFactDataChartScene,
  DynamicHumanAnatomyScene,
  DynamicVersusComparisonScene,
  DynamicWorldRuleScene,
  type DynamicSceneData,
} from "./DynamicKurzgesagtScenes";

export type KurzSceneType =
  // 7 Universal Dynamic Kurzgesagt Scenes (auto-adapt to ANY topic prompt!)
  | "world_rule_change"
  | "city_physics_scene"
  | "human_anatomy_scan"
  | "blueprint_mechanism"
  | "fact_data_chart"
  | "versus_comparison"
  | "cosmic_earth_outro"
  // 5 Bespoke Car-Driving Anomaly Scenes (preserved for existing job)
  | "anomaly_world_zoom"
  | "anomaly_car_blueprint"
  | "anomaly_nerve_race"
  | "anomaly_braking_street"
  | "anomaly_outro_hands"
  // Legacy aliases kept for backwards compatibility
  | "cartoon_drive_feet"
  | "cartoon_upside_car"
  | "cartoon_brain_nerve"
  | "cartoon_buff_legs"
  | "cartoon_outro_cta";

const UNIVERSAL_SCENE_TYPES = new Set<KurzSceneType>([
  "world_rule_change",
  "city_physics_scene",
  "human_anatomy_scan",
  "blueprint_mechanism",
  "fact_data_chart",
  "versus_comparison",
  "cosmic_earth_outro",
]);

const BESPOKE_CAR_TYPES = new Set<KurzSceneType>([
  "anomaly_world_zoom",
  "anomaly_car_blueprint",
  "anomaly_nerve_race",
  "anomaly_braking_street",
  "anomaly_outro_hands",
]);

export function detectKurzScene(
  explicitType: string | undefined,
  text: string,
  sceneIndex: number,
  totalScenes: number,
): KurzSceneType {
  if (explicitType && UNIVERSAL_SCENE_TYPES.has(explicitType as KurzSceneType)) {
    return explicitType as KurzSceneType;
  }
  if (explicitType && BESPOKE_CAR_TYPES.has(explicitType as KurzSceneType)) {
    return explicitType as KurzSceneType;
  }

  // Legacy aliases
  if (explicitType === "cartoon_drive_feet") return "anomaly_world_zoom";
  if (explicitType === "cartoon_upside_car") return "anomaly_car_blueprint";
  if (explicitType === "cartoon_brain_nerve") return "anomaly_nerve_race";
  if (explicitType === "cartoon_buff_legs") return "anomaly_braking_street";
  if (explicitType === "cartoon_outro_cta") return "anomaly_outro_hands";

  // Smart universal auto-routing for ANY new topic (never defaults unrelated topics to car scenes!)
  const t = text.toLowerCase();
  if (sceneIndex === totalScenes - 1 || /komen|subscribe|tulis di komen/.test(t)) {
    return "cosmic_earth_outro";
  }
  if (sceneIndex === 0) return "world_rule_change";
  if (/otak|jantung|paru|saraf|tubuh|tidur|hormon|darah|biologi|medis|mata/.test(t)) {
    return "human_anatomy_scan";
  }
  if (/gravitasi|melayang|kota|listrik|blackout|internet|banjir|panas|suhu|lampu merah|jalan/.test(t)) {
    return "city_physics_scene";
  }
  if (/persen|%|juta|miliar|kilometer|meter|detik|jam|rekor|data|statistik|fakta/.test(t)) {
    return "fact_data_chart";
  }
  if (/sistem|mesin|pabrik|desain|teknologi|ekonomi|cara kerja|mekanisme/.test(t)) {
    return "blueprint_mechanism";
  }
  if (/banding|vs|sedangkan|sebaliknya|evolusi|beda/.test(t)) {
    return "versus_comparison";
  }
  const cycle: KurzSceneType[] = [
    "world_rule_change",
    "city_physics_scene",
    "human_anatomy_scan",
    "fact_data_chart",
    "versus_comparison",
  ];
  return cycle[sceneIndex % cycle.length];
}

// =============================================================================
// SHARED STUDIO-GRADE KURZGESAGT / TED-ED VECTOR COMPONENTS
// Zero random birds · Zero crude primitives · Real Bezier curves & gradients
// =============================================================================

/** Subtle cosmic starfield — used ONLY when actually showing Earth in space */
const SpaceStarfield: React.FC<{ bgColor?: string }> = ({ bgColor = "#040b24" }) => {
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

/** Iconic Kurzgesagt Earth matching the user's uploaded reference aesthetic */
const KurzgesagtEarth: React.FC<{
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
      {/* Concentric atmospheric halo rings */}
      <circle cx={cx} cy={cy} r={r * 2.15} fill="#0a1c54" opacity="0.34" />
      <circle cx={cx} cy={cy} r={r * 1.72} fill="#0e2a78" opacity="0.44" />
      <circle cx={cx} cy={cy} r={r * 1.34} fill="#143b9e" opacity="0.58" />

      {/* Ocean sphere */}
      <circle cx={cx} cy={cy} r={r} fill="#1d85c7" />

      {/* Scrolling rounded Kurzgesagt pill continents & clouds */}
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
        {/* Crisp split night-side shadow matching reference */}
        <rect x={cx} y={cy - r} width={r} height={r * 2} fill="#040b24" opacity="0.34" />
      </g>
    </g>
  );
};

/** Clean Modern Automotive Steering Wheel with realistic sculpted spokes & shading */
const ModernSteeringWheel: React.FC<{
  cx: number;
  cy: number;
  r: number;
  rotation: number;
  accentColor: string;
}> = ({ cx, cy, r, rotation, accentColor }) => (
  <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`}>
    {/* Subtle drop shadow behind wheel */}
    <circle cx="0" cy={r * 0.05} r={r} fill="none" stroke="#020617" strokeWidth={r * 0.18} opacity="0.35" />
    {/* Lower vertical spoke */}
    <path
      d={`M ${-r * 0.11} ${r * 0.12} L ${r * 0.11} ${r * 0.12} L ${r * 0.07} ${r * 0.88} L ${-r * 0.07} ${r * 0.88} Z`}
      fill="#334155"
    />
    {/* Horizontal sculpted spokes */}
    <path
      d={`M ${-r * 0.88} ${-r * 0.08} Q 0 ${-r * 0.14} ${r * 0.88} ${-r * 0.08} L ${r * 0.86} ${r * 0.11} Q 0 ${r * 0.05} ${-r * 0.86} ${r * 0.11} Z`}
      fill="#475569"
    />
    {/* Metallic spoke highlights */}
    <rect x={-r * 0.68} y={-r * 0.03} width={r * 0.34} height={r * 0.06} rx={r * 0.03} fill="#94a3b8" opacity="0.55" />
    <rect x={r * 0.34} y={-r * 0.03} width={r * 0.34} height={r * 0.06} rx={r * 0.03} fill="#94a3b8" opacity="0.55" />

    {/* Outer wheel rim */}
    <circle cx="0" cy="0" r={r * 0.9} fill="none" stroke="#1e293b" strokeWidth={r * 0.19} />
    <circle cx="0" cy="0" r={r * 0.92} fill="none" stroke="#334155" strokeWidth={r * 0.05} opacity="0.7" />
    {/* Top center sport marker */}
    <rect
      x={-r * 0.055}
      y={-r * 1.0}
      width={r * 0.11}
      height={r * 0.19}
      rx={r * 0.03}
      fill={accentColor}
    />

    {/* Center airbag hub */}
    <path
      d={`M ${-r * 0.29} ${-r * 0.12} C ${-r * 0.29} ${-r * 0.32} ${r * 0.29} ${-r * 0.32} ${r * 0.29} ${-r * 0.12} C ${r * 0.29} ${r * 0.2} ${r * 0.16} ${r * 0.3} 0 ${r * 0.3} C ${-r * 0.16} ${r * 0.3} ${-r * 0.29} ${r * 0.2} ${-r * 0.29} ${-r * 0.12} Z`}
      fill="#1e293b"
    />
    <circle cx="0" cy={r * 0.01} r={r * 0.14} fill="#334155" />
    <circle cx="0" cy={r * 0.01} r={r * 0.08} fill={accentColor} />
  </g>
);

/**
 * Realistic Stylized Flat-Vector Human Leg + Sneaker (POV seated driver view)
 * Uses smooth anatomical Bezier curves: tapered denim jeans, ribbed sock cuff,
 * contoured modern sneaker (outsole, toe cap, vamp, laces, tongue, shading).
 * Looks 100% unmistakably like a real human leg & foot — zero awkward circles!
 */
const StyledHumanDriverLeg: React.FC<{
  x: number;
  y: number;
  rotate: number;
  flipX?: boolean;
  scale?: number;
}> = ({ x, y, rotate, flipX = false, scale = 1 }) => (
  <g transform={`translate(${x}, ${y}) rotate(${rotate}) scale(${flipX ? -scale : scale}, ${scale})`}>
    {/* Tapered Indigo Denim Jeans Leg coming up from driver's seat */}
    <path
      d="M -66 430 L -46 115 C -44 98 44 98 46 115 L 74 430 Z"
      fill="#1e3a8a"
    />
    {/* Directional jeans highlight on left half */}
    <path
      d="M -66 430 L -46 115 C -45 104 -4 102 0 102 L 0 430 Z"
      fill="#2563eb"
      opacity="0.45"
    />
    {/* Rolled Denim Cuff */}
    <path
      d="M -52 135 C -52 118 52 118 52 135 L 55 170 C 55 182 -55 182 -55 170 Z"
      fill="#3b82f6"
    />
    <path
      d="M -52 152 C -20 158 20 158 53 152"
      fill="none"
      stroke="#1d4ed8"
      strokeWidth="4"
      opacity="0.6"
    />

    {/* Slim Ankle / White Crew Sock */}
    <path
      d="M -34 122 L -31 55 C -30 46 30 46 31 55 L 34 122 C 12 128 -12 128 -34 122 Z"
      fill="#f1f5f9"
    />
    {/* Subtle sport stripes on sock */}
    <rect x="-32" y="84" width="64" height="7" rx="3.5" fill="#ef4444" opacity="0.85" />
    <rect x="-32" y="96" width="64" height="5" rx="2.5" fill="#0ea5e9" opacity="0.85" />

    {/* Contoured Modern Flat-Vector Sneaker gripping the Steering Wheel */}
    {/* Outer white rubber midsole silhouette (anatomical curved shoe shape: fuller on big-toe inner side) */}
    <path
      d="M -42 54
         C -48 16, -49 -56, -42 -118
         C -37 -162, -16 -184, 14 -182
         C 42 -180, 56 -148, 54 -96
         C 52 -42, 46 18, 40 54
         C 36 74, -36 74, -42 54 Z"
      fill="#f8fafc"
    />
    {/* Inner Sneaker Upper (Teal/Coral modern colorway) */}
    <path
      d="M -34 46
         C -39 10, -40 -54, -34 -112
         C -30 -150, -12 -170, 12 -168
         C 34 -166, 46 -138, 44 -90
         C 42 -40, 38 14, 32 46
         C 28 62, -28 62, -34 46 Z"
      fill="#0ea5e9"
    />
    {/* Right-side shading split on sneaker upper */}
    <path
      d="M 4 -168
         C 32 -166, 46 -138, 44 -90
         C 42 -40, 38 14, 32 46
         C 28 58, 14 61, 4 61 Z"
      fill="#0284c7"
      opacity="0.72"
    />
    {/* Sculpted White Toe Box Cap */}
    <path
      d="M -32 -108
         C -28 -148, -12 -169, 12 -167
         C 34 -165, 44 -140, 42 -106
         C 20 -116, -10 -116, -32 -108 Z"
      fill="#e2e8f0"
    />
    <path
      d="M -29 -110
         C -25 -146, -10 -164, 11 -162
         C 28 -161, 38 -140, 37 -109
         C 18 -118, -8 -118, -29 -110 Z"
      fill="#ffffff"
    />
    {/* Tongue + Laces Panel */}
    <rect x="-18" y="-92" width="36" height="106" rx="16" fill="#0369a1" />
    {[-72, -48, -24, 0].map((ly, idx) => (
      <g key={idx}>
        <rect x="-22" y={ly} width="44" height="9" rx="4.5" fill="#ffffff" />
        <circle cx="-21" cy={ly + 4.5} r="3.5" fill="#bae6fd" />
        <circle cx="21" cy={ly + 4.5} r="3.5" fill="#bae6fd" />
      </g>
    ))}
    {/* Padded Collar around Ankle */}
    <path
      d="M -34 38 C -22 58, 22 58, 34 38 C 36 56, 22 66, 0 66 C -22 66, -36 56, -34 38 Z"
      fill="#0f172a"
      opacity="0.35"
    />
  </g>
);

/** Clean Anatomical Flat-Vector Human Hand Icon (smooth Bezier palm + thumb + fingers) */
const CleanHumanHandIcon: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  color?: string;
  shadowColor?: string;
}> = ({ cx, cy, scale = 1, color = "#fdba74", shadowColor = "#f59e0b" }) => (
  <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
    {/* Wrist */}
    <rect x="-24" y="34" width="48" height="40" rx="14" fill={color} />
    {/* Palm */}
    <path
      d="M -36 -4 C -36 -18, 36 -18, 36 -4 L 34 34 C 34 50, -34 50, -34 34 Z"
      fill={color}
    />
    {/* Opposable Thumb */}
    <path
      d="M -34 28 C -56 22, -66 4, -56 -8 C -48 -18, -32 -8, -28 8 Z"
      fill={color}
    />
    {/* 4 Properly Proportioned Tapered Fingers */}
    <rect x="-34" y="-58" width="14" height="58" rx="7" fill={color} />
    <rect x="-15" y="-68" width="14" height="68" rx="7" fill={color} />
    <rect x="4" y="-62" width="14" height="62" rx="7" fill={shadowColor} opacity="0.92" />
    <rect x="22" y="-48" width="13" height="48" rx="6.5" fill={shadowColor} opacity="0.92" />
    {/* Right-side palm directional shade */}
    <path
      d="M 4 -14 C 24 -14, 36 -10, 36 -4 L 34 34 C 34 48, 16 50, 4 50 Z"
      fill={shadowColor}
      opacity="0.35"
    />
  </g>
);

/** Clean Flat-Vector Side-View Sneaker / Foot Icon (smooth Bezier profile) */
const CleanSideShoeIcon: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  accent?: string;
}> = ({ cx, cy, scale = 1, accent = "#0ea5e9" }) => (
  <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
    {/* Ankle sock */}
    <path d="M -52 -64 L -12 -64 L -10 -16 L -50 -16 Z" fill="#f1f5f9" />
    <rect x="-51" y="-44" width="40" height="7" fill="#ef4444" />
    {/* Upper shoe profile */}
    <path
      d="M -56 -22
         C -56 -32, -46 -32, -38 -24
         C -24 -10, -14 -28, -4 -26
         C 14 -10, 40 -4, 62 4
         C 76 9, 80 22, 74 32
         L -56 32 Z"
      fill={accent}
    />
    {/* Side stripe detail */}
    <path d="M -32 8 L 28 -2 L 32 8 L -28 18 Z" fill="#ffffff" opacity="0.88" />
    {/* Sculpted white rubber sole */}
    <path
      d="M -60 28 L 78 28 C 82 28, 82 44, 72 44 L -54 44 C -62 44, -64 36, -60 28 Z"
      fill="#f8fafc"
    />
    {/* Sole tread shadow */}
    <rect x="-56" y="40" width="130" height="6" rx="3" fill="#94a3b8" />
  </g>
);

// =============================================================================
// SCENE 1 (MATCHED TO NARRATION!):
// "Bayangin besok pagi, aturan di seluruh Bumi berubah: manusia dilarang nyetir
//  pakai tangan — semuanya wajib pakai kaki!"
// -> Part A (0-42%): Iconic Kurzgesagt Earth in Space with clean Hand (X) vs Foot (Check)
// -> Part B (42-100%): Smooth zoom into sunny daytime CAR CABIN POV with scrolling
//    highway, city skyline, steering wheel gripped & turned by 2 realistic styled
//    human legs in jeans + sneakers, while hand holds iced coffee on the right!
// =============================================================================
const AnomalyWorldZoomScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
}> = ({ brandColor, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);

  // Beat 1 -> Beat 2 smooth zoom-in crossfade around 38%..48%
  const earthScale = interpolate(progress, [0, 0.36, 0.48], [0.95, 1.04, 2.3], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const earthOpacity = interpolate(progress, [0.36, 0.47], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cabinOpacity = interpolate(progress, [0.38, 0.49], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const badgePop = spring({ frame: Math.max(frame - 12, 0), fps, config: { damping: 14, stiffness: 130 } });

  // Cabin driving motion (road dashes scrolling + wheel turning + feet steering)
  const steerAngle = Math.sin(frame / 10) * 26;
  const leftLegY = Math.sin(frame / 10) * 18;
  const rightLegY = -Math.sin(frame / 10) * 18;
  const roadScroll = (frame * 14) % 180;
  const cloudX = (frame * 0.9) % 340;
  const coffeeBob = Math.sin(frame / 12) * 5;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="s1DaySky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="55%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#fef3c7" />
        </linearGradient>
        <linearGradient id="s1Asphalt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id="s1DashGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>

      {/* ==================== BEAT B: DAYTIME CAR CABIN POV ==================== */}
      <g opacity={cabinOpacity}>
        {/* Daytime Sky through Windshield */}
        <rect x="0" y="0" width="1080" height="1180" fill="url(#s1DaySky)" />

        {/* Soft Sun + Layered Clouds */}
        <circle cx="845" cy="410" r="78" fill="#fef08a" opacity="0.55" />
        <circle cx="845" cy="410" r="46" fill="#fef9c3" />
        <g transform={`translate(${cloudX - 100}, 0)`} opacity="0.92">
          <rect x="140" y="420" width="180" height="44" rx="22" fill="#ffffff" />
          <rect x="190" y="394" width="100" height="42" rx="21" fill="#ffffff" />
          <rect x="560" y="470" width="210" height="46" rx="23" fill="#ffffff" />
          <rect x="610" y="446" width="110" height="40" rx="20" fill="#ffffff" />
        </g>

        {/* Distant Modern City Skyline Silhouette */}
        <g fill="#3b82f6" opacity="0.32">
          <rect x="70" y="610" width="75" height="210" rx="6" />
          <rect x="160" y="560" width="90" height="260" rx="6" />
          <rect x="270" y="640" width="65" height="180" rx="6" />
          <rect x="690" y="600" width="85" height="220" rx="6" />
          <rect x="795" y="545" width="95" height="275" rx="6" />
          <rect x="910" y="625" width="80" height="195" rx="6" />
        </g>

        {/* Rolling Green Hills & Roadside */}
        <path d="M 0 760 Q 260 690 540 755 Q 820 690 1080 760 L 1080 1120 L 0 1120 Z" fill="#22c55e" />
        <path d="M 0 805 Q 320 755 540 785 Q 760 755 1080 805 L 1080 1120 L 0 1120 Z" fill="#16a34a" />

        {/* Perspective Highway Scrolling Toward the Car */}
        <polygon points="440,770 640,770 1040,1150 40,1150" fill="url(#s1Asphalt)" />
        {/* Crisp Highway Side Lines */}
        <line x1="452" y1="770" x2="100" y2="1145" stroke="#f8fafc" strokeWidth="8" opacity="0.85" />
        <line x1="628" y1="770" x2="980" y2="1145" stroke="#f8fafc" strokeWidth="8" opacity="0.85" />
        {/* Animated Center Dashed Highway Lines */}
        {[0, 1, 2, 3].map((i) => {
          const t = ((i * 180 + roadScroll) % 720) / 720;
          const y1 = 772 + t * t * 360;
          const len = 14 + t * 52;
          const w = 6 + t * 14;
          return (
            <rect
              key={i}
              x={540 - w / 2}
              y={y1}
              width={w}
              height={len}
              rx={w / 2}
              fill={brandColor}
              opacity={0.9}
            />
          );
        })}

        {/* Realistic Car Interior Frame: Roof Header, Rearview Mirror & A-Pillars */}
        <path d="M 0 0 L 1080 0 L 1080 370 Q 540 325 0 370 Z" fill="#0f172a" opacity="0.88" />
        {/* Left & Right A-Pillars */}
        <polygon points="0,340 120,340 58,1080 0,1080" fill="#0f172a" />
        <polygon points="1080,340 960,340 1022,1080 1080,1080" fill="#0f172a" />
        {/* Rearview Mirror */}
        <rect x="530" y="340" width="20" height="58" fill="#1e293b" />
        <rect x="430" y="388" width="220" height="62" rx="20" fill="#1e293b" />
        <rect x="442" y="398" width="196" height="42" rx="13" fill="#38bdf8" opacity="0.28" />

        {/* Sculpted Modern Car Dashboard */}
        <path
          d="M 0 1055 Q 540 965 1080 1055 L 1080 1920 L 0 1920 Z"
          fill="url(#s1DashGrad)"
        />
        {/* Dashboard top trim accent line */}
        <path
          d="M 40 1085 Q 540 1002 1040 1085"
          fill="none"
          stroke="#334155"
          strokeWidth="8"
          strokeLinecap="round"
        />

        {/* Digital Speedometer Cluster behind Steering Wheel */}
        <rect x="330" y="1065" width="420" height="145" rx="34" fill="#020617" />
        <circle cx="440" cy="1138" r="46" fill="#0f172a" stroke="#38bdf8" strokeWidth="6" />
        <text x="440" y="1148" textAnchor="middle" fill="#38bdf8" fontSize="28" fontWeight="900">
          60
        </text>
        <circle cx="640" cy="1138" r="46" fill="#0f172a" stroke="#22c55e" strokeWidth="6" />
        <text x="640" y="1148" textAnchor="middle" fill="#4ade80" fontSize="24" fontWeight="900">
          D
        </text>

        {/* Relaxed Cupholder Iced Coffee on Right Side (Hands aren't needed for steering!) */}
        <g transform={`translate(905, ${1085 + coffeeBob})`}>
          <path d="M -34 -35 L 34 -35 L 26 52 L -26 52 Z" fill="#f59e0b" />
          <path d="M 0 -35 L 34 -35 L 26 52 L 0 52 Z" fill="#d97706" />
          <rect x="-40" y="-48" width="80" height="18" rx="9" fill="#f8fafc" />
          <rect x="10" y="-88" width="10" height="44" rx="5" fill="#fb7185" transform="rotate(10, 15, -66)" />
        </g>

        {/* Modern Steering Wheel */}
        <ModernSteeringWheel
          cx={540}
          cy={1275}
          r={235}
          rotation={steerAngle}
          accentColor={brandColor}
        />

        {/* TWO PROPERLY PROPORTIONED HUMAN LEGS IN JEANS + SNEAKERS STEERING THE WHEEL */}
        <StyledHumanDriverLeg
          x={328}
          y={1315 + leftLegY}
          rotate={15 + steerAngle * 0.28}
          flipX={false}
          scale={0.96}
        />
        <StyledHumanDriverLeg
          x={752}
          y={1315 + rightLegY}
          rotate={-15 + steerAngle * 0.28}
          flipX={true}
          scale={0.96}
        />
      </g>

      {/* ==================== BEAT A: KURZGESAGT EARTH IN SPACE ==================== */}
      {earthOpacity > 0.01 && (
        <g opacity={earthOpacity}>
          <SpaceStarfield bgColor="#040b24" />
          <g transform={`translate(540, 820) scale(${earthScale}) translate(-540, -820)`}>
            <KurzgesagtEarth cx={540} cy={820} r={255} clipId="earth-s1-clean" />
          </g>

          {/* Clean Rule-Change Badges Below Earth: TANGAN (X) -> KAKI (CHECK) */}
          <g transform={`translate(540, 1345) scale(${badgePop})`}>
            {/* Left Badge: Hand Forbidden */}
            <g transform="translate(-210, 0)">
              <rect x="-155" y="-115" width="310" height="230" rx="36" fill="#0f172a" stroke="#ef4444" strokeWidth="5" />
              <CleanHumanHandIcon cx={0} cy={-16} scale={0.95} />
              <circle cx="0" cy="-16" r="78" fill="none" stroke="#ef4444" strokeWidth="10" opacity="0.92" />
              <line x1="-52" y1="-68" x2="52" y2="36" stroke="#ef4444" strokeWidth="11" strokeLinecap="round" />
              <text x="0" y="92" textAnchor="middle" fill="#fca5a5" fontSize="26" fontWeight="900" letterSpacing="2">
                DILARANG
              </text>
            </g>

            {/* Arrow between */}
            <path d="M -28 0 L 24 0 M 8 -16 L 26 0 L 8 16" fill="none" stroke={brandColor} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />

            {/* Right Badge: Foot Required */}
            <g transform="translate(210, 0)">
              <rect x="-155" y="-115" width="310" height="230" rx="36" fill="#0f172a" stroke={brandColor} strokeWidth="5" />
              <CleanSideShoeIcon cx={-6} cy={-24} scale={1.15} accent="#0ea5e9" />
              <text x="0" y="92" textAnchor="middle" fill={brandColor} fontSize="26" fontWeight="900" letterSpacing="2">
                WAJIB KAKI!
              </text>
            </g>
          </g>
        </g>
      )}
    </svg>
  );
};

// =============================================================================
// SCENE 2 (MATCHED TO NARRATION!):
// "Otomatis semua pabrik mobil harus rombak total! Setir dipindah ke lantai buat
//  dijepit kaki, sementara gas dan rem naik ke atas buat ditekan pakai tangan."
// -> Clean Automotive Engineering Blueprint Studio with Side-View Car Cutaway
//    and Properly Proportioned Flat-Vector HUMAN Driver inside!
// -> Animated mechanical swap: Steering wheel moves down to the driver's FEET;
//    Gas & Brake hand controls rise up to the driver's HANDS!
// =============================================================================
const AnomalyCarBlueprintScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
}> = ({ brandColor, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  // Mechanical swap animation: smoothly shifts from 0 (normal) to 1 (swapped!)
  const swapProgress = interpolate(progress, [0.16, 0.45], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Hand pressing upper controls after swap
  const handPress = swapProgress > 0.7 ? Math.sin(frame / 4) * 12 : 0;
  // Foot rocking floor steering wheel after swap
  const footRock = swapProgress > 0.7 ? Math.sin(frame / 6) * 14 : 0;
  // Steering wheel moves from dash (y=-15) down to floor (y=120)
  const wheelY = interpolate(swapProgress, [0, 1], [-15, 118]);
  const wheelX = interpolate(swapProgress, [0, 1], [115, 155]);
  // Gas/Brake paddles move from floor (y=130) up to dash (y=-28)
  const pedalY = interpolate(swapProgress, [0, 1], [132, -26]);
  const pedalX = interpolate(swapProgress, [0, 1], [175, 118]);

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="s2BlueprintBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#09152b" />
          <stop offset="100%" stopColor="#0f2547" />
        </linearGradient>
      </defs>

      {/* Clean Automotive Engineering Blueprint Background */}
      <rect width="1080" height="1920" fill="url(#s2BlueprintBg)" />

      {/* Subtle Crisp Technical Grid */}
      <g stroke="#38bdf8" strokeWidth="1" opacity="0.12">
        {Array.from({ length: 13 }).map((_, i) => (
          <line key={`v-${i}`} x1={i * 90} y1="0" x2={i * 90} y2="1920" />
        ))}
        {Array.from({ length: 22 }).map((_, i) => (
          <line key={`h-${i}`} x1="0" y1={i * 90} x2="1080" y2={i * 90} />
        ))}
      </g>

      {/* Blueprint Frame Header Label */}
      <g opacity={enter}>
        <text x="540" y="345" textAnchor="middle" fill="#7dd3fc" fontSize="24" fontWeight="800" letterSpacing="5">
          BLUEPRINT REDESAIN KABIN · SKALA 1:1
        </text>
      </g>

      {/* ==================== SIDE-VIEW CAR CUTAWAY + HUMAN DRIVER ==================== */}
      <g transform={`translate(540, 865) scale(${0.92 + enter * 0.08})`}>
        {/* Floor line shadow */}
        <ellipse cx="0" cy="245" rx="430" ry="24" fill="#020617" opacity="0.55" />

        {/* Sleek Modern Car Outer Silhouette Cutaway */}
        <path
          d="M -420 155
             L -410 40
             C -395 -10, -330 -35, -245 -50
             L -125 -180
             C -85 -220, -15 -232, 85 -230
             C 185 -228, 260 -175, 315 -68
             L 400 -42
             C 435 -30, 448 8, 448 65
             L 442 155
             C 440 175, 422 182, 395 182
             L -385 182
             C -410 182, -422 172, -420 155 Z"
          fill="#1e3a5f"
          stroke="#38bdf8"
          strokeWidth="5"
        />

        {/* Interior Cutaway Cabin Window */}
        <path
          d="M -225 -32
             L -110 -158
             C -76 -192, -16 -202, 76 -200
             C 162 -198, 224 -152, 270 -56
             L 270 155
             L -225 155 Z"
          fill="#0b1930"
        />

        {/* Ergonomic Driver Seat */}
        <path
          d="M -185 148 L -185 45 L -162 -105 C -158 -126, -130 -126, -126 -105 L -132 68 L -28 68 C -10 68, -10 105, -28 105 L -135 105 L -135 148 Z"
          fill="#334155"
        />
        <rect x="-168" y="-158" width="44" height="46" rx="16" fill="#475569" />

        {/* PROPERLY PROPORTIONED FLAT-VECTOR HUMAN DRIVER INSIDE CAR */}
        <g>
          {/* Human Head + Styled Hair */}
          <circle cx="-78" cy="-108" r="38" fill="#fdba74" />
          <path
            d="M -116 -114 C -114 -152, -52 -156, -42 -120 C -58 -126, -86 -124, -104 -102 Z"
            fill="#1e293b"
          />
          {/* Neck */}
          <rect x="-90" y="-76" width="22" height="26" rx="8" fill="#fb923c" />
          {/* Seated Human Torso (Clean modern jacket) */}
          <path
            d="M -126 -50 C -126 -64, -54 -64, -48 -42 L -30 68 L -116 68 Z"
            fill="#38bdf8"
          />
          {/* Seated Human Thigh + Knee + Shin reaching toward floor wheel */}
          <path
            d="M -110 58 L 28 56 C 48 56, 56 76, 48 92 L 106 146 L 82 164 L 18 96 L -108 96 Z"
            fill="#1e40af"
          />
          {/* Human Sneaker at Floor Steering Wheel */}
          <g transform={`translate(115, 145) rotate(${footRock})`}>
            <path d="M -18 -14 L 38 -8 C 46 -6, 48 8, 40 16 L -18 16 Z" fill="#0ea5e9" />
            <rect x="-20" y="12" width="64" height="9" rx="4.5" fill="#f8fafc" />
          </g>

          {/* Human Arm + Forearm + Hand reaching forward to Upper Gas/Brake Controls */}
          <path
            d={`M -72 -32 L 18 -18 L ${96 + handPress} ${-26 + handPress * 0.4} L ${90 + handPress} ${-2 + handPress * 0.4} L 12 10 L -82 -4 Z`}
            fill="#0284c7"
          />
          <circle cx={96 + handPress} cy={-14 + handPress * 0.4} r="15" fill="#fdba74" />
        </g>

        {/* Dashboard Console Block */}
        <path d="M 155 -48 L 272 -48 L 272 155 L 195 155 L 185 35 Z" fill="#1e293b" />

        {/* ANIMATED SWAPPED ELEMENT 1: GAS & REM PADDLES UP ON DASHBOARD */}
        <g transform={`translate(${pedalX}, ${pedalY})`}>
          <rect x="-24" y="-36" width="54" height="30" rx="8" fill="#22c55e" />
          <text x="3" y="-15" textAnchor="middle" fill="#042f2e" fontSize="14" fontWeight="900">
            GAS
          </text>
          <rect x="-24" y="2" width="54" height="30" rx="8" fill="#fb7185" />
          <text x="3" y="23" textAnchor="middle" fill="#4c0519" fontSize="14" fontWeight="900">
            REM
          </text>
        </g>

        {/* ANIMATED SWAPPED ELEMENT 2: STEERING WHEEL MOVED DOWN TO FLOOR */}
        <g transform={`translate(${wheelX}, ${wheelY}) rotate(${footRock * 2.5})`}>
          <circle cx="0" cy="0" r="36" fill="none" stroke={brandColor} strokeWidth="9" />
          <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="6" />
          <line x1="0" y1="0" x2="0" y2="30" stroke="#94a3b8" strokeWidth="6" />
          <circle cx="0" cy="0" r="10" fill={brandColor} />
        </g>

        {/* Swap Direction Curved Arrows (visible during transition) */}
        <g opacity={interpolate(swapProgress, [0.1, 0.4, 0.9], [0, 1, 0.75], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
          <path
            d="M 195 95 C 245 60, 245 10, 195 -20"
            fill="none"
            stroke="#4ade80"
            strokeWidth="6"
            strokeDasharray="10 8"
          />
          <path
            d="M 110 15 C 68 50, 72 92, 112 115"
            fill="none"
            stroke={brandColor}
            strokeWidth="6"
            strokeDasharray="10 8"
          />
        </g>

        {/* Front & Rear Alloy Wheels */}
        {[-265, 285].map((wx) => (
          <g key={wx} transform={`translate(${wx}, 178)`}>
            <circle cx="0" cy="0" r="76" fill="#0f172a" />
            <circle cx="0" cy="0" r="46" fill="#334155" />
            <circle cx="0" cy="0" r="18" fill="#94a3b8" />
          </g>
        ))}
      </g>

      {/* ==================== CLEAN TECHNICAL CALLOUT CARDS BELOW CAR ==================== */}
      <g transform="translate(540, 1340)" opacity={interpolate(swapProgress, [0.35, 0.75], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
        {/* Left Card: Upper Controls */}
        <g transform="translate(-235, 0)">
          <rect x="-200" y="-92" width="400" height="184" rx="30" fill="#0f172a" stroke="#4ade80" strokeWidth="4" />
          <text x="0" y="-30" textAnchor="middle" fill="#4ade80" fontSize="24" fontWeight="900" letterSpacing="2">
            ↑ GAS &amp; REM KE ATAS
          </text>
          <text x="0" y="18" textAnchor="middle" fill="#e2e8f0" fontSize="26" fontWeight="700">
            Ditekan Pakai Tangan
          </text>
          <text x="0" y="56" textAnchor="middle" fill="#94a3b8" fontSize="21" fontWeight="600">
            Di atas dashboard
          </text>
        </g>

        {/* Right Card: Floor Wheel */}
        <g transform="translate(235, 0)">
          <rect x="-200" y="-92" width="400" height="184" rx="30" fill="#0f172a" stroke={brandColor} strokeWidth="4" />
          <text x="0" y="-30" textAnchor="middle" fill={brandColor} fontSize="24" fontWeight="900" letterSpacing="2">
            ↓ SETIR KE LANTAI
          </text>
          <text x="0" y="18" textAnchor="middle" fill="#e2e8f0" fontSize="26" fontWeight="700">
            Dijepit &amp; Diputar Kaki
          </text>
          <text x="0" y="56" textAnchor="middle" fill="#94a3b8" fontSize="21" fontWeight="600">
            Rombak total kabin
          </text>
        </g>
      </g>
    </svg>
  );
};

// =============================================================================
// SCENE 3 (MATCHED TO NARRATION!):
// "Masalahnya ada di tubuh kita sendiri! Jalur saraf dari otak ke kaki jauh lebih
//  panjang daripada ke tangan, bikin refleks kita telat setengah detik."
// -> Clean TED-Ed / Kurzgesagt Medical Anatomy Stage with sleek Human Silhouette,
//    glowing brain cortex, and live racing nerve impulses (Hand 0.25s vs Foot +0.50s)!
// =============================================================================
const AnomalyNerveRaceScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
}> = ({ brandColor, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  // Continuous synchronized nerve race pulses
  const handSignal = interpolate(progress, [0.12, 0.42], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const footSignal = interpolate(progress, [0.12, 0.82], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Hand pulse coordinates along Brain(300,530) -> Shoulder(300,670) -> Hand(565,670)
  const handPulseX = handSignal < 0.35 ? 300 : interpolate(handSignal, [0.35, 1], [300, 560]);
  const handPulseY = handSignal < 0.35 ? interpolate(handSignal, [0, 0.35], [530, 670]) : 670;

  // Foot pulse coordinates along Brain(300,530) -> Spine(300,940) -> Leg(335,1425)
  const footPulseX = footSignal < 0.42 ? 300 : interpolate(footSignal, [0.42, 1], [300, 336]);
  const footPulseY = interpolate(footSignal, [0, 1], [530, 1425]);

  const handDone = handSignal >= 0.99;
  const footDone = footSignal >= 0.99;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="s3MedBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#041826" />
          <stop offset="50%" stopColor="#08283d" />
          <stop offset="100%" stopColor="#041524" />
        </linearGradient>
        <radialGradient id="s3BrainGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fb7185" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1080" height="1920" fill="url(#s3MedBg)" />

      {/* Subtle Medical Scan Rings behind Human Head/Torso */}
      <g opacity="0.22">
        <circle cx="300" cy="760" r="360" fill="none" stroke="#22d3ee" strokeWidth="2" />
        <circle cx="300" cy="760" r="245" fill="none" stroke="#22d3ee" strokeWidth="2" strokeDasharray="12 10" />
        <circle cx="300" cy="530" r="140" fill="url(#s3BrainGlow)" />
      </g>

      {/* ==================== ANATOMICAL FLAT-VECTOR HUMAN SILHOUETTE ==================== */}
      <g opacity={enter}>
        {/* Head */}
        <circle cx="300" cy="535" r="76" fill="#163b57" />
        {/* Neck */}
        <rect x="278" y="602" width="44" height="44" rx="16" fill="#163b57" />
        {/* Shoulders + Torso */}
        <path
          d="M 190 662 C 190 634, 410 634, 410 662 L 385 955 C 382 985, 218 985, 215 955 Z"
          fill="#163b57"
        />
        {/* Left Arm resting at side */}
        <path
          d="M 192 666 C 170 672, 160 698, 160 735 L 154 935 C 154 958, 194 958, 196 935 L 208 725 Z"
          fill="#163b57"
        />
        {/* Right Arm Extended Horizontally (Target for Hand Nerve Signal!) */}
        <path
          d="M 385 645 L 555 645 C 585 645, 588 694, 555 694 L 385 698 Z"
          fill="#163b57"
        />
        {/* Open Stylized Hand */}
        <circle cx="566" cy="670" r="28" fill="#1e4d70" />

        {/* Left & Right Properly Proportioned Legs */}
        <path
          d="M 218 955 L 288 955 L 278 1420 C 276 1445, 224 1445, 222 1420 Z"
          fill="#163b57"
        />
        <path
          d="M 312 955 L 382 955 L 372 1420 C 370 1445, 318 1445, 316 1420 Z"
          fill="#163b57"
        />
        {/* Clean Stylized Feet Silhouettes */}
        <path d="M 222 1412 L 278 1412 L 278 1446 L 195 1446 C 188 1432, 202 1416, 222 1412 Z" fill="#1e4d70" />
        <path d="M 316 1412 L 372 1412 C 392 1416, 406 1432, 399 1446 L 316 1446 Z" fill="#1e4d70" />

        {/* Glowing Anatomical Brain Inside Head */}
        <path
          d="M 258 532 C 254 494, 294 484, 300 498 C 306 484, 346 494, 342 532 C 344 556, 316 566, 300 554 C 284 566, 256 556, 258 532 Z"
          fill="#fb7185"
        />
        <path
          d="M 300 498 C 314 486, 346 494, 342 532 C 344 556, 316 566, 300 554 Z"
          fill="#e11d48"
        />

        {/* Neural Pathway 1: Brain -> Hand (SHORT, CYAN) */}
        <polyline
          points="300,545 300,670 560,670"
          fill="none"
          stroke="#2dd4bf"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="16 12"
          opacity="0.7"
        />

        {/* Neural Pathway 2: Brain -> Foot (LONG, CORAL) */}
        <polyline
          points="300,545 300,955 336,1425"
          fill="none"
          stroke="#fb7185"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="16 12"
          opacity="0.7"
        />

        {/* Live Glowing Electrical Impulse Packet #1 (to Hand) */}
        <circle cx={handPulseX} cy={handPulseY} r="28" fill="#2dd4bf" opacity="0.28" />
        <circle cx={handPulseX} cy={handPulseY} r="14" fill="#5eead4" />

        {/* Live Glowing Electrical Impulse Packet #2 (to Foot) */}
        <circle cx={footPulseX} cy={footPulseY} r="30" fill="#fb7185" opacity="0.28" />
        <circle cx={footPulseX} cy={footPulseY} r="15" fill={brandColor} />
      </g>

      {/* ==================== RIGHT-SIDE REALTIME METRIC COMPARISON CARDS ==================== */}
      <g transform="translate(775, 760)">
        {/* Card 1: Hand Reaction Time */}
        <g transform="translate(0, -85)">
          <rect
            x="-215"
            y="-100"
            width="430"
            height="200"
            rx="30"
            fill="#0b2236"
            stroke={handDone ? "#2dd4bf" : "#1e4d70"}
            strokeWidth={handDone ? 5 : 3}
          />
          <text x="-175" y="-44" fill="#5eead4" fontSize="24" fontWeight="900" letterSpacing="2">
            OTAK → TANGAN
          </text>
          <text x="-175" y="16" fill="#ffffff" fontSize="46" fontWeight="900">
            0,25 DETIK {handDone ? "✓" : ""}
          </text>
          {/* Progress Bar */}
          <rect x="-175" y="46" width="350" height="18" rx="9" fill="#163b57" />
          <rect x="-175" y="46" width={165 * handSignal} height="18" rx="9" fill="#2dd4bf" />
          <text x="-175" y="84" fill="#94a3b8" fontSize="20" fontWeight="700">
            Jalur pendek · Respon cepat
          </text>
        </g>

        {/* Card 2: Foot Reaction Time */}
        <g transform="translate(0, 195)">
          <rect
            x="-215"
            y="-105"
            width="430"
            height="215"
            rx="30"
            fill="#241026"
            stroke={footDone ? "#fb7185" : "#4c1d3d"}
            strokeWidth={footDone ? 5 : 3}
          />
          <text x="-175" y="-48" fill="#fda4af" fontSize="24" fontWeight="900" letterSpacing="2">
            OTAK → KAKI
          </text>
          <text x="-175" y="12" fill={brandColor} fontSize="44" fontWeight="900">
            +0,50s TELAT!
          </text>
          {/* Long Progress Bar */}
          <rect x="-175" y="44" width="350" height="18" rx="9" fill="#3b1636" />
          <rect x="-175" y="44" width={350 * footSignal} height="18" rx="9" fill="#fb7185" />
          <text x="-175" y="84" fill="#fbcfe8" fontSize="20" fontWeight="700">
            Jalur 2× lebih panjang dari tangan
          </text>
        </g>
      </g>
    </svg>
  );
};

// =============================================================================
// SCENE 4 (MATCHED TO NARRATION!):
// "Di kecepatan 60 kilometer per jam, telat setengah detik saja bikin mobil meluncur
//  8 meter lebih jauh sebelum berhenti — lampu merah bisa langsung kebablasan!"
// -> Grounded Sunny City Street Intersection with Traffic Light turning RED,
//    Sleek Yellow Car braking with physics nose-dive + skid marks + "+8 METER"
//    ruler overshooting the crosswalk!
// =============================================================================
const AnomalyBrakingStreetScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
}> = ({ brandColor, durationInFrames }) => {
  const frame = useCurrentFrame();
  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);

  // Traffic light phase: Green (<0.18) -> Yellow (0.18..0.30) -> RED (>=0.30)
  const isRed = progress >= 0.28;
  const isYellow = progress >= 0.16 && progress < 0.28;

  // Car cruises left->right, brakes late after red light, overshoots stop line (+8m)!
  const carX = interpolate(
    progress,
    [0, 0.32, 0.72, 1],
    [-160, 290, 620, 635],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const braking = progress >= 0.36 && progress <= 0.76;
  const noseDive = braking ? interpolate(progress, [0.36, 0.52, 0.76], [0, 5.5, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const wheelSpin = interpolate(progress, [0, 0.72], [0, 960], { extrapolateRight: "clamp" });

  // "+8 METER" measurement bracket expands cleanly as the car overshoots stop line (x=470 -> x=730)
  const overshootProgress = interpolate(progress, [0.42, 0.76], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rulerEnd = 465 + overshootProgress * 280;

  // Surprised human pedestrian steps back slightly when car overshoots
  const pedX = interpolate(progress, [0.55, 0.78], [860, 935], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs>
        <linearGradient id="s4CitySky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="28%" stopColor="#1e3a8a" />
          <stop offset="68%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#fed7aa" />
        </linearGradient>
      </defs>

      {/* Rich Atmospheric City Sky */}
      <rect width="1080" height="1920" fill="url(#s4CitySky)" />

      {/* Top HUD Speedometer Badge: 60 KM/JAM */}
      <g transform="translate(540, 385)">
        <rect x="-175" y="-44" width="350" height="88" rx="44" fill="#0f172a" opacity="0.88" stroke="#38bdf8" strokeWidth="3" />
        <text x="0" y="13" textAnchor="middle" fill="#ffffff" fontSize="38" fontWeight="900" letterSpacing="2">
          ⚡ 60 KM/JAM
        </text>
      </g>

      {/* Soft Drifting Clouds */}
      <g opacity="0.82" fill="#ffffff">
        <rect x={110 + frame * 0.4} y="490" width="175" height="40" rx="20" />
        <rect x={160 + frame * 0.4} y="468" width="95" height="34" rx="17" />
        <rect x={680 - frame * 0.3} y="535" width="195" height="42" rx="21" />
      </g>

      {/* Layered Flat-Vector City Skyline */}
      <g fill="#1e293b" opacity="0.55">
        <rect x="30" y="670" width="120" height="460" rx="8" />
        <rect x="175" y="590" width="140" height="540" rx="8" />
        <rect x="340" y="720" width="110" height="410" rx="8" />
        <rect x="475" y="620" width="150" height="510" rx="8" />
        <rect x="650" y="685" width="125" height="445" rx="8" />
        <rect x="805" y="565" width="150" height="565" rx="8" />
        <rect x="975" y="700" width="95" height="430" rx="8" />
      </g>
      {/* Subtle Lit Building Windows */}
      <g fill="#fde68a" opacity="0.45">
        {[200, 240, 280].map((bx) =>
          [635, 685, 735, 785].map((by) => (
            <rect key={`${bx}-${by}`} x={bx} y={by} width="18" height="24" rx="4" />
          )),
        )}
        {[505, 545, 585].map((bx) =>
          [665, 715, 765].map((by) => (
            <rect key={`${bx}-${by}`} x={bx} y={by} width="18" height="24" rx="4" />
          )),
        )}
        {[835, 875, 915].map((bx) =>
          [610, 660, 710, 760].map((by) => (
            <rect key={`${bx}-${by}`} x={bx} y={by} width="18" height="24" rx="4" />
          )),
        )}
      </g>

      {/* Lush Roadside Trees */}
      <g>
        {[120, 390, 710].map((tx, idx) => (
          <g key={idx} transform={`translate(${tx}, 1015)`}>
            <rect x="-10" y="10" width="20" height="105" rx="6" fill="#475569" />
            <circle cx="0" cy="-15" r="64" fill="#15803d" />
            <circle cx="-18" cy="-24" r="46" fill="#22c55e" />
          </g>
        ))}
      </g>

      {/* Sidewalk + Clean Asphalt Road */}
      <rect x="0" y="1105" width="1080" height="58" fill="#cbd5e1" />
      <rect x="0" y="1163" width="1080" height="757" fill="#1e293b" />
      <rect x="0" y="1163" width="1080" height="14" fill="#334155" />

      {/* White Stop Line + Zebra Crosswalk */}
      <rect x="456" y="1185" width="18" height="225" rx="4" fill="#f8fafc" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x="505" y={1192 + i * 44} width="165" height="24" rx="6" fill="#f8fafc" opacity="0.88" />
      ))}

      {/* Tall Traffic Light on Right Sidewalk */}
      <g transform="translate(815, 780)">
        <rect x="-12" y="120" width="24" height="260" fill="#334155" />
        <rect x="-46" y="-85" width="92" height="232" rx="24" fill="#0f172a" stroke="#475569" strokeWidth="4" />
        {/* Red Light + Glow */}
        {isRed && <circle cx="0" cy="-34" r="76" fill="#ef4444" opacity="0.35" />}
        <circle cx="0" cy="-34" r="26" fill={isRed ? "#ef4444" : "#450a0a"} />
        {/* Yellow Light */}
        <circle cx="0" cy="30" r="26" fill={isYellow ? "#facc15" : "#422006"} />
        {/* Green Light */}
        <circle cx="0" cy="94" r="26" fill={!isRed && !isYellow ? "#22c55e" : "#052e16"} />
      </g>

      {/* Tire Skid Marks appearing while braking */}
      {overshootProgress > 0.02 && (
        <rect
          x="295"
          y="1290"
          width={Math.max(carX - 280, 10)}
          height="14"
          rx="7"
          fill="#020617"
          opacity="0.72"
        />
      )}

      {/* Brake Smoke Puffs */}
      {braking && (
        <g opacity="0.75">
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={carX - 115 - i * 36}
              cy={1272 - i * 14 - (frame % 10) * 2}
              r={20 + i * 10}
              fill="#e2e8f0"
            />
          ))}
        </g>
      )}

      {/* ==================== SLEEK MODERN YELLOW CAR ==================== */}
      <g transform={`translate(${carX}, 1215) rotate(${noseDive})`}>
        {/* Ground shadow */}
        <ellipse cx="0" cy="84" rx="168" ry="18" fill="#020617" opacity="0.55" />

        {/* Aerodynamic Hatchback Body */}
        <path
          d="M -165 44
             L -158 -6
             C -152 -24, -126 -36, -96 -42
             L -42 -96
             C -24 -112, 10 -116, 56 -112
             C 96 -108, 124 -80, 144 -34
             L 172 -22
             C 186 -16, 192 2, 190 28
             L 186 48
             C 184 58, 174 62, 158 62
             L -148 62
             C -162 62, -168 54, -165 44 Z"
          fill={brandColor}
        />
        {/* Lower body depth shading */}
        <path
          d="M -162 28 L 188 28 L 186 48 C 184 58, 174 62, 158 62 L -148 62 C -160 62, -166 54, -162 28 Z"
          fill="#eab308"
        />
        {/* Cabin Windows + Subtle Human Driver Profile */}
        <path
          d="M -82 -34 L -36 -86 C -20 -100, 8 -102, 50 -98 C 82 -95, 104 -74, 120 -34 Z"
          fill="#0f172a"
        />
        <circle cx="10" cy="-64" r="18" fill="#38bdf8" opacity="0.85" />
        <path d="M -8 -34 C -8 -50, 28 -50, 28 -34 Z" fill="#0284c7" />
        {/* Window divider pillar */}
        <rect x="-16" y="-98" width="10" height="66" fill={brandColor} />

        {/* Glowing Red Brake Light when braking */}
        {isRed && <circle cx="-164" cy="4" r="34" fill="#ef4444" opacity="0.45" />}
        <rect x="-168" y="-10" width="16" height="28" rx="6" fill={isRed ? "#ef4444" : "#991b1b"} />
        {/* Headlight */}
        <rect x="172" y="-6" width="18" height="22" rx="6" fill="#fef9c3" />

        {/* Spinning Alloy Wheels */}
        {[-95, 102].map((wx) => (
          <g key={wx} transform={`translate(${wx}, 60) rotate(${wheelSpin})`}>
            <circle cx="0" cy="0" r="38" fill="#0f172a" />
            <circle cx="0" cy="0" r="22" fill="#94a3b8" />
            <line x1="-18" y1="0" x2="18" y2="0" stroke="#334155" strokeWidth="5" />
            <line x1="0" y1="-18" x2="0" y2="18" stroke="#334155" strokeWidth="5" />
          </g>
        ))}
      </g>

      {/* Clean Flat-Vector Human Pedestrian near Crosswalk */}
      <g transform={`translate(${pedX}, 1155)`}>
        <ellipse cx="0" cy="118" rx="34" ry="9" fill="#020617" opacity="0.35" />
        {/* Legs */}
        <rect x="-18" y="42" width="14" height="72" rx="7" fill="#1e3a8a" />
        <rect x="4" y="42" width="14" height="72" rx="7" fill="#1e3a8a" />
        {/* Torso */}
        <rect x="-24" y="-28" width="48" height="78" rx="18" fill="#fb923c" />
        {/* Head */}
        <circle cx="0" cy="-54" r="24" fill="#fdba74" />
        <path d="M -24 -58 C -22 -84, 22 -84, 24 -58 Z" fill="#1e293b" />
        {/* Surprised "!" badge when car skids past */}
        {overshootProgress > 0.45 && (
          <g transform="translate(0, -112)">
            <circle cx="0" cy="0" r="26" fill="#ef4444" />
            <text x="0" y="11" textAnchor="middle" fill="#ffffff" fontSize="34" fontWeight="900">
              !
            </text>
          </g>
        )}
      </g>

      {/* ==================== ANIMATED "+8 METER KEBABLASAN" RULER ==================== */}
      {overshootProgress > 0.05 && (
        <g transform="translate(0, 1465)">
          {/* Measurement Bracket Line */}
          <line x1="465" y1="0" x2={rulerEnd} y2="0" stroke="#fb7185" strokeWidth="8" strokeLinecap="round" />
          <line x1="465" y1="-22" x2="465" y2="22" stroke="#fb7185" strokeWidth="8" strokeLinecap="round" />
          <line x1={rulerEnd} y1="-22" x2={rulerEnd} y2="22" stroke="#fb7185" strokeWidth="8" strokeLinecap="round" />

          {/* Clean Measurement Pill */}
          <g transform={`translate(${(465 + rulerEnd) / 2}, 68)`}>
            <rect x="-215" y="-36" width="430" height="72" rx="36" fill="#450a0a" stroke="#fb7185" strokeWidth="4" />
            <text x="0" y="11" textAnchor="middle" fill="#ffffff" fontSize="30" fontWeight="900" letterSpacing="1.5">
              +8 METER KEBABLASAN!
            </text>
          </g>
        </g>
      )}
    </svg>
  );
};

// =============================================================================
// SCENE 5 (MATCHED TO NARRATION!):
// "Makanya jutaan tahun evolusi bikin tangan kita jauh lebih presisi buat kontrol
//  halus, sedangkan kaki buat tenaga. Next, anomali aneh apa lagi nih? Tulis di komen!"
// -> Part A (0-52%): Clean side-by-side Evolution Comparison (Human Hand = Presisi
//    vs Human Foot = Tenaga)
// -> Part B (52-100%): Smooth return to Iconic Kurzgesagt Earth + clean CTA prompt!
// =============================================================================
const AnomalyOutroHandsScene: React.FC<{
  brandColor: string;
  durationInFrames: number;
}> = ({ brandColor, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = Math.min(frame / Math.max(durationInFrames, 1), 1);
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  const compareOpacity = interpolate(progress, [0.46, 0.58], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const earthOpacity = interpolate(progress, [0.48, 0.62], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ctaBounce = Math.sin(frame / 7) * 8;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <SpaceStarfield bgColor="#040b24" />

      {/* ==================== BEAT A: EVOLUTION COMPARISON (TANGAN vs KAKI) ==================== */}
      {compareOpacity > 0.01 && (
        <g opacity={compareOpacity * enter}>
          <text x="540" y="450" textAnchor="middle" fill="#93c5fd" fontSize="26" fontWeight="800" letterSpacing="4">
            DESAIN EVOLUSI MANUSIA
          </text>

          {/* Left Card: TANGAN = PRESISI */}
          <g transform="translate(295, 920)">
            <rect x="-210" y="-340" width="420" height="680" rx="44" fill="#0d1d42" stroke="#2dd4bf" strokeWidth="5" />
            {/* Precision Target Rings */}
            <circle cx="0" cy="-90" r="128" fill="none" stroke="#2dd4bf" strokeWidth="3" opacity="0.25" />
            <circle cx="0" cy="-90" r="90" fill="none" stroke="#2dd4bf" strokeWidth="3" strokeDasharray="8 8" opacity="0.55" />
            <CleanHumanHandIcon cx={0} cy={-95} scale={1.45} />

            <text x="0" y="130" textAnchor="middle" fill="#5eead4" fontSize="34" fontWeight="900">
              TANGAN
            </text>
            <rect x="-140" y="160" width="280" height="54" rx="27" fill="#134e4a" />
            <text x="0" y="196" textAnchor="middle" fill="#99f6e4" fontSize="24" fontWeight="900">
              PRESISI TINGGI ✓
            </text>
            <text x="0" y="262" textAnchor="middle" fill="#cbd5e1" fontSize="23" fontWeight="600">
              Kontrol setir halus
            </text>
          </g>

          {/* Right Card: KAKI = TENAGA */}
          <g transform="translate(785, 920)">
            <rect x="-210" y="-340" width="420" height="680" rx="44" fill="#0d1d42" stroke={brandColor} strokeWidth="5" />
            {/* Force Rings */}
            <circle cx="0" cy="-90" r="128" fill="none" stroke={brandColor} strokeWidth="3" opacity="0.25" />
            <circle cx="0" cy="-90" r="90" fill="none" stroke={brandColor} strokeWidth="3" strokeDasharray="8 8" opacity="0.5" />
            <CleanSideShoeIcon cx={-8} cy={-95} scale={1.55} accent="#0ea5e9" />

            <text x="0" y="130" textAnchor="middle" fill={brandColor} fontSize="34" fontWeight="900">
              KAKI
            </text>
            <rect x="-140" y="160" width="280" height="54" rx="27" fill="#422006" />
            <text x="0" y="196" textAnchor="middle" fill={brandColor} fontSize="24" fontWeight="900">
              TENAGA KUAT ✓
            </text>
            <text x="0" y="262" textAnchor="middle" fill="#cbd5e1" fontSize="23" fontWeight="600">
              Injak rem &amp; gas
            </text>
          </g>
        </g>
      )}

      {/* ==================== BEAT B: ICONIC KURZGESAGT EARTH + COMMENT CTA ==================== */}
      {earthOpacity > 0.01 && (
        <g opacity={earthOpacity}>
          <KurzgesagtEarth cx={540} cy={835} r={260} clipId="earth-s5-outro" />

          {/* Sleek Comment CTA Pill (No random bird!) */}
          <g transform={`translate(540, ${1355 + ctaBounce})`}>
            <rect x="-360" y="-54" width="720" height="108" rx="54" fill="#0f1d45" stroke={brandColor} strokeWidth="5" />
            <text x="0" y="12" textAnchor="middle" fill="#ffffff" fontSize="30" fontWeight="900" letterSpacing="1.2">
              TULIS ANOMALI NEXT DI KOMEN ↓
            </text>
          </g>
        </g>
      )}
    </svg>
  );
};

// =============================================================================
// MAIN SCENE ROUTER
// =============================================================================
export const KurzgesagtSceneCanvas: React.FC<{
  sceneType: KurzSceneType;
  brandColor: string;
  durationInFrames?: number;
  sceneData?: DynamicSceneData;
  onScreenText?: string;
  voiceover?: string;
}> = ({
  sceneType,
  brandColor,
  durationInFrames = 210,
  sceneData,
  onScreenText,
  voiceover,
}) => {
  switch (sceneType) {
    // 7 Universal Dynamic Kurzgesagt Scenes (ANY topic prompt!)
    case "world_rule_change":
      return (
        <DynamicWorldRuleScene
          brandColor={brandColor}
          sceneData={sceneData}
          onScreenText={onScreenText}
        />
      );
    case "city_physics_scene":
      return (
        <DynamicCityPhysicsScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
          sceneData={sceneData}
          onScreenText={onScreenText}
          voiceover={voiceover}
        />
      );
    case "human_anatomy_scan":
      return (
        <DynamicHumanAnatomyScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
          sceneData={sceneData}
          onScreenText={onScreenText}
        />
      );
    case "blueprint_mechanism":
      return (
        <DynamicBlueprintMechanismScene
          brandColor={brandColor}
          sceneData={sceneData}
          onScreenText={onScreenText}
        />
      );
    case "fact_data_chart":
      return (
        <DynamicFactDataChartScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
          sceneData={sceneData}
          onScreenText={onScreenText}
        />
      );
    case "versus_comparison":
      return (
        <DynamicVersusComparisonScene
          brandColor={brandColor}
          sceneData={sceneData}
        />
      );
    case "cosmic_earth_outro":
      return (
        <DynamicCosmicOutroScene
          brandColor={brandColor}
          sceneData={sceneData}
        />
      );

    // 5 Bespoke Car-Driving Anomaly Scenes (existing job preserved 100%)
    case "anomaly_world_zoom":
    case "cartoon_drive_feet":
      return (
        <AnomalyWorldZoomScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
        />
      );
    case "anomaly_car_blueprint":
    case "cartoon_upside_car":
      return (
        <AnomalyCarBlueprintScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
        />
      );
    case "anomaly_nerve_race":
    case "cartoon_brain_nerve":
      return (
        <AnomalyNerveRaceScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
        />
      );
    case "anomaly_braking_street":
    case "cartoon_buff_legs":
      return (
        <AnomalyBrakingStreetScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
        />
      );
    case "anomaly_outro_hands":
    case "cartoon_outro_cta":
    default:
      return (
        <AnomalyOutroHandsScene
          brandColor={brandColor}
          durationInFrames={durationInFrames}
        />
      );
  }
};
