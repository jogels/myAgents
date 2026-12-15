import React from "react";
import { Composition } from "remotion";
import {
  ShortAnimation,
  type ShortAnimationProps,
} from "./compositions/ShortAnimation";

const DEFAULT_PROPS: ShortAnimationProps = {
  title: "MyAgents Code-to-Video",
  channelName: "MyAgents Studio",
  channelHandle: "@myagents",
  hook: "Animasi otomatis dari kode React & JSON!",
  templateId: "anim-explainer-9x16",
  brandColor: "#a855f7",
  captionStyle: "bold_karaoke",
  fps: 30,
  scenes: [
    {
      index: 1,
      startFrame: 0,
      durationInFrames: 120,
      onScreenText: "Animasi Otomatis 9:16",
      voiceover: "Ini adalah preview template animasi programmatic video.",
      visualDirection: "Zoom in smooth dengan kartu highlight",
      transition: "zoom_in",
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ShortAnimation"
      component={ShortAnimation}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_PROPS}
      calculateMetadata={({ props }) => {
        const fps = props.fps || 30;
        const totalFrames = props.scenes.reduce(
          (acc, s) => Math.max(acc, s.startFrame + s.durationInFrames),
          fps * 5,
        );
        return {
          durationInFrames: Math.max(totalFrames, fps * 3),
          fps,
          width: 1080,
          height: 1920,
        };
      }}
    />
  );
};
