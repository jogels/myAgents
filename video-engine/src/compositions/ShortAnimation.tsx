import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  detectKurzScene,
  KurzgesagtSceneCanvas,
  type KurzSceneType,
} from "./KurzgesagtScenes";

export type RenderScene = {
  index: number;
  startFrame: number;
  durationInFrames: number;
  onScreenText: string;
  voiceover: string;
  visualDirection: string;
  visualType?: KurzSceneType;
  sceneData?: Record<string, unknown>;
  transition?: string;
  audioUrl?: string;
  imageUrl?: string;
};

export type ShortAnimationProps = {
  title: string;
  channelName: string;
  channelHandle?: string;
  hook?: string;
  templateId: string;
  brandColor: string;
  captionStyle: "bold_karaoke" | "minimal_clean" | "kinetic_pop";
  fps: number;
  bgmUrl?: string;
  scenes: RenderScene[];
};

/** Clean Kurzgesagt-style Minimal Pill Title (no harsh black outlines!) */
const KurzTitlePill: React.FC<{
  text: string;
  brandColor: string;
}> = ({ text, brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 140, mass: 0.7 },
  });
  const y = interpolate(pop, [0, 1], [-28, 0]);

  return (
    <div
      style={{
        display: "inline-block",
        padding: "14px 34px",
        borderRadius: 999,
        backgroundColor: "rgba(10, 22, 56, 0.82)",
        border: `3px solid ${brandColor}99`,
        boxShadow: `0 16px 40px rgba(0,0,0,0.45)`,
        transform: `translateY(${y}px) scale(${0.92 + pop * 0.08})`,
        opacity: pop,
        maxWidth: 920,
        textAlign: "center",
      }}
    >
      <span
        style={{
          fontSize: 40,
          fontWeight: 800,
          lineHeight: 1.15,
          color: "#ffffff",
          letterSpacing: "0.02em",
        }}
      >
        {text}
      </span>
    </div>
  );
};

/** Clean Modern Flat-Vector Karaoke Subtitles (Kurzgesagt / Educational Shorts Style) */
const KurzSubtitles: React.FC<{
  text: string;
  durationInFrames: number;
  brandColor: string;
}> = ({ text, durationInFrames, brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const usableFrames = Math.max(durationInFrames - 6, 1);
  const progress = Math.min(Math.max(frame / usableFrames, 0), 1);
  const activeWordIdx = Math.min(
    Math.floor(progress * words.length),
    words.length - 1,
  );

  const framesPerWord = usableFrames / words.length;
  const wordStartFrame = activeWordIdx * framesPerWord;
  const wordPop = spring({
    frame: Math.max(frame - wordStartFrame, 0),
    fps,
    config: { damping: 12, stiffness: 210, mass: 0.5 },
  });

  const windowSize = 5;
  const chunkIndex = Math.floor(activeWordIdx / windowSize);
  const startIdx = chunkIndex * windowSize;
  const visibleWords = words.slice(startIdx, startIdx + windowSize);

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "10px 14px",
        padding: "20px 32px",
        borderRadius: 32,
        backgroundColor: "rgba(4, 11, 36, 0.78)",
        boxShadow: "0 18px 45px rgba(0,0,0,0.45)",
        maxWidth: 930,
      }}
    >
      {visibleWords.map((word, i) => {
        const globalIdx = startIdx + i;
        const isCurrent = globalIdx === activeWordIdx;
        const isSpoken = globalIdx < activeWordIdx;
        const scale = isCurrent ? 0.94 + wordPop * 0.14 : 1;
        return (
          <span
            key={`${chunkIndex}-${i}`}
            style={{
              fontSize: 48,
              fontWeight: 800,
              lineHeight: 1.2,
              letterSpacing: "-0.015em",
              padding: isCurrent ? "4px 16px" : "4px 4px",
              borderRadius: 16,
              backgroundColor: isCurrent ? brandColor : "transparent",
              color: isCurrent
                ? "#040b24"
                : isSpoken
                  ? "#ffffff"
                  : "rgba(255,255,255,0.58)",
              transform: `scale(${scale})`,
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};

const KurzSceneSlide: React.FC<{
  scene: RenderScene;
  sceneIdx: number;
  totalScenes: number;
  brandColor: string;
}> = ({ scene, sceneIdx, totalScenes, brandColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.8 },
  });

  const exitStart = Math.max(scene.durationInFrames - 8, 1);
  const exitOpacity = interpolate(
    frame,
    [exitStart, scene.durationInFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  // Smooth Kurzgesagt camera zoom-in glide
  const camScale =
    interpolate(enter, [0, 1], [1.08, 1]) *
    interpolate(frame, [0, scene.durationInFrames], [1, 1.045], {
      extrapolateRight: "clamp",
    });

  const sceneType = detectKurzScene(
    scene.visualType,
    `${scene.onScreenText} ${scene.voiceover} ${scene.visualDirection}`,
    sceneIdx,
    totalScenes,
  );

  return (
    <AbsoluteFill style={{ opacity: exitOpacity, overflow: "hidden" }}>
      {scene.audioUrl ? <Audio src={scene.audioUrl} volume={1.0} /> : null}

      {/* Crisp Full-Screen Kurzgesagt Flat Vector Scene */}
      <AbsoluteFill style={{ transform: `scale(${camScale})`, transformOrigin: "50% 48%" }}>
        {scene.imageUrl ? (
          <Img
            src={scene.imageUrl}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <KurzgesagtSceneCanvas
            sceneType={sceneType}
            brandColor={brandColor}
            durationInFrames={scene.durationInFrames}
            sceneData={scene.sceneData}
            onScreenText={scene.onScreenText}
            voiceover={scene.voiceover}
          />
        )}
      </AbsoluteFill>

      {/* Clean Top Scene Title Pill */}
      {scene.onScreenText && (
        <div
          style={{
            position: "absolute",
            top: 158,
            left: 48,
            right: 48,
            display: "flex",
            justifyContent: "center",
            zIndex: 12,
          }}
        >
          <KurzTitlePill text={scene.onScreenText} brandColor={brandColor} />
        </div>
      )}

      {/* Clean Bottom Subtitles */}
      <div
        style={{
          position: "absolute",
          bottom: 120,
          left: 48,
          right: 48,
          display: "flex",
          justifyContent: "center",
          zIndex: 14,
        }}
      >
        <KurzSubtitles
          text={scene.voiceover || scene.onScreenText}
          durationInFrames={scene.durationInFrames}
          brandColor={brandColor}
        />
      </div>
    </AbsoluteFill>
  );
};

export const ShortAnimation: React.FC<ShortAnimationProps> = ({
  channelName,
  channelHandle,
  brandColor,
  bgmUrl,
  scenes,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const overallProgress = Math.min(
    Math.max(frame / Math.max(durationInFrames - 1, 1), 0),
    1,
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#040b24",
        fontFamily:
          "'Avenir Next', 'Nunito', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Light Playful Marimba BGM softly mixed underneath voiceover */}
      {bgmUrl ? <Audio src={bgmUrl} loop volume={0.14} /> : null}

      {/* Full-Bleed Kurzgesagt Flat-Vector Scenes */}
      {scenes.map((scene, idx) => (
        <Sequence
          key={`scene-${scene.index}-${idx}`}
          from={scene.startFrame}
          durationInFrames={scene.durationInFrames}
        >
          <KurzSceneSlide
            scene={scene}
            sceneIdx={idx}
            totalScenes={scenes.length}
            brandColor={brandColor}
          />
        </Sequence>
      ))}

      {/* Minimal Top Channel Badge */}
      <div
        style={{
          position: "absolute",
          top: 56,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 20,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 22px",
            borderRadius: 999,
            backgroundColor: "rgba(10, 22, 56, 0.72)",
          }}
        >
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              backgroundColor: brandColor,
            }}
          />
          <span style={{ fontSize: 24, fontWeight: 800, color: "#ffffff" }}>
            {channelName}
          </span>
          {channelHandle && (
            <span style={{ fontSize: 20, fontWeight: 600, color: "#93c5fd" }}>
              {channelHandle}
            </span>
          )}
        </div>
      </div>

      {/* Sleek Minimal Bottom Progress Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 50,
          left: 72,
          right: 72,
          height: 10,
          borderRadius: 999,
          backgroundColor: "rgba(255,255,255,0.16)",
          overflow: "hidden",
          zIndex: 20,
        }}
      >
        <div
          style={{
            width: `${overallProgress * 100}%`,
            height: "100%",
            borderRadius: 999,
            backgroundColor: brandColor,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
