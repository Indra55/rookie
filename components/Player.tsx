"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { LOCAL_VIDEO_SRC, USE_LOCAL_VIDEO } from "@/config/video";
import { useMatch } from "@/lib/useMatch";

export interface PlayerHandle { time(): number; play(): void; pause(): void; seek(t: number): void; paused(): boolean; video(): HTMLVideoElement | null }
type Mode = "local" | "youtube" | "tracker";

/**
 * Opens or re-syncs a single tight 16:9 YouTube mobile popup (`app=m`) so the video fills the window
 * without the desktop sidebar or comments (embed-disabled videos still play here because it's youtube.com).
 */
export function openYouTubePopout(youtubeId: string, seconds = 0) {
  const t = Math.max(0, Math.floor(seconds));
  const url = `https://m.youtube.com/watch?v=${youtubeId}&app=m${t > 0 ? `&t=${t}s` : ""}`;
  const w = window.open(url, "rookie_yt_popout", "popup=yes,width=560,height=360,left=48,top=72");
  w?.focus();
}

declare global {
  interface Window { YT?: { Player: new (el: HTMLElement, o: object) => YTPlayer; PlayerState: Record<string, number> }; onYouTubeIframeAPIReady?: () => void }
}
interface YTPlayer { getCurrentTime(): number; playVideo(): void; pauseVideo(): void; seekTo(t: number, allow: boolean): void; getPlayerState(): number; destroy(): void }

/**
 * One handle, three backends. Production embeds YouTube. If the embed is blocked or fails,
 * we fall back to a "match tracker" clock so every feature still works without video.
 */
export const Player = forwardRef<PlayerHandle, { onMode?: (m: Mode) => void; children?: React.ReactNode; tracker?: React.ReactNode }>(function Player({ onMode, children, tracker }, ref) {
  const mx = useMatch();
  const VIDEO = mx.video;
  // the local preprocessing file is the featured highlight; unembeddable uploads start directly in tracker mode
  const local = USE_LOCAL_VIDEO && mx.featured;
  const [mode, setMode] = useState<Mode>(local ? "local" : VIDEO.embeddable === false ? "tracker" : "youtube");
  const video = useRef<HTMLVideoElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const yt = useRef<YTPlayer | null>(null);
  const sim = useRef({ t: 0, playing: false, at: 0 });

  useEffect(() => { onMode?.(mode); }, [mode, onMode]);
  // ?player=youtube|local|tracker forces a backend (handy for demos and testing)
  useEffect(() => {
    const want = new URLSearchParams(location.search).get("player");
    if (want === "tracker" || want === "youtube" || (want === "local" && local)) setMode(want);
  }, [local]);

  useEffect(() => {
    if (mode !== "youtube" || !host.current) return;
    let dead = false;
    const make = () => {
      if (dead || !host.current || !window.YT?.Player) return;
      const el = document.createElement("div");
      host.current.replaceChildren(el);
      yt.current = new window.YT.Player(el, {
        videoId: VIDEO.youtubeId, width: "100%", height: "100%",
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, controls: 1, iv_load_policy: 3, origin: location.origin },
        events: { onError: () => { if (!dead) fallBack(); } },
      });
    };
    const fallBack = () => {
      sim.current = { t: (yt.current?.getCurrentTime?.() as number) || 0, playing: false, at: performance.now() };
      setMode("tracker");
    };
    if (window.YT?.Player) make();
    else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); make(); };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        s.onerror = fallBack;
        document.head.append(s);
      }
    }
    const watchdog = setTimeout(() => { if (!yt.current?.getPlayerState) fallBack(); }, 9000);
    return () => { dead = true; clearTimeout(watchdog); };
  }, [mode, VIDEO.youtubeId]);

  useImperativeHandle(ref, () => ({
    video() { return mode === "local" ? video.current : null; },
    time() {
      if (mode === "local") return video.current?.currentTime ?? 0;
      if (mode === "youtube") return yt.current?.getCurrentTime?.() ?? 0;
      const s = sim.current;
      return Math.min(VIDEO.duration, s.playing ? s.t + (performance.now() - s.at) / 1000 : s.t);
    },
    paused() {
      if (mode === "local") return video.current?.paused ?? true;
      if (mode === "youtube") return (yt.current?.getPlayerState?.() ?? 2) !== 1;
      return !sim.current.playing;
    },
    play() {
      if (mode === "local") void video.current?.play().catch(() => {});
      else if (mode === "youtube") yt.current?.playVideo?.();
      else sim.current = { ...sim.current, playing: true, at: performance.now() };
    },
    pause() {
      if (mode === "local") video.current?.pause();
      else if (mode === "youtube") yt.current?.pauseVideo?.();
      else { const t = this.time(); sim.current = { t, playing: false, at: performance.now() }; }
    },
    seek(t: number) {
      if (mode === "local" && video.current) video.current.currentTime = t;
      else if (mode === "youtube") yt.current?.seekTo?.(t, true);
      else sim.current = { ...sim.current, t, at: performance.now() };
    },
  }), [mode, VIDEO.duration]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black ring-1 ring-white/10">
      {mode === "local" && <video ref={video} src={LOCAL_VIDEO_SRC} className="size-full" controls playsInline preload="auto" />}
      {mode === "youtube" && <div ref={host} className="absolute inset-0 [&>iframe]:size-full" />}
      {mode === "tracker" && (tracker ?? <TrackerNotice />)}
      {children}
    </div>
  );
});

export function TrackerNotice() {
  const { video: VIDEO } = useMatch();
  return (
    <div className="chalk-grid absolute inset-0 grid place-items-center bg-turf p-6 text-center">
      <div className="max-w-md">
        <p className="label text-heat">YouTube embedding disabled by channel</p>
        <p className="mt-2 text-sm text-mist">
          This YouTube channel blocks playback on external sites, so Rookie is running the match clock on its own. Everything below still works.
          Want the video too? Open <a className="text-chalk underline underline-offset-2" href={`https://www.youtube.com/watch?v=${VIDEO.youtubeId}`} target="_blank" rel="noreferrer">the highlight on YouTube</a> and press play on both together.
        </p>
      </div>
    </div>
  );
}
