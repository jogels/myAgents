import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type CartoonSceneType =
  | "cartoon_drive_feet"
  | "cartoon_upside_car"
  | "cartoon_brain_nerve"
  | "cartoon_buff_legs"
  | "cartoon_host_talk"
  | "cartoon_world_chaos"
  | "cartoon_fact_board"
  | "cartoon_outro_cta";

export function detectCartoonScene(
  explicitType: string | undefined,
  text: string,
  sceneIdx: number,
  totalScenes: number,
): CartoonSceneType {
  const valid: CartoonSceneType[] = [
    "cartoon_drive_feet",
    "cartoon_upside_car",
    "cartoon_brain_nerve",
    "cartoon_buff_legs",
    "cartoon_host_talk",
    "cartoon_world_chaos",
    "cartoon_fact_board",
    "cartoon_outro_cta",
  ];
  if (explicitType && valid.includes(explicitType as CartoonSceneType)) {
    return explicitType as CartoonSceneType;
  }
  const lower = text.toLowerCase();
  if (/komen|subscribe|next|anomali.*lagi|tulis di|pendapat/.test(lower) || sceneIdx === totalScenes - 1) {
    return "cartoon_outro_cta";
  }
  if (/ngopi|kopi|santai|bayangin|wajib nyetir|pakai kaki/.test(lower) && sceneIdx === 0) {
    return "cartoon_drive_feet";
  }
  if (/pabrik|desain|setir pindah|pedal|piano|insinyur|mobil terbalik/.test(lower)) {
    return "cartoon_upside_car";
  }
  if (/saraf|otak|medis|reaksi|detik|warung|rem|kebablasan/.test(lower)) {
    return "cartoon_brain_nerve";
  }
  if (/betis|kekar|atlet|kaos kaki|bau|macet|tambal ban|otot/.test(lower)) {
    return "cartoon_buff_legs";
  }
  if (/fakta|data|riset|ilmiah|persen|menurut/.test(lower)) {
    return "cartoon_fact_board";
  }
  if (/kota|dunia|semua orang|kacau|jalanan/.test(lower)) {
    return "cartoon_world_chaos";
  }
  return "cartoon_host_talk";
}

const INK = "#1b1626";

/** Reusable animated bright cartoon sky with drifting puffy clouds & spinning sun */
const CartoonSkyBg: React.FC<{
  topColor?: string;
  bottomColor?: string;
  showSun?: boolean;
}> = ({ topColor = "#38bdf8", bottomColor = "#bae6fd", showSun = true }) => {
  const frame = useCurrentFrame();
  const c1 = ((frame * 1.8) % 1320) - 180;
  const c2 = ((frame * 1.1 + 520) % 1320) - 180;
  const sunRot = frame * 0.9;

  return (
    <g>
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={topColor} />
          <stop offset="100%" stopColor={bottomColor} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="1080" height="1920" fill="url(#skyGrad)" />

      {showSun && (
        <g transform={`translate(900, 260) rotate(${sunRot})`}>
          {Array.from({ length: 10 }).map((_, i) => (
            <rect
              key={i}
              x="-10"
              y="-125"
              width="20"
              height="36"
              rx="10"
              fill="#fde047"
              stroke={INK}
              strokeWidth="5"
              transform={`rotate(${i * 36})`}
            />
          ))}
          <circle cx="0" cy="0" r="74" fill="#fde047" stroke={INK} strokeWidth="8" />
          <circle cx="-18" cy="-16" r="14" fill="#fef9c3" opacity="0.7" />
        </g>
      )}

      {/* Fluffy Cloud 1 */}
      <g transform={`translate(${c1}, 310)`}>
        <path
          d="M 0 60 Q -15 20 30 20 Q 45 -25 100 -15 Q 150 -25 170 20 Q 210 20 200 60 Z"
          fill="#ffffff"
          stroke={INK}
          strokeWidth="7"
          strokeLinejoin="round"
        />
      </g>

      {/* Fluffy Cloud 2 */}
      <g transform={`translate(${c2}, 470) scale(0.82)`}>
        <path
          d="M 0 60 Q -15 20 30 20 Q 45 -25 100 -15 Q 150 -25 170 20 Q 210 20 200 60 Z"
          fill="#ffffff"
          stroke={INK}
          strokeWidth="7"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
};

/** Reusable Expressive 2D Cartoon Character Head (Tahilalats / Odd1sOut comic ink style) */
const CartoonHead: React.FC<{
  x: number;
  y: number;
  scale?: number;
  mood?: "happy" | "shocked" | "confused" | "cool" | "smug" | "laugh";
  shirtColor?: string;
  talking?: boolean;
}> = ({
  x,
  y,
  scale = 1,
  mood = "happy",
  shirtColor = "#facc15",
  talking = true,
}) => {
  const frame = useCurrentFrame();
  const blink = frame % 72 > 68;
  const mouthH = talking ? 10 + Math.abs(Math.sin(frame / 2.4)) * 28 : 10;
  const headTilt = Math.sin(frame / 10) * 3.5;

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale}) rotate(${headTilt})`}>
      {/* Neck & T-Shirt */}
      <rect x="-26" y="72" width="52" height="44" rx="14" fill="#fed7aa" stroke={INK} strokeWidth="7" />
      <path
        d="M -118 220 C -115 115 -72 98 0 98 C 72 98 115 115 118 220 Z"
        fill={shirtColor}
        stroke={INK}
        strokeWidth="8"
        strokeLinejoin="round"
      />
      {/* Shirt collar */}
      <path d="M -38 100 Q 0 132 38 100" fill="none" stroke={INK} strokeWidth="7" />

      {/* Ears */}
      <circle cx="-94" cy="4" r="22" fill="#fed7aa" stroke={INK} strokeWidth="7" />
      <circle cx="94" cy="4" r="22" fill="#fed7aa" stroke={INK} strokeWidth="7" />

      {/* Head shape */}
      <rect x="-92" y="-102" width="184" height="190" rx="82" fill="#ffedd5" stroke={INK} strokeWidth="8" />
      {/* Cheek blush */}
      <ellipse cx="-54" cy="22" rx="16" ry="9" fill="#fda4af" opacity="0.65" />
      <ellipse cx="54" cy="22" rx="16" ry="9" fill="#fda4af" opacity="0.65" />

      {/* Spiky Cartoon Hair */}
      <path
        d="M -94 -28 C -98 -105 -45 -136 8 -126 C 40 -148 92 -118 96 -34 C 72 -68 42 -66 14 -82 C -14 -60 -58 -68 -94 -28 Z"
        fill="#27272a"
        stroke={INK}
        strokeWidth="8"
        strokeLinejoin="round"
      />

      {/* Eyes / Sunglasses */}
      {mood === "cool" ? (
        <g>
          <rect x="-74" y="-36" width="64" height="42" rx="14" fill="#18181b" stroke={INK} strokeWidth="7" />
          <rect x="10" y="-36" width="64" height="42" rx="14" fill="#18181b" stroke={INK} strokeWidth="7" />
          <line x1="-10" y1="-18" x2="10" y2="-18" stroke={INK} strokeWidth="7" />
          <line x1="-60" y1="-24" x2="-40" y2="-8" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.65" />
          <line x1="24" y1="-24" x2="44" y2="-8" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.65" />
        </g>
      ) : mood === "laugh" ? (
        <g>
          <path d="M -56 -12 Q -36 -34 -16 -12" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
          <path d="M 16 -12 Q 36 -34 56 -12" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          {/* Left & Right Eyes */}
          <ellipse
            cx="-34"
            cy="-16"
            rx={mood === "shocked" ? 24 : 18}
            ry={blink ? 3 : mood === "shocked" ? 26 : 21}
            fill="#ffffff"
            stroke={INK}
            strokeWidth="6"
          />
          <ellipse
            cx="34"
            cy="-16"
            rx={mood === "shocked" ? 24 : 18}
            ry={blink ? 3 : mood === "shocked" ? 26 : 21}
            fill="#ffffff"
            stroke={INK}
            strokeWidth="6"
          />
          {!blink && (
            <>
              <circle cx={-30 + Math.sin(frame / 14) * 4} cy="-14" r={mood === "shocked" ? 7 : 9} fill={INK} />
              <circle cx={38 + Math.sin(frame / 14) * 4} cy="-14" r={mood === "shocked" ? 7 : 9} fill={INK} />
              <circle cx="-35" cy="-21" r="4" fill="#ffffff" />
              <circle cx="33" cy="-21" r="4" fill="#ffffff" />
            </>
          )}
          {/* Eyebrows */}
          {mood === "confused" ? (
            <>
              <path d="M -56 -50 Q -34 -62 -14 -46" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
              <path d="M 14 -40 Q 34 -46 56 -58" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
            </>
          ) : mood === "shocked" ? (
            <>
              <path d="M -58 -58 Q -34 -74 -12 -56" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
              <path d="M 12 -56 Q 34 -74 58 -58" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d="M -54 -48 Q -34 -56 -16 -46" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
              <path d="M 16 -46 Q 34 -56 54 -48" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
            </>
          )}
        </g>
      )}

      {/* Nose */}
      <path d="M -4 4 Q 10 12 -2 20" fill="none" stroke={INK} strokeWidth="5.5" strokeLinecap="round" />

      {/* Animated Mouth */}
      {mood === "shocked" ? (
        <ellipse cx="0" cy="48" rx="22" ry={18 + (mouthH % 16)} fill="#991b1b" stroke={INK} strokeWidth="7" />
      ) : mood === "confused" ? (
        <path d="M -26 48 Q -8 38 8 50 Q 22 58 32 42" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      ) : (
        <g>
          <path
            d={`M -34 36 Q 0 ${42 + mouthH * 1.4} 34 36 Z`}
            fill="#991b1b"
            stroke={INK}
            strokeWidth="7"
            strokeLinejoin="round"
          />
          <path d="M -26 37 L 26 37 L 22 46 L -22 46 Z" fill="#ffffff" />
        </g>
      )}

      {/* Sweat drop when shocked/confused */}
      {(mood === "shocked" || mood === "confused") && (
        <path
          d="M 102 -64 C 118 -38 118 -18 102 -18 C 86 -18 86 -38 102 -64 Z"
          fill="#38bdf8"
          stroke={INK}
          strokeWidth="5"
          transform={`translate(0, ${(frame % 16) * 1.4})`}
        />
      )}
    </g>
  );
};

// =============================================================================
// SCENE 1: Goofy Cartoon Driver Steering with BARE FEET While Sipping Iced Coffee!
// =============================================================================
const CartoonDriveFeetScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const roadShift = (frame * 24) % 180;
  const wheelTurn = Math.sin(frame / 6) * 24;
  const carBounce = Math.sin(frame / 3.5) * 7;
  const sipBounce = Math.sin(frame / 8) * 12;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <CartoonSkyBg topColor="#0ea5e9" bottomColor="#e0f2fe" />

      {/* Passing Cartoon Hills & Trees through Windshield */}
      <path d="M 0 740 Q 270 610 540 730 T 1080 710 L 1080 1120 L 0 1120 Z" fill="#4ade80" stroke={INK} strokeWidth="8" />
      {[0, 1, 2, 3].map((i) => {
        const tx = 1180 - ((frame * 14 + i * 330) % 1380);
        return (
          <g key={i} transform={`translate(${tx}, 650)`}>
            <rect x="-14" y="20" width="28" height="75" fill="#92400e" stroke={INK} strokeWidth="6" />
            <circle cx="0" cy="-10" r="56" fill="#22c55e" stroke={INK} strokeWidth="7" />
          </g>
        );
      })}

      {/* Highway Road Outside */}
      <polygon points="360,720 720,720 1080,1180 0,1180" fill="#475569" stroke={INK} strokeWidth="8" />
      {[0, 1, 2, 3].map((i) => {
        const ry = 740 + ((i * 115 + roadShift) % 440);
        const s = (ry - 700) / 450;
        return (
          <rect
            key={i}
            x={540 - 10 * s}
            y={ry}
            width={20 * s + 6}
            height={48 * s + 10}
            rx="6"
            fill="#fde047"
            stroke={INK}
            strokeWidth="4"
          />
        );
      })}

      {/* Car Interior Frame & Dashboard */}
      <g transform={`translate(0, ${carBounce})`}>
        {/* Windshield Side Pillars */}
        <polygon points="0,0 115,0 60,1150 0,1150" fill="#334155" stroke={INK} strokeWidth="8" />
        <polygon points="1080,0 965,0 1020,1150 1080,1150" fill="#334155" stroke={INK} strokeWidth="8" />

        {/* Rearview Mirror with Fuzzy Dice */}
        <rect x="425" y="175" width="230" height="58" rx="18" fill="#1e293b" stroke={INK} strokeWidth="7" />
        <line x1="540" y1="233" x2="540" y2="310" stroke={INK} strokeWidth="5" />
        <rect
          x="512"
          y="296"
          width="56"
          height="56"
          rx="12"
          fill={brandColor}
          stroke={INK}
          strokeWidth="6"
          transform={`rotate(${Math.sin(frame / 6) * 16}, 540, 233)`}
        />

        {/* Cartoon Driver Sitting Relaxed with Sunglasses & Iced Coffee */}
        <CartoonHead x={755} y={840} scale={1.45} mood="cool" shirtColor={brandColor} />

        {/* Driver's Hands Holding Iced Coffee Cup! */}
        <g transform={`translate(765, ${1085 + sipBounce})`}>
          {/* Arm */}
          <path d="M 105 90 Q 70 40 35 15" fill="none" stroke="#ffedd5" strokeWidth="38" strokeLinecap="round" />
          <path d="M 105 90 Q 70 40 35 15" fill="none" stroke={INK} strokeWidth="48" strokeLinecap="round" opacity="0.2" />
          {/* Iced Coffee Cup */}
          <polygon points="-38,-62 38,-62 28,55 -28,55" fill="#d97706" stroke={INK} strokeWidth="7" />
          <path d="M -42 -62 Q 0 -100 42 -62 Z" fill="#fef3c7" stroke={INK} strokeWidth="7" />
          <line x1="8" y1="-125" x2="2" y2="-52" stroke="#ef4444" strokeWidth="10" strokeLinecap="round" />
          {/* Cartoon Hand gripping cup */}
          <ellipse cx="26" cy="4" rx="26" ry="22" fill="#ffedd5" stroke={INK} strokeWidth="7" />
          <text x="0" y="18" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900">
            KOPI
          </text>
        </g>

        {/* Colorful Car Dashboard */}
        <path
          d="M -20 1120 Q 540 1015 1100 1120 L 1100 1940 L -20 1940 Z"
          fill="#1e293b"
          stroke={INK}
          strokeWidth="10"
        />
        {/* Speedometer Gauge */}
        <circle cx="290" cy="1210" r="82" fill="#0f172a" stroke={brandColor} strokeWidth="8" />
        <line
          x1="290"
          y1="1210"
          x2={290 + Math.cos((-2.2 + Math.sin(frame / 4) * 0.4)) * 60}
          y2={1210 + Math.sin((-2.2 + Math.sin(frame / 4) * 0.4)) * 60}
          stroke="#ef4444"
          strokeWidth="8"
          strokeLinecap="round"
        />

        {/* Rotating Cartoon Steering Wheel */}
        <g transform={`translate(370, 1280) rotate(${wheelTurn})`}>
          <circle cx="0" cy="0" r="185" fill="none" stroke="#334155" strokeWidth="38" />
          <circle cx="0" cy="0" r="185" fill="none" stroke={INK} strokeWidth="48" opacity="0.25" />
          <circle cx="0" cy="0" r="185" fill="none" stroke="#f8fafc" strokeWidth="8" strokeDasharray="38 30" />
          <line x1="-165" y1="0" x2="165" y2="0" stroke="#64748b" strokeWidth="30" strokeLinecap="round" />
          <line x1="0" y1="0" x2="0" y2="165" stroke="#64748b" strokeWidth="30" strokeLinecap="round" />
          <circle cx="0" cy="0" r="52" fill={brandColor} stroke={INK} strokeWidth="8" />
          <text x="0" y="11" textAnchor="middle" fill={INK} fontSize="26" fontWeight="900">
            BEEP
          </text>
        </g>

        {/* TWO HILARIOUS CARTOON BARE FEET STEERING THE WHEEL!! */}
        <g transform={`translate(250, ${1140 + Math.sin(frame / 6) * 20}) rotate(${-18 + wheelTurn * 0.4})`}>
          {/* Left Leg & Foot */}
          <path d="M -20 320 L -10 80" stroke="#3b82f6" strokeWidth="62" strokeLinecap="round" />
          <ellipse cx="0" cy="20" rx="44" ry="78" fill="#ffedd5" stroke={INK} strokeWidth="8" />
          <circle cx="-28" cy="-64" r="14" fill="#ffedd5" stroke={INK} strokeWidth="6" />
          <circle cx="-6" cy="-74" r="15" fill="#ffedd5" stroke={INK} strokeWidth="6" />
          <circle cx="16" cy="-68" r="13" fill="#ffedd5" stroke={INK} strokeWidth="6" />
          <circle cx="34" cy="-54" r="11" fill="#ffedd5" stroke={INK} strokeWidth="6" />
        </g>

        <g transform={`translate(490, ${1150 - Math.sin(frame / 6) * 20}) rotate(${18 + wheelTurn * 0.4})`}>
          {/* Right Leg & Foot */}
          <path d="M 20 320 L 10 80" stroke="#3b82f6" strokeWidth="62" strokeLinecap="round" />
          <ellipse cx="0" cy="20" rx="44" ry="78" fill="#ffedd5" stroke={INK} strokeWidth="8" />
          <circle cx="28" cy="-64" r="14" fill="#ffedd5" stroke={INK} strokeWidth="6" />
          <circle cx="6" cy="-74" r="15" fill="#ffedd5" stroke={INK} strokeWidth="6" />
          <circle cx="-16" cy="-68" r="13" fill="#ffedd5" stroke={INK} strokeWidth="6" />
          <circle cx="-34" cy="-54" r="11" fill="#ffedd5" stroke={INK} strokeWidth="6" />
        </g>

        {/* Comic Sound Burst "SANTUY!" */}
        <g transform={`translate(185, 920) rotate(-10) scale(${0.95 + Math.sin(frame / 5) * 0.08})`}>
          <polygon
            points="0,-68 24,-28 74,-40 44,0 84,36 28,32 10,74 -22,34 -76,42 -42,2 -72,-38 -20,-28"
            fill={brandColor}
            stroke={INK}
            strokeWidth="7"
          />
          <text x="0" y="10" textAnchor="middle" fill={INK} fontSize="28" fontWeight="900">
            SANTUY!
          </text>
        </g>
      </g>
    </svg>
  );
};

// =============================================================================
// SCENE 2: Confused Cartoon Engineer + Upside-Down Car ("Main Piano" Pedals!)
// =============================================================================
const CartoonUpsideCarScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 12, stiffness: 120 } });
  const keyPress = Math.floor(frame / 6) % 3;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      {/* Bright Warm Studio Workshop Background */}
      <rect x="0" y="0" width="1080" height="1920" fill="#fef3c7" />
      <rect x="0" y="1140" width="1080" height="780" fill="#fde68a" stroke={INK} strokeWidth="8" />
      {/* Blueprint Wall Poster */}
      <rect x="70" y="390" width="940" height="580" rx="34" fill="#1d4ed8" stroke={INK} strokeWidth="10" />
      <g opacity="0.22">
        {Array.from({ length: 12 }).map((_, i) => (
          <line key={`v${i}`} x1={70 + i * 80} y1="390" x2={70 + i * 80} y2="970" stroke="#ffffff" strokeWidth="3" />
        ))}
        {Array.from({ length: 7 }).map((_, i) => (
          <line key={`h${i}`} x1="70" y1={390 + i * 85} x2="1010" y2={390 + i * 85} stroke="#ffffff" strokeWidth="3" />
        ))}
      </g>
      <text x="540" y="455" textAnchor="middle" fill="#fde047" fontSize="34" fontFamily="monospace" fontWeight="900">
        BLUEPRINT MOBIL ANOMALI v2.0
      </text>

      {/* Hilarious Piano-Style Pedals Mounted on Top Dashboard! */}
      <g transform={`translate(540, 620) scale(${pop})`}>
        <rect x="-320" y="-110" width="640" height="170" rx="24" fill="#0f172a" stroke="#ffffff" strokeWidth="6" />
        {[
          { x: -200, label: "KOPLING", color: "#38bdf8" },
          { x: 0, label: "REM", color: "#ef4444" },
          { x: 200, label: "GAS!", color: "#22c55e" },
        ].map((p, idx) => {
          const pressed = keyPress === idx;
          return (
            <g key={p.label} transform={`translate(${p.x}, ${pressed ? 16 : 0})`}>
              <rect
                x="-74"
                y="-76"
                width="148"
                height="112"
                rx="16"
                fill={p.color}
                stroke={INK}
                strokeWidth="7"
              />
              <text x="0" y="-12" textAnchor="middle" fill="#ffffff" fontSize="26" fontWeight="900">
                {p.label}
              </text>
            </g>
          );
        })}
        {/* Arrows pointing UP & DOWN */}
        <text x="0" y="115" textAnchor="middle" fill="#ffffff" fontSize="28" fontWeight="900">
          🎹 PEDAL DI ATAS (PAKE TANGAN!)
        </text>
        <text x="0" y="210" textAnchor="middle" fill={brandColor} fontSize="30" fontWeight="900">
          🦶 SETIR DI LANTAI (PAKE KAKI!)
        </text>
      </g>

      {/* Confused Cartoon Engineer Scratching Head */}
      <CartoonHead x={310} y={1205} scale={1.55} mood="confused" shirtColor="#f97316" />

      {/* Floating "?" Marks */}
      {[0, 1, 2].map((i) => {
        const yOff = Math.sin(frame / 6 + i * 2) * 18;
        return (
          <text
            key={i}
            x={160 + i * 165}
            y={1045 + yOff}
            fill="#ef4444"
            stroke={INK}
            strokeWidth="4"
            fontSize={72 + i * 10}
            fontWeight="900"
          >
            ?
          </text>
        );
      })}

      {/* Cartoon Comic Speech Bubble */}
      <g transform={`translate(765, ${1165 + Math.sin(frame / 7) * 8})`}>
        <rect x="-215" y="-95" width="430" height="165" rx="34" fill="#ffffff" stroke={INK} strokeWidth="8" />
        <polygon points="-160,70 -220,120 -110,70" fill="#ffffff" stroke={INK} strokeWidth="8" strokeLinejoin="round" />
        <text x="0" y="-22" textAnchor="middle" fill={INK} fontSize="34" fontWeight="900">
          &quot;NGEBUT KOK
        </text>
        <text x="0" y="28" textAnchor="middle" fill="#ef4444" fontSize="36" fontWeight="900">
          KAYAK MAIN PIANO?!&quot;
        </text>
      </g>
    </svg>
  );
};

// =============================================================================
// SCENE 3: Real Biology Fact (Brain → Hand vs Foot Nerve) + Car Swerving to Warung!
// =============================================================================
const CartoonBrainNerveScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const handSignal = Math.min((frame % 45) / 14, 1);
  const footSignal = Math.min((frame % 45) / 38, 1);
  const carSlide = interpolate(frame % 75, [0, 55, 75], [-180, 590, 590]);
  const sellerJump = Math.abs(Math.sin(frame / 4)) * 28;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      {/* Top Panel: Fun Biology Fact (Bright Mint Background) */}
      <rect x="0" y="0" width="1080" height="960" fill="#d1fae5" />
      {/* Bottom Panel: Comedy Street Warung Bakso Scene */}
      <rect x="0" y="960" width="1080" height="960" fill="#bae6fd" />
      <line x1="0" y1="960" x2="1080" y2="960" stroke={INK} strokeWidth="14" />

      {/* TOP PANEL: Cartoon Body Silhouette + Glowing Nerve Path */}
      <g transform="translate(270, 510)">
        {/* Cartoon Head with Pink Brain */}
        <circle cx="0" cy="-160" r="76" fill="#ffedd5" stroke={INK} strokeWidth="8" />
        <ellipse cx="0" cy="-170" rx="44" ry="30" fill="#f472b6" stroke={INK} strokeWidth="6" />
        {/* Torso */}
        <rect x="-52" y="-82" width="104" height="200" rx="34" fill="#38bdf8" stroke={INK} strokeWidth="8" />
        {/* Arm pointing right */}
        <path d="M 52 -35 L 185 -35" stroke="#ffedd5" strokeWidth="36" strokeLinecap="round" />
        <path d="M 52 -35 L 185 -35" stroke={INK} strokeWidth="48" strokeLinecap="round" opacity="0.18" />
        {/* Long Leg pointing down */}
        <path d="M 0 118 L 0 355" stroke="#1e3a8a" strokeWidth="44" strokeLinecap="round" />

        {/* Fast Nerve Impulse: Brain -> Hand */}
        <path d="M 0 -160 L 0 -35 L 180 -35" fill="none" stroke="#10b981" strokeWidth="12" strokeDasharray="14 10" />
        <circle
          cx={handSignal < 0.4 ? 0 : (handSignal - 0.4) * 300}
          cy={handSignal < 0.4 ? -160 + handSignal * 312 : -35}
          r="18"
          fill="#22c55e"
          stroke={INK}
          strokeWidth="5"
        />

        {/* Slow Nerve Impulse: Brain -> Foot */}
        <path d="M -14 -160 L -14 355" fill="none" stroke="#ef4444" strokeWidth="12" strokeDasharray="14 10" />
        <circle
          cx="-14"
          cy={-160 + footSignal * 515}
          r="18"
          fill="#ef4444"
          stroke={INK}
          strokeWidth="5"
        />
      </g>

      {/* Fact Comparison Cards on Right */}
      <g transform="translate(745, 510)">
        <rect x="-220" y="-165" width="440" height="145" rx="28" fill="#ffffff" stroke={INK} strokeWidth="8" />
        <text x="0" y="-108" textAnchor="middle" fill="#059669" fontSize="32" fontWeight="900">
          ✋ OTAK → TANGAN
        </text>
        <text x="0" y="-54" textAnchor="middle" fill={INK} fontSize="44" fontWeight="900">
          ± 0.25 DETIK ⚡
        </text>

        <rect x="-220" y="15" width="440" height="165" rx="28" fill="#fee2e2" stroke="#ef4444" strokeWidth="8" />
        <text x="0" y="74" textAnchor="middle" fill="#dc2626" fontSize="32" fontWeight="900">
          🦶 OTAK → KAKI
        </text>
        <text x="0" y="130" textAnchor="middle" fill={INK} fontSize="42" fontWeight="900">
          +0.5 DETIK TELAT!
        </text>
      </g>

      {/* BOTTOM PANEL: Cartoon Car Swerving into "WARUNG BAKSO"! */}
      <rect x="0" y="1340" width="1080" height="580" fill="#64748b" stroke={INK} strokeWidth="8" />
      {/* Warung Bakso Tent */}
      <g transform="translate(830, 1185)">
        <rect x="-175" y="-40" width="350" height="230" rx="14" fill="#fef08a" stroke={INK} strokeWidth="8" />
        <polygon points="-200,-40 200,-40 175,-125 -175,-125" fill="#ef4444" stroke={INK} strokeWidth="8" />
        <rect x="-155" y="-105" width="310" height="50" rx="10" fill="#ffffff" stroke={INK} strokeWidth="6" />
        <text x="0" y="-71" textAnchor="middle" fill="#dc2626" fontSize="30" fontWeight="900">
          WARUNG BAKSO
        </text>
        {/* Shocked Warung Seller Jumping! */}
        <CartoonHead x={0} y={70 - sellerJump} scale={0.72} mood="shocked" shirtColor="#22c55e" />
      </g>

      {/* Cartoon Car Skidding Too Late! */}
      <g transform={`translate(${carSlide}, 1350) rotate(${carSlide > 480 ? -8 : 0})`}>
        <rect x="-150" y="-70" width="300" height="105" rx="34" fill={brandColor} stroke={INK} strokeWidth="9" />
        <path d="M -95 -70 L -50 -145 L 65 -145 L 110 -70 Z" fill="#e0f2fe" stroke={INK} strokeWidth="9" />
        <circle cx="-86" cy="40" r="38" fill="#1e293b" stroke={INK} strokeWidth="8" />
        <circle cx="86" cy="40" r="38" fill="#1e293b" stroke={INK} strokeWidth="8" />
        <circle cx="-86" cy="40" r="14" fill="#e2e8f0" />
        <circle cx="86" cy="40" r="14" fill="#e2e8f0" />
        <text x="0" y="-10" textAnchor="middle" fill={INK} fontSize="28" fontWeight="900">
          CIITTT!!
        </text>
      </g>
    </svg>
  );
};

// =============================================================================
// SCENE 4: Comedy Side Effects — Buff Bodybuilder Calves + Stinky Socks Cloud!
// =============================================================================
const CartoonBuffLegsScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const flexPulse = 1 + Math.abs(Math.sin(frame / 5)) * 0.14;
  const stinkWave = Math.sin(frame / 4) * 16;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <CartoonSkyBg topColor="#f472b6" bottomColor="#fef08a" showSun={false} />
      <rect x="0" y="1310" width="1080" height="610" fill="#4ade80" stroke={INK} strokeWidth="8" />

      {/* Left: Cartoon Guy with COMICALLY GIGANTIC MUSCULAR CALVES! */}
      <g transform="translate(360, 740)">
        <CartoonHead x={0} y={-80} scale={1.25} mood="happy" shirtColor={brandColor} />
        {/* Shorts */}
        <rect x="-85" y="185" width="170" height="90" rx="22" fill="#1d4ed8" stroke={INK} strokeWidth="8" />
        {/* Giant Buff Calves Flexing! */}
        <g transform={`scale(${flexPulse}, 1)`}>
          <ellipse cx="-55" cy="405" rx="72" ry="118" fill="#fed7aa" stroke={INK} strokeWidth="9" />
          <ellipse cx="55" cy="405" rx="72" ry="118" fill="#fed7aa" stroke={INK} strokeWidth="9" />
          {/* Muscle Highlight Curves */}
          <path d="M -85 375 Q -55 345 -25 385" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
          <path d="M 25 385 Q 55 345 85 375" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        </g>
        {/* Socks */}
        <rect x="-82" y="510" width="60" height="82" rx="18" fill="#ffffff" stroke={INK} strokeWidth="8" />
        <rect x="22" y="510" width="60" height="82" rx="18" fill="#ffffff" stroke={INK} strokeWidth="8" />
        <line x1="-82" y1="534" x2="-22" y2="534" stroke="#ef4444" strokeWidth="8" />
        <line x1="22" y1="534" x2="82" y2="534" stroke="#ef4444" strokeWidth="8" />
      </g>

      {/* Green Wavy Stink Cloud Rising from Socks! */}
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M ${480 + i * 52} 1280 Q ${450 + i * 52 + stinkWave} 1120 ${510 + i * 52} 960 T ${490 + i * 52 - stinkWave} 680`}
          fill="none"
          stroke="#22c55e"
          strokeWidth="16"
          strokeLinecap="round"
          opacity="0.72"
        />
      ))}

      {/* Right: Shocked Passenger Pinching Nose! */}
      <g transform="translate(825, 920)">
        <CartoonHead x={0} y={0} scale={1.15} mood="shocked" shirtColor="#a855f7" />
        <rect x="-155" y="-235" width="310" height="105" rx="28" fill="#ffffff" stroke={INK} strokeWidth="8" />
        <text x="0" y="-172" textAnchor="middle" fill="#16a34a" fontSize="34" fontWeight="900">
          &quot;BAU KAOS KAKI!!&quot;
        </text>
      </g>

      {/* Sparkle Star Badge "BETIS ATLET!" */}
      <g transform={`translate(210, 500) rotate(-12) scale(${flexPulse})`}>
        <rect x="-150" y="-44" width="300" height="88" rx="24" fill={brandColor} stroke={INK} strokeWidth="8" />
        <text x="0" y="12" textAnchor="middle" fill={INK} fontSize="34" fontWeight="900">
          🦵 BETIS KEKAR!
        </text>
      </g>
    </svg>
  );
};

// =============================================================================
// SCENE 5: Bright Cartoon Host Laughing & Pointing Down to Comments (Outro CTA)
// =============================================================================
const CartoonOutroCtaScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const rot = frame * 1.1;
  const bounce = Math.sin(frame / 4.5) * 16;

  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <rect x="0" y="0" width="1080" height="1920" fill="#fef08a" />
      {/* Rotating Comic Sunburst */}
      <g transform={`translate(540, 860) rotate(${rot})`} opacity="0.35">
        {Array.from({ length: 14 }).map((_, i) => (
          <polygon
            key={i}
            points="0,0 -48,-1200 48,-1200"
            fill="#f97316"
            transform={`rotate(${(i * 360) / 14})`}
          />
        ))}
      </g>

      {/* Comic Speech Bubble */}
      <g transform={`translate(540, ${495 + bounce * 0.4})`}>
        <rect x="-360" y="-110" width="720" height="205" rx="44" fill="#ffffff" stroke={INK} strokeWidth="10" />
        <polygon points="-30,95 0,155 40,95" fill="#ffffff" stroke={INK} strokeWidth="10" strokeLinejoin="round" />
        <text x="0" y="-28" textAnchor="middle" fill={INK} fontSize="42" fontWeight="900">
          ANOMALI ANEH APA LAGI
        </text>
        <text x="0" y="34" textAnchor="middle" fill="#ea580c" fontSize="44" fontWeight="900">
          YANG MAU DIBAHAS NEXT?! 👇
        </text>
      </g>

      {/* Laughing Cartoon Host */}
      <CartoonHead x={540} y={960} scale={2.15} mood="laugh" shirtColor={brandColor} />

      {/* Bouncing Comment Arrow */}
      <g transform={`translate(540, ${1380 + bounce})`}>
        <rect x="-250" y="-45" width="500" height="90" rx="45" fill="#ef4444" stroke={INK} strokeWidth="9" />
        <text x="0" y="14" textAnchor="middle" fill="#ffffff" fontSize="38" fontWeight="900">
          💬 TULIS DI KOMEN!
        </text>
      </g>
    </svg>
  );
};

// =============================================================================
// REUSABLE GENERAL CARTOON SCENES (For any future Anomali / Comedy / Fact topic!)
// =============================================================================
const CartoonHostTalkScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <CartoonSkyBg topColor="#60a5fa" bottomColor="#fef9c3" />
      <path d="M 0 1200 Q 540 1080 1080 1200 L 1080 1920 L 0 1920 Z" fill="#4ade80" stroke={INK} strokeWidth="9" />
      <CartoonHead x={540} y={920 + Math.sin(frame / 7) * 10} scale={2.1} mood="happy" shirtColor={brandColor} />
    </svg>
  );
};

const CartoonFactBoardScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <rect x="0" y="0" width="1080" height="1920" fill="#e0f2fe" />
      <rect x="110" y="420" width="860" height="520" rx="34" fill="#14532d" stroke="#b45309" strokeWidth="22" />
      <text x="540" y="545" textAnchor="middle" fill="#fde047" fontSize="54" fontWeight="900">
        🧠 FAKTA NYATA!
      </text>
      <path
        d="M 220 790 L 380 710 L 540 760 L 720 620 L 850 650"
        fill="none"
        stroke="#4ade80"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray="900"
        strokeDashoffset={Math.max(900 - frame * 26, 0)}
      />
      <CartoonHead x={280} y={1180} scale={1.45} mood="happy" shirtColor={brandColor} />
    </svg>
  );
};

const CartoonWorldChaosScene: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <CartoonSkyBg topColor="#38bdf8" bottomColor="#fbcfe8" />
      {/* Colorful Cartoon City Buildings */}
      {[
        { x: 60, h: 420, w: 180, c: "#fb7185" },
        { x: 260, h: 520, w: 200, c: "#fbbf24" },
        { x: 490, h: 460, w: 210, c: "#34d399" },
        { x: 730, h: 540, w: 230, c: "#818cf8" },
      ].map((b, i) => (
        <rect
          key={i}
          x={b.x}
          y={1280 - b.h}
          width={b.w}
          height={b.h}
          rx="18"
          fill={b.c}
          stroke={INK}
          strokeWidth="8"
        />
      ))}
      <rect x="0" y="1260" width="1080" height="660" fill="#475569" stroke={INK} strokeWidth="9" />
      <CartoonHead x={310} y={1110 + Math.sin(frame / 5) * 14} scale={1.15} mood="shocked" shirtColor={brandColor} />
      <CartoonHead x={750} y={1120 - Math.sin(frame / 5) * 14} scale={1.15} mood="confused" shirtColor="#f43f5e" />
    </svg>
  );
};

export const CartoonSceneCanvas: React.FC<{
  sceneType: CartoonSceneType;
  brandColor: string;
}> = ({ sceneType, brandColor }) => {
  switch (sceneType) {
    case "cartoon_drive_feet":
      return <CartoonDriveFeetScene brandColor={brandColor} />;
    case "cartoon_upside_car":
      return <CartoonUpsideCarScene brandColor={brandColor} />;
    case "cartoon_brain_nerve":
      return <CartoonBrainNerveScene brandColor={brandColor} />;
    case "cartoon_buff_legs":
      return <CartoonBuffLegsScene brandColor={brandColor} />;
    case "cartoon_outro_cta":
      return <CartoonOutroCtaScene brandColor={brandColor} />;
    case "cartoon_fact_board":
      return <CartoonFactBoardScene brandColor={brandColor} />;
    case "cartoon_world_chaos":
      return <CartoonWorldChaosScene brandColor={brandColor} />;
    case "cartoon_host_talk":
    default:
      return <CartoonHostTalkScene brandColor={brandColor} />;
  }
};
