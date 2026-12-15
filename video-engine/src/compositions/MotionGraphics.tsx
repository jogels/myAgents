import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type VisualSceneType =
  | "hazard_steering"
  | "danger_glitch"
  | "reaction_chart"
  | "cctv_etle"
  | "code_terminal"
  | "growth_rocket"
  | "character_talk"
  | "cta_burst";

export function detectVisualType(
  explicitType: string | undefined,
  text: string,
  sceneIdx: number,
  totalScenes: number,
): VisualSceneType {
  const valid: VisualSceneType[] = [
    "hazard_steering",
    "danger_glitch",
    "reaction_chart",
    "cctv_etle",
    "code_terminal",
    "growth_rocket",
    "character_talk",
    "cta_burst",
  ];
  if (explicitType && valid.includes(explicitType as VisualSceneType)) {
    return explicitType as VisualSceneType;
  }

  const lower = text.toLowerCase();
  if (/etle|cctv|kamera|tilang|polisi|deteksi|radar|scan/.test(lower)) {
    return "cctv_etle";
  }
  if (/grafik|perbandingan|kecepatan|reaksi|detik|statistik|chart|persen|%/.test(lower)) {
    return "reaction_chart";
  }
  if (/setir|kaki|nyetir|motor|mobil|berkendara|jalan raya/.test(lower) && sceneIdx === 0) {
    return "hazard_steering";
  }
  if (/stop|save lives|cta|follow|share|utamakan|keselamatan|jangan lupa/.test(lower) || sceneIdx === totalScenes - 1) {
    return "cta_burst";
  }
  if (/glitch|bahaya|maut|nyawa|kecelakaan|awas|darurat|risiko/.test(lower)) {
    return "danger_glitch";
  }
  if (/kode|code|coding|program|server|developer|ai|tech|it|terminal/.test(lower)) {
    return "code_terminal";
  }
  if (/bisnis|omzet|cuan|profit|naik|roket|target|growth|klien/.test(lower)) {
    return "growth_rocket";
  }
  return "character_talk";
}

const GraphicStageBox: React.FC<{
  brandColor: string;
  accent?: string;
  children: React.ReactNode;
}> = ({ brandColor, accent, children }) => {
  const col = accent || brandColor;
  return (
    <div
      style={{
        width: 860,
        height: 540,
        borderRadius: 40,
        position: "relative",
        overflow: "hidden",
        background: `radial-gradient(circle at 50% 45%, ${col}24 0%, rgba(10, 15, 30, 0.94) 72%)`,
        border: `2.5px solid ${col}66`,
        boxShadow: `0 28px 80px rgba(0,0,0,0.65), 0 0 60px ${col}26`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </div>
  );
};

// 1. Animated Steering Wheel + Road Perspective + Warning Pulse
const HazardSteeringGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 11, stiffness: 130 } });
  const steerRot = Math.sin(frame / 4.5) * 28 + Math.cos(frame / 2.2) * 8;
  const roadOffset = (frame * 16) % 120;
  const footBounce = Math.sin(frame / 5) * 14;
  const warnPulse = 0.65 + Math.abs(Math.sin(frame / 6)) * 0.35;

  return (
    <GraphicStageBox brandColor={brandColor}>
      <svg viewBox="0 0 860 540" width="860" height="540">
        {/* Moving Highway Perspective */}
        <polygon points="340,260 520,260 760,540 100,540" fill="#111827" stroke={`${brandColor}55`} strokeWidth="3" />
        {[0, 1, 2, 3, 4].map((i) => {
          const y = 270 + ((i * 70 + roadOffset) % 290);
          const scale = (y - 250) / 290;
          return (
            <rect
              key={i}
              x={430 - 6 * scale}
              y={y}
              width={12 * scale + 3}
              height={32 * scale + 8}
              rx={4}
              fill={brandColor}
              opacity={0.85}
            />
          );
        })}

        {/* Speed Lines */}
        {[120, 190, 670, 740].map((x, idx) => {
          const y = ((frame * 22 + idx * 140) % 540);
          return (
            <line
              key={idx}
              x1={x}
              y1={y}
              x2={x}
              y2={y + 85}
              stroke={brandColor}
              strokeWidth="4"
              strokeLinecap="round"
              opacity={0.35}
            />
          );
        })}

        {/* Pulsing Hazard Rings */}
        <circle
          cx="430"
          cy="255"
          r={155 + Math.sin(frame / 5) * 16}
          fill="none"
          stroke="#ef4444"
          strokeWidth="4"
          strokeDasharray="18 14"
          opacity={warnPulse * 0.75}
        />

        {/* Rotating Steering Wheel */}
        <g transform={`translate(430, 260) scale(${pop}) rotate(${steerRot})`}>
          <circle cx="0" cy="0" r="122" fill="none" stroke="#e2e8f0" strokeWidth="24" />
          <circle cx="0" cy="0" r="122" fill="none" stroke={brandColor} strokeWidth="6" strokeDasharray="36 22" />
          <line x1="-112" y1="0" x2="112" y2="0" stroke="#94a3b8" strokeWidth="22" strokeLinecap="round" />
          <line x1="0" y1="0" x2="0" y2="112" stroke="#94a3b8" strokeWidth="22" strokeLinecap="round" />
          <circle cx="0" cy="0" r="34" fill="#1e293b" stroke={brandColor} strokeWidth="5" />
          <text x="0" y="9" textAnchor="middle" fill={brandColor} fontSize="24" fontWeight="900">
            !
          </text>
        </g>

        {/* Stylized Animated Foot Icon Pressing Top of Wheel */}
        <g transform={`translate(495, ${120 + footBounce}) rotate(-18)`}>
          <rect x="-34" y="-12" width="68" height="106" rx="30" fill="#f8fafc" stroke="#ef4444" strokeWidth="5" />
          <circle cx="-22" cy="-28" r="10" fill="#f8fafc" stroke="#ef4444" strokeWidth="3" />
          <circle cx="-4" cy="-34" r="11" fill="#f8fafc" stroke="#ef4444" strokeWidth="3" />
          <circle cx="15" cy="-30" r="10" fill="#f8fafc" stroke="#ef4444" strokeWidth="3" />
          <circle cx="30" cy="-20" r="8" fill="#f8fafc" stroke="#ef4444" strokeWidth="3" />
        </g>

        {/* Flashing Red X Prohibition Badge */}
        <g transform={`translate(220, 130) scale(${0.92 + Math.sin(frame / 4) * 0.1})`}>
          <circle cx="0" cy="0" r="54" fill="#ef4444" opacity={warnPulse} />
          <line x1="-22" y1="-22" x2="22" y2="22" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
          <line x1="22" y1="-22" x2="-22" y2="22" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
        </g>
      </svg>
    </GraphicStageBox>
  );
};

// 2. Danger Glitch + Pulsing Warning Triangle + Animated ECG Heartbeat Wave
const DangerGlitchGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 10, stiffness: 150 } });
  const glitchX = frame % 9 < 2 ? (frame % 2 === 0 ? 12 : -12) : 0;
  const pulseScale = 1 + Math.sin(frame / 3.5) * 0.08;
  const dashOffset = interpolate(frame, [0, 60], [600, 0], { extrapolateRight: "clamp" });

  return (
    <GraphicStageBox brandColor={brandColor} accent="#ef4444">
      <svg viewBox="0 0 860 540" width="860" height="540">
        {/* Glitch Scan Bars */}
        {[90, 175, 340, 445].map((y, idx) => (
          <rect
            key={idx}
            x={((frame * 35 + idx * 180) % 900) - 180}
            y={y}
            width={220 + idx * 35}
            height={idx % 2 === 0 ? 6 : 12}
            fill={idx % 2 === 0 ? "#ef4444" : brandColor}
            opacity={0.35}
          />
        ))}

        {/* Expanding Shockwave Rings */}
        {[0, 1, 2].map((ring) => {
          const rProgress = ((frame + ring * 18) % 54) / 54;
          return (
            <circle
              key={ring}
              cx="430"
              cy="220"
              r={70 + rProgress * 190}
              fill="none"
              stroke="#ef4444"
              strokeWidth="4"
              opacity={(1 - rProgress) * 0.75}
            />
          );
        })}

        {/* RGB Split Glitch Triangle */}
        <g transform={`translate(${430 + glitchX}, 220) scale(${pop * pulseScale})`}>
          <polygon
            points="0,-125 135,95 -135,95"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="8"
            transform="translate(-8, 0)"
            opacity="0.7"
          />
          <polygon
            points="0,-125 135,95 -135,95"
            fill="#ef444428"
            stroke="#ef4444"
            strokeWidth="12"
            strokeLinejoin="round"
          />
          <rect x="-12" y="-58" width="24" height="82" rx="10" fill={brandColor} />
          <circle cx="0" cy="54" r="14" fill={brandColor} />
        </g>

        {/* Animated ECG / Heartbeat Life Line */}
        <path
          d="M 60 445 L 230 445 L 270 445 L 300 375 L 335 495 L 370 405 L 400 445 L 520 445 L 555 385 L 590 485 L 625 420 L 660 445 L 800 445"
          fill="none"
          stroke="#ef4444"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="600"
          strokeDashoffset={dashOffset}
        />
        <text x="430" y="515" textAnchor="middle" fill="#fca5a5" fontSize="24" fontWeight="800" letterSpacing="4">
          HIGH RISK · CRITICAL HAZARD
        </text>
      </svg>
    </GraphicStageBox>
  );
};

// 3. Animated Comparison Bar Chart + Live Stopwatch Dial
const ReactionChartGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bar1 = spring({ frame: Math.max(frame - 6, 0), fps, config: { damping: 14, stiffness: 90 } });
  const bar2 = spring({ frame: Math.max(frame - 16, 0), fps, config: { damping: 12, stiffness: 80 } });
  const handAngle = (frame * 14) % 360;

  const h1 = Math.round(bar1 * 130);
  const h2 = Math.round(bar2 * 285);
  const val1 = (bar1 * 0.25).toFixed(2);
  const val2 = (bar2 * 0.72).toFixed(2);

  return (
    <GraphicStageBox brandColor={brandColor}>
      <svg viewBox="0 0 860 540" width="860" height="540">
        {/* Horizontal Chart Grid Lines */}
        {[120, 210, 300, 390, 450].map((y) => (
          <line key={y} x1="90" y1={y} x2="560" y2={y} stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
        ))}

        {/* Bar 1: Fast / Optimal (Green) */}
        <rect x="155" y={450 - h1} width="130" height={h1} rx="18" fill="#10b981" />
        <text x="220" y={430 - h1} textAnchor="middle" fill="#6ee7b7" fontSize="36" fontWeight="900">
          {val1}s
        </text>
        <text x="220" y="492" textAnchor="middle" fill="#e2e8f0" fontSize="26" fontWeight="800">
          TANGAN (CEPAT)
        </text>

        {/* Bar 2: Slow / Danger (Brand / Red) */}
        <rect x="355" y={450 - h2} width="130" height={h2} rx="18" fill="#ef4444" stroke={brandColor} strokeWidth="4" />
        <text x="420" y={430 - h2} textAnchor="middle" fill={brandColor} fontSize="40" fontWeight="900">
          {val2}s
        </text>
        <text x="420" y="492" textAnchor="middle" fill="#fca5a5" fontSize="26" fontWeight="800">
          KAKI (LAMBAT!)
        </text>

        {/* Spinning Animated Stopwatch on Right */}
        <g transform="translate(700, 260)">
          <rect x="-24" y="-128" width="48" height="22" rx="8" fill={brandColor} />
          <circle cx="0" cy="0" r="105" fill="#0f172a" stroke={brandColor} strokeWidth="9" />
          <circle cx="0" cy="0" r="82" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="4" strokeDasharray="8 12" />
          <line
            x1="0"
            y1="0"
            x2={Math.sin((handAngle * Math.PI) / 180) * 68}
            y2={-Math.cos((handAngle * Math.PI) / 180) * 68}
            stroke="#ef4444"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <circle cx="0" cy="0" r="12" fill={brandColor} />
          <text x="0" y="150" textAnchor="middle" fill={brandColor} fontSize="24" fontWeight="900">
            2.8x LEBIH LAMBAT
          </text>
        </g>
      </svg>
    </GraphicStageBox>
  );
};

// 4. Animated CCTV / ETLE Camera HUD + Moving Laser Scan + Target Lock
const CctvEtleGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const scanY = 60 + ((frame * 11) % 420);
  const recBlink = Math.floor(frame / 10) % 2 === 0;
  const targetX = 360 + Math.sin(frame / 8) * 55;
  const targetY = 270 + Math.cos(frame / 11) * 18;
  const lockFlash = 0.6 + Math.abs(Math.sin(frame / 5)) * 0.4;

  return (
    <GraphicStageBox brandColor={brandColor} accent="#ef4444">
      <svg viewBox="0 0 860 540" width="860" height="540">
        {/* Surveillance Grid */}
        <rect x="34" y="34" width="792" height="472" rx="18" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />

        {/* Corner Viewfinder Brackets */}
        <path d="M 60 110 L 60 60 L 110 60" fill="none" stroke={brandColor} strokeWidth="6" />
        <path d="M 750 60 L 800 60 L 800 110" fill="none" stroke={brandColor} strokeWidth="6" />
        <path d="M 60 430 L 60 480 L 110 480" fill="none" stroke={brandColor} strokeWidth="6" />
        <path d="M 750 480 L 800 480 L 800 430" fill="none" stroke={brandColor} strokeWidth="6" />

        {/* REC Blinking Indicator */}
        <circle cx="115" cy="96" r="12" fill="#ef4444" opacity={recBlink ? 1 : 0.2} />
        <text x="140" y="105" fill="#ffffff" fontSize="26" fontFamily="monospace" fontWeight="800">
          REC · CAM-ETLE-04
        </text>
        <text x="615" y="105" fill={brandColor} fontSize="24" fontFamily="monospace" fontWeight="700">
          00:00:{String(Math.floor(frame / 30)).padStart(2, "0")}:{String(frame % 30).padStart(2, "0")}
        </text>

        {/* Moving Stylized Vehicle Silhouette */}
        <g transform={`translate(${targetX}, ${targetY})`}>
          <rect x="-110" y="-25" width="220" height="72" rx="22" fill="#334155" stroke="#94a3b8" strokeWidth="4" />
          <polygon points="-75,-25 -42,-75 48,-75 82,-25" fill="#1e293b" stroke="#94a3b8" strokeWidth="4" />
          <circle cx="-64" cy="48" r="24" fill="#0f172a" stroke="#e2e8f0" strokeWidth="6" />
          <circle cx="64" cy="48" r="24" fill="#0f172a" stroke="#e2e8f0" strokeWidth="6" />

          {/* Red AI Tracking Bounding Box */}
          <rect
            x="-138"
            y="-98"
            width="276"
            height="182"
            rx="10"
            fill="#ef444418"
            stroke="#ef4444"
            strokeWidth="5"
            strokeDasharray="18 10"
            opacity={lockFlash}
          />
          <rect x="-138" y="-134" width="230" height="34" rx="6" fill="#ef4444" />
          <text x="-126" y="-110" fill="#ffffff" fontSize="20" fontFamily="monospace" fontWeight="900">
            VIOLATION · 99.4%
          </text>
        </g>

        {/* Sweeping Laser Scan Line */}
        <line x1="40" y1={scanY} x2="820" y2={scanY} stroke="#ef4444" strokeWidth="4" opacity="0.8" />
        <rect x="40" y={scanY - 24} width="780" height="24" fill="url(#scanGrad)" opacity="0.45" />
        <defs>
          <linearGradient id="scanGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.8" />
          </linearGradient>
        </defs>

        {/* Bottom Status Ticker */}
        <rect x="210" y="428" width="440" height="46" rx="12" fill="#ef4444" opacity={lockFlash} />
        <text x="430" y="459" textAnchor="middle" fill="#ffffff" fontSize="24" fontFamily="monospace" fontWeight="900">
          ⚠️ ETLE TICKET CAPTURED
        </text>
      </svg>
    </GraphicStageBox>
  );
};

// 5. Animated Code Editor + Typing Lines + Terminal
const CodeTerminalGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const lines = [
    "const agent = new AIEmployee('MyAgents');",
    "await agent.analyzeTrend({ live: true });",
    "const video = await renderCodeToVideo(spec);",
    "console.log('READY_FOR_PUBLISH ✅');",
  ];
  const totalChars = Math.floor(frame * 2.2);
  let consumed = 0;

  return (
    <GraphicStageBox brandColor={brandColor}>
      <div style={{ width: "88%", textAlign: "left", fontFamily: "monospace" }}>
        <div style={{ display: "flex", gap: 12, marginBottom: 26 }}>
          <span style={{ width: 18, height: 18, borderRadius: "50%", backgroundColor: "#f87171" }} />
          <span style={{ width: 18, height: 18, borderRadius: "50%", backgroundColor: "#fbbf24" }} />
          <span style={{ width: 18, height: 18, borderRadius: "50%", backgroundColor: "#34d399" }} />
        </div>
        {lines.map((line, i) => {
          const visibleCount = Math.max(0, Math.min(line.length, totalChars - consumed));
          consumed += line.length;
          const isTypingHere = visibleCount > 0 && visibleCount < line.length;
          return (
            <div
              key={i}
              style={{
                fontSize: 28,
                lineHeight: 1.85,
                color: i === 3 ? "#34d399" : i === 0 ? brandColor : "#e2e8f0",
                fontWeight: 700,
                minHeight: 50,
              }}
            >
              <span style={{ color: "#475569", marginRight: 18 }}>0{i + 1}</span>
              {line.slice(0, visibleCount)}
              {isTypingHere && (
                <span style={{ backgroundColor: brandColor, color: "#000", marginLeft: 4 }}>
                  &nbsp;
                </span>
              )}
            </div>
          );
        })}
      </div>
    </GraphicStageBox>
  );
};

// 6. Animated Growth Rocket & Rising Line Graph
const GrowthRocketGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, 45], [0, 1], { extrapolateRight: "clamp" });
  const dashOffset = interpolate(progress, [0, 1], [800, 0]);
  const rocketX = 140 + progress * 560;
  const rocketY = 430 - progress * 300 + Math.sin(frame / 3) * 8;

  return (
    <GraphicStageBox brandColor={brandColor}>
      <svg viewBox="0 0 860 540" width="860" height="540">
        <path
          d="M 100 450 Q 320 420 440 290 T 740 100"
          fill="none"
          stroke={brandColor}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray="800"
          strokeDashoffset={dashOffset}
        />
        <g transform={`translate(${rocketX}, ${rocketY}) rotate(-32)`}>
          <ellipse cx="0" cy="48" rx="14" ry={26 + (frame % 6) * 4} fill="#f97316" />
          <path d="M 0 -54 C 28 -18 28 24 22 40 L -22 40 C -28 24 -28 -18 0 -54 Z" fill="#ffffff" stroke={brandColor} strokeWidth="5" />
          <circle cx="0" cy="-4" r="13" fill="#38bdf8" />
        </g>
      </svg>
    </GraphicStageBox>
  );
};

// 7. Animated 2D Talking Mascot Character (Blinking + Talking Lip-Sync + Sound Waves)
const CharacterTalkGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const bobY = Math.sin(frame / 7) * 10;
  const isBlinking = frame % 75 > 70;
  const mouthOpen = 6 + Math.abs(Math.sin(frame / 2.6)) * 22;

  return (
    <GraphicStageBox brandColor={brandColor}>
      <svg viewBox="0 0 860 540" width="860" height="540">
        {/* Radiating Voice Ripples */}
        {[0, 1, 2].map((i) => {
          const p = ((frame + i * 16) % 48) / 48;
          return (
            <circle
              key={i}
              cx="430"
              cy="265"
              r={110 + p * 170}
              fill="none"
              stroke={brandColor}
              strokeWidth="4"
              opacity={(1 - p) * 0.55}
            />
          );
        })}

        {/* Stylized Modern 2D Mascot */}
        <g transform={`translate(430, ${275 + bobY})`}>
          {/* Shoulders */}
          <path d="M -135 200 C -130 110 -80 90 0 90 C 80 90 130 110 135 200 Z" fill="#1e293b" stroke={brandColor} strokeWidth="6" />
          {/* Head */}
          <rect x="-92" y="-115" width="184" height="192" rx="76" fill="#0f172a" stroke={brandColor} strokeWidth="8" />
          {/* Eyes */}
          <ellipse cx="-34" cy="-24" rx="16" ry={isBlinking ? 2 : 18} fill="#ffffff" />
          <ellipse cx="34" cy="-24" rx="16" ry={isBlinking ? 2 : 18} fill="#ffffff" />
          {!isBlinking && (
            <>
              <circle cx="-30" cy="-22" r="7" fill="#0f172a" />
              <circle cx="38" cy="-22" r="7" fill="#0f172a" />
            </>
          )}
          {/* Animated Talking Mouth */}
          <rect
            x="-26"
            y={22 - mouthOpen / 2}
            width="52"
            height={mouthOpen}
            rx={mouthOpen / 2}
            fill={brandColor}
          />
          {/* Antenna / Halo */}
          <line x1="0" y1="-115" x2="0" y2="-155" stroke={brandColor} strokeWidth="6" />
          <circle cx="0" cy="-166" r="14" fill={brandColor} />
        </g>
      </svg>
    </GraphicStageBox>
  );
};

// 8. High-Impact Call-To-Action Burst (Rotating Sunburst + Concentric Pulse + Shield)
const CtaBurstGraphic: React.FC<{ brandColor: string }> = ({ brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const slam = spring({ frame, fps, config: { damping: 10, stiffness: 150 } });
  const rot = frame * 1.4;
  const pulse = 1 + Math.sin(frame / 4) * 0.08;

  return (
    <GraphicStageBox brandColor={brandColor}>
      <svg viewBox="0 0 860 540" width="860" height="540">
        {/* Rotating Sunburst Rays */}
        <g transform={`translate(430, 270) rotate(${rot})`} opacity="0.22">
          {Array.from({ length: 12 }).map((_, i) => (
            <polygon
              key={i}
              points="0,0 -24,-340 24,-340"
              fill={brandColor}
              transform={`rotate(${i * 30})`}
            />
          ))}
        </g>

        {/* Expanding Rings */}
        {[0, 1, 2].map((i) => {
          const p = ((frame + i * 16) % 48) / 48;
          return (
            <circle
              key={i}
              cx="430"
              cy="270"
              r={80 + p * 200}
              fill="none"
              stroke={brandColor}
              strokeWidth="5"
              opacity={(1 - p) * 0.8}
            />
          );
        })}

        {/* Animated Shield / Safety Emblem */}
        <g transform={`translate(430, 265) scale(${slam * pulse})`}>
          <path
            d="M 0 -138 L 112 -86 L 112 16 C 112 84 58 130 0 154 C -58 130 -112 84 -112 16 L -112 -86 Z"
            fill={`${brandColor}2a`}
            stroke={brandColor}
            strokeWidth="10"
            strokeLinejoin="round"
          />
          <path
            d="M -42 8 L -10 40 L 52 -32"
            fill="none"
            stroke="#ffffff"
            strokeWidth="16"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </GraphicStageBox>
  );
};

export const SceneMotionGraphic: React.FC<{
  visualType: VisualSceneType;
  brandColor: string;
}> = ({ visualType, brandColor }) => {
  switch (visualType) {
    case "hazard_steering":
      return <HazardSteeringGraphic brandColor={brandColor} />;
    case "danger_glitch":
      return <DangerGlitchGraphic brandColor={brandColor} />;
    case "reaction_chart":
      return <ReactionChartGraphic brandColor={brandColor} />;
    case "cctv_etle":
      return <CctvEtleGraphic brandColor={brandColor} />;
    case "code_terminal":
      return <CodeTerminalGraphic brandColor={brandColor} />;
    case "growth_rocket":
      return <GrowthRocketGraphic brandColor={brandColor} />;
    case "cta_burst":
      return <CtaBurstGraphic brandColor={brandColor} />;
    case "character_talk":
    default:
      return <CharacterTalkGraphic brandColor={brandColor} />;
  }
};
