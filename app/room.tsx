'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  Bot,
  CameraOff,
  Check,
  Clapperboard,
  Expand,
  Film,
  Gamepad2,
  Mic,
  MicOff,
  MonitorUp,
  Mountain,
  Radio,
  RadioTower,
  RefreshCw,
  Shrink,
  Squirrel,
  Users,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { LottieHoverIcon } from './lottie-icon';
import { Soundpad } from './soundpad';
import { connectMask, masks, type Mask } from './voice-mask';
import { Alert } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

type Props = { name: string; onLeave: () => void };
type StreamSource = 'gaming' | 'cinema' | 'live';
type ShareQuality = '15' | '30' | '60';
type VolumeSettings = { voice: number; stream: number };
type ParticipantVolumes = Record<string, VolumeSettings>;

type DemoMember = {
  id: string;
  name: string;
  isYou?: boolean;
  micOn: boolean;
  deafened?: boolean;
};

const DEFAULT_VOLUME: VolumeSettings = { voice: 100, stream: 100 };
const maskIcons = { off: Mic, robot: Bot, radio: RadioTower, echo: Waves, chorus: Users, giant: Mountain, chipmunk: Squirrel };

function playUiAudio(file: string, muted: boolean) {
  if (muted) return;
  try {
    const audio = new Audio(`${BASE}/sounds/${file}`);
    audio.volume = 0.55;
    void audio.play().catch(() => undefined);
  } catch {
    // Ignore autoplay errors
  }
}

function fitParticipantGrid(width: number, height: number, count: number) {
  const gap = 12;
  const originalColumns = Math.min(count, Math.max(1, Math.floor((width + gap) / (220 + gap))));
  const originalWidth = (width - gap * (originalColumns - 1)) / originalColumns;
  const originalRows = Math.ceil(count / originalColumns);
  if ((originalRows * originalWidth * 9) / 16 + gap * (originalRows - 1) <= height) {
    return { columns: originalColumns, width: originalWidth };
  }
  let best = { columns: originalColumns, width: 0 };
  for (let columns = originalColumns; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const tileWidth = Math.min((width - gap * (columns - 1)) / columns, ((height - gap * (rows - 1)) / rows) * (16 / 9));
    if (tileWidth > best.width) best = { columns, width: tileWidth };
  }
  return best;
}

export function CallRoom({ name, onLeave }: Props) {
  const reducedMotion = useReducedMotion();
  const [micEnabled, setMicEnabled] = useState(true);
  const [deafened, setDeafened] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [sharing, setSharing] = useState(true);
  const [streamSource, setStreamSource] = useState<StreamSource>('gaming');
  const [liveDisplayStream, setLiveDisplayStream] = useState<MediaStream | null>(null);
  const [shareFps, setShareFps] = useState<ShareQuality>('60');
  const [recordingEnabled, setRecordingEnabled] = useState(true);
  const [mask, setMask] = useState<Mask>('off');
  const [speakerId, setSpeakerId] = useState<string>('yana');
  const [toast, setToast] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [clipSavedPulse, setClipSavedPulse] = useState(false);
  const [participantVolumes, setParticipantVolumes] = useState<ParticipantVolumes>({});
  const micBeforeDeafen = useRef(true);
  const clipButtonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Gentle simulated active-speaker cycle so the room feels alive
  useEffect(() => {
    const cycle = ['yana', 'vasya', '', 'dima', 'yana', ''];
    let idx = 0;
    const timer = window.setInterval(() => {
      idx = (idx + 1) % cycle.length;
      setSpeakerId(cycle[idx]);
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);

  // Cleanup camera & live screen streams on unmount
  useEffect(() => {
    return () => {
      cameraStream?.getTracks().forEach((t) => t.stop());
      liveDisplayStream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraStream, liveDisplayStream]);

  const toggleMic = useCallback(() => {
    if (deafened) return;
    setMicEnabled((prev) => {
      const next = !prev;
      playUiAudio(next ? 'microphone-on.mp3' : 'microphone-off.mp3', deafened);
      return next;
    });
  }, [deafened]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => {
      if (prev) {
        if (micBeforeDeafen.current) setMicEnabled(true);
        return false;
      }
      micBeforeDeafen.current = micEnabled;
      setMicEnabled(false);
      return true;
    });
  }, [micEnabled]);

  const toggleCamera = useCallback(async () => {
    setMediaError(null);
    if (cameraEnabled) {
      cameraStream?.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
      setCameraEnabled(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      stream.getVideoTracks()[0].onended = () => {
        setCameraStream(null);
        setCameraEnabled(false);
      };
      setCameraStream(stream);
      setCameraEnabled(true);
    } catch {
      setMediaError('Камера недоступна или доступ запрещён в браузере — в демо можно продолжать без неё.');
    }
  }, [cameraEnabled, cameraStream]);

  const startLiveScreenCapture = useCallback(async () => {
    setMediaError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      stream.getVideoTracks()[0].onended = () => {
        setLiveDisplayStream(null);
        setStreamSource('gaming');
      };
      liveDisplayStream?.getTracks().forEach((t) => t.stop());
      setLiveDisplayStream(stream);
      setStreamSource('live');
      setSharing(true);
      showToast('Идёт демонстрация вашего экрана');
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') {
        setMediaError('Не удалось захватить экран. Используется встроенная демо-трансляция 1080p 60fps.');
      }
    }
  }, [liveDisplayStream, showToast]);

  const toggleScreenShare = useCallback(() => {
    if (sharing) {
      liveDisplayStream?.getTracks().forEach((t) => t.stop());
      setLiveDisplayStream(null);
      if (streamSource === 'live') setStreamSource('gaming');
      setSharing(false);
    } else {
      setSharing(true);
    }
  }, [liveDisplayStream, sharing, streamSource]);

  const saveClip = useCallback(() => {
    playUiAudio('clip-confirmation.mp3', deafened);
    setClipSavedPulse(true);
    window.setTimeout(() => setClipSavedPulse(false), 1600);
    showToast('Клип сохранён · последние 30 сек (1080p 60fps)');
    const btn = clipButtonRef.current;
    if (btn && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const rect = btn.getBoundingClientRect();
      void confetti({
        particleCount: 28,
        spread: 52,
        startVelocity: 24,
        scalar: 0.72,
        origin: {
          x: (rect.left + rect.width / 2) / window.innerWidth,
          y: (rect.top + rect.height / 2) / window.innerHeight,
        },
        colors: ['#34d399', '#f5f5f5', '#a1a1aa'],
      });
    }
  }, [deafened, showToast]);

  // Keyboard shortcuts M, V, C
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = /^Key[CMV]$/.test(event.code) ? event.code.slice(3).toLowerCase() : event.key.toLowerCase();
      if (key !== 'c' && key !== 'm' && key !== 'v') return;
      if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;
      event.preventDefault();
      if (key === 'm') toggleMic();
      else if (key === 'v') toggleDeafen();
      else if (key === 'c' && recordingEnabled) saveClip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recordingEnabled, saveClip, toggleDeafen, toggleMic]);

  const changeVolume = (id: string, kind: keyof VolumeSettings, value: number) => {
    setParticipantVolumes((prev) => ({
      ...prev,
      [id]: { ...DEFAULT_VOLUME, ...prev[id], [kind]: value },
    }));
  };

  const members: DemoMember[] = [
    { id: 'you', name, isYou: true, micOn: micEnabled, deafened },
    { id: 'yana', name: 'Яна', micOn: true },
    { id: 'vasya', name: 'Вася', micOn: true },
    { id: 'dima', name: 'Дима', micOn: false },
  ];

  const hideTip = () => {
    if (tooltipRef.current) tooltipRef.current.hidden = true;
  };
  const showTip = (target: EventTarget) => {
    const tip = tooltipRef.current;
    const button = target instanceof Element && target.closest<HTMLButtonElement>('.echo-call-control');
    if (!tip || !button || button.dataset.state === 'open') return hideTip();
    const label = button.dataset.tip || button.getAttribute('aria-label');
    if (!label) return hideTip();
    const key = button.getAttribute('aria-keyshortcuts');
    tip.textContent = label + (key ? ` (${key})` : '');
    tip.hidden = false;
    const rect = button.getBoundingClientRect();
    const center = rect.left + (rect.width - tip.offsetWidth) / 2;
    tip.style.left = `${Math.max(8, Math.min(center, window.innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.bottom = `${window.innerHeight - rect.top + 16}px`;
  };

  const streamVolume = participantVolumes['yana']?.stream ?? 100;

  return (
    <main className="echo-call fixed inset-x-0 top-0 flex h-[100dvh] flex-col overflow-hidden">
      <header className="echo-call-header flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2.5 text-sm font-bold">
          <span className="echo-call-logo grid size-7 place-items-center rounded-lg">
            <Radio className="size-[18px]" />
          </span>
          Echo
        </div>

        {/* Stream source quick switcher in header */}
        <div className="flex items-center gap-1 rounded-full border border-[#28282b] bg-[#141315]/90 p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              liveDisplayStream?.getTracks().forEach((t) => t.stop());
              setLiveDisplayStream(null);
              setStreamSource('gaming');
              setSharing(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
              sharing && streamSource === 'gaming' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Gamepad2 className="size-3.5" />
            Игра
          </button>
          <button
            type="button"
            onClick={() => {
              liveDisplayStream?.getTracks().forEach((t) => t.stop());
              setLiveDisplayStream(null);
              setStreamSource('cinema');
              setSharing(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
              sharing && streamSource === 'cinema' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Film className="size-3.5" />
            Кино
          </button>
          <button
            type="button"
            onClick={() => void startLiveScreenCapture()}
            className={`hidden items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors sm:inline-flex ${
              sharing && streamSource === 'live' ? 'bg-emerald-400 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <MonitorUp className="size-3.5" />
            Свой экран
          </button>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <span className="echo-call-status hidden items-center gap-1.5 sm:inline-flex">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Демо · 1080p {shareFps}fps
          </span>
        </div>
      </header>

      <section className="min-h-0 flex-1 overflow-hidden p-3 sm:p-5">
        <div className={`relative mx-auto flex h-full w-full flex-col gap-3 ${sharing ? '' : 'max-w-[1170px]'}`}>
          {mediaError && (
            <Alert className="shrink-0 border-amber-700/60 bg-amber-950/40 pr-12 text-amber-200">
              {mediaError}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-3 top-1/2 size-7 -translate-y-1/2 hover:bg-amber-900/50"
                aria-label="Закрыть сообщение"
                onClick={() => setMediaError(null)}
              >
                <X aria-hidden="true" />
              </Button>
            </Alert>
          )}

          {sharing && (
            <DemoScreenShare
              source={streamSource}
              liveStream={liveDisplayStream}
              fps={shareFps}
              muted={deafened}
              volume={streamVolume}
              streamerName={streamSource === 'live' ? `${name} • Вы` : 'Яна'}
              onVolumeChange={(v) => changeVolume('yana', 'stream', v)}
            />
          )}

          <DemoParticipantGrid
            members={members}
            compact={sharing}
            speakerId={speakerId}
            cameraStream={cameraStream}
            cameraEnabled={cameraEnabled}
            mask={mask}
            participantVolumes={participantVolumes}
            onVolumeChange={(id, v) => changeVolume(id, 'voice', v)}
          />

          <AnimatePresence>
            {toast && (
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: 10 }}
                className="pointer-events-none absolute bottom-2 left-1/2 z-30 -translate-x-1/2 rounded-full border border-zinc-700/80 bg-zinc-900/95 px-4 py-2 text-xs font-medium text-zinc-100 shadow-xl backdrop-blur-md"
              >
                {toast}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <footer className="echo-call-footer flex shrink-0 justify-center">
        <div
          className="echo-call-island flex items-center"
          aria-label="Управление звонком"
          onPointerOver={(event) => {
            if (event.pointerType === 'mouse') showTip(event.target);
          }}
          onPointerOut={hideTip}
          onPointerDownCapture={hideTip}
          onBlur={hideTip}
          onFocus={(event) => {
            if (event.target.matches(':focus-visible')) showTip(event.target);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') hideTip();
          }}
        >
          <Button
            variant={micEnabled ? 'secondary' : 'destructive'}
            size="icon"
            className="echo-call-control echo-mic-control"
            data-tone={micEnabled ? 'neutral' : 'danger'}
            aria-label="Включить или выключить микрофон"
            aria-keyshortcuts="M"
            data-tip="Микрофон"
            aria-pressed={micEnabled}
            disabled={deafened}
            onClick={toggleMic}
          >
            <span className="echo-call-icon" aria-hidden="true">
              {micEnabled ? <LottieHoverIcon key="mute" name="mute" mode="toggle" /> : <LottieHoverIcon key="unmute" name="unmute" mode="toggle" />}
            </span>
          </Button>

          <Button
            variant={deafened ? 'destructive' : 'secondary'}
            size="icon"
            className="echo-call-control"
            data-tone={deafened ? 'danger' : 'neutral'}
            aria-label="Включить или выключить звук"
            aria-keyshortcuts="V"
            data-tip="Звук"
            aria-pressed={!deafened}
            onClick={toggleDeafen}
          >
            <span className="echo-call-icon">{deafened ? <VolumeX /> : <LottieHoverIcon name="sound" />}</span>
          </Button>

          <Button
            variant="secondary"
            size="icon"
            className="echo-call-control"
            data-tone={cameraEnabled ? 'active' : 'neutral'}
            data-tip="Камера"
            aria-label="Включить или выключить камеру"
            aria-pressed={cameraEnabled}
            onClick={() => void toggleCamera()}
          >
            <span className="echo-call-icon">{cameraEnabled ? <LottieHoverIcon name="camera" /> : <CameraOff />}</span>
          </Button>

          <Button
            variant="secondary"
            size="icon"
            className="echo-call-control"
            data-tone={sharing ? 'active' : 'neutral'}
            data-tip={sharing ? 'Скрыть трансляцию' : 'Показать трансляцию'}
            aria-label="Демонстрация экрана"
            aria-pressed={sharing}
            onClick={toggleScreenShare}
          >
            <span className="echo-call-icon">
              <LottieHoverIcon name="screen" />
            </span>
          </Button>

          <DemoSettingsMenu
            shareFps={shareFps}
            onShareFpsChange={(v) => {
              setShareFps(v);
              showToast(`Качество трансляции: 1080p · ${v} FPS`);
            }}
            recordingEnabled={recordingEnabled}
            onRecordingChange={setRecordingEnabled}
            onStartLiveScreen={() => void startLiveScreenCapture()}
          />

          <DemoVoiceMaskMenu
            value={mask}
            onChange={(next) => {
              setMask(next);
              showToast(next === 'off' ? 'Маска голоса выключена' : `Маска голоса: ${masks[next]}`);
            }}
          />

          <Soundpad muted={deafened} onPlayLabel={(label) => showToast(`Саундпад · ${label}`)} />

          <AnimatePresence>
            {recordingEnabled && (
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={reducedMotion ? undefined : { opacity: 0, width: 0 }}
                className="overflow-hidden"
              >
                <Button
                  ref={clipButtonRef}
                  variant="secondary"
                  size="icon"
                  className="echo-call-control"
                  data-tone={clipSavedPulse ? 'active' : 'neutral'}
                  data-tip="Сохранить клип"
                  aria-label="Сохранить клип"
                  aria-keyshortcuts="C"
                  onClick={saveClip}
                >
                  <span className="echo-call-icon">
                    <Clapperboard />
                  </span>
                </Button>
              </motion.div>
            )}
          </AnimatePresence>

          <span className="echo-call-divider" aria-hidden="true" />

          <Button
            variant="destructive"
            size="icon"
            className="echo-call-control"
            data-tone="danger"
            data-tip="Завершить звонок"
            aria-label="Завершить звонок"
            onClick={onLeave}
          >
            <span className="echo-call-icon">
              <LottieHoverIcon name="leave" />
            </span>
          </Button>
        </div>

        <div
          hidden
          ref={tooltipRef}
          role="tooltip"
          className="pointer-events-none fixed z-50 w-max max-w-[min(18rem,calc(100vw-16px))] rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-center text-xs font-medium text-white shadow-lg"
        />
      </footer>
    </main>
  );
}

function DemoScreenShare({
  source,
  liveStream,
  fps,
  muted,
  volume,
  streamerName,
  onVolumeChange,
}: {
  source: StreamSource;
  liveStream: MediaStream | null;
  fps: ShareQuality;
  muted: boolean;
  volume: number;
  streamerName: string;
  onVolumeChange: (v: number) => void;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const sync = () => setIsFullscreen(document.fullscreenElement === cardRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (source === 'live' && liveStream) {
      video.srcObject = liveStream;
      void video.play().catch(() => undefined);
      return;
    }
    video.srcObject = null;
    video.src = `${BASE}/demo/${source === 'cinema' ? 'cinema' : 'gaming'}.mp4`;
    video.poster = `${BASE}/demo/${source === 'cinema' ? 'cinema-poster.jpg' : 'gaming-poster.webp'}`;
    void video.play().catch(() => undefined);
  }, [source, liveStream]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted || source !== 'live';
    video.volume = Math.min(1, volume / 100);
  }, [muted, source, volume]);

  const enterFullscreen = async () => {
    const card = cardRef.current;
    if (!card || !card.requestFullscreen || document.fullscreenElement === card) return;
    try {
      await card.requestFullscreen();
    } catch {
      // Ignore fullscreen rejection
    }
  };
  const exitFullscreen = () => {
    if (document.fullscreenElement === cardRef.current) void document.exitFullscreen().catch(() => undefined);
  };

  const handleVideoClick = (event: MouseEvent<HTMLVideoElement>) => {
    if (event.detail === 2 && isFullscreen) exitFullscreen();
  };

  return (
    <div
      aria-label="Демонстрация экрана"
      style={{ '--echo-share-caption': '0px' } as CSSProperties}
      className="echo-screen-shares flex min-h-0 flex-1 flex-col justify-center [container-type:size]"
    >
      <div className="flex min-w-0 items-center justify-center">
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <article
              ref={cardRef}
              style={{ '--screen-ratio': 16 / 9, flexGrow: 16 / 9 } as CSSProperties}
              className="echo-share-card relative aspect-[16/9] min-w-0 max-w-[calc(100cqh*16/9)] basis-0 overflow-hidden rounded-2xl bg-black ring-1 ring-[#28282b]"
            >
              <video
                ref={videoRef}
                autoPlay
                loop={source !== 'live'}
                playsInline
                muted
                onClick={handleVideoClick}
                className="echo-share-video absolute inset-0 size-full object-contain"
              />

              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                  1080p · {fps}fps
                </span>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2.5 pt-6">
                <p className="truncate text-xs font-medium text-white sm:text-sm">{streamerName}</p>
                <p className="hidden text-xs text-zinc-400 sm:block">Показывает экран · ПКМ для громкости</p>
              </div>

              {isFullscreen && (
                <button
                  type="button"
                  className="group absolute left-0 top-0 z-10 cursor-pointer p-2 focus-visible:outline-none"
                  aria-label="Выйти из полноэкранного режима"
                  onClick={exitFullscreen}
                >
                  <span className="flex h-8 items-center gap-2 rounded-md bg-zinc-800 px-3 text-zinc-100 opacity-60 transition-[background-color,opacity] group-hover:bg-zinc-700 group-hover:opacity-100">
                    <Shrink className="size-4" aria-hidden="true" />
                    <kbd aria-hidden="true" className="rounded border border-zinc-500 bg-zinc-900 px-1.5 py-0.5 text-[10px] leading-none">
                      ESC
                    </kbd>
                  </span>
                </button>
              )}

              {!isFullscreen && (
                <button
                  type="button"
                  className="echo-share-open absolute inset-0 grid cursor-pointer place-items-center"
                  aria-label="Открыть трансляцию на весь экран"
                  onClick={() => void enterFullscreen()}
                >
                  <span className="echo-share-hint inline-flex items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-sm text-white">
                    <Expand className="size-4" aria-hidden="true" /> На весь экран
                  </span>
                </button>
              )}
            </article>
          </ContextMenuTrigger>
          <VolumeMenu container={isFullscreen ? cardRef.current : undefined} value={volume} label="Громкость трансляции" onChange={onVolumeChange} />
        </ContextMenu>
      </div>
    </div>
  );
}

function DemoParticipantGrid({
  members,
  compact,
  speakerId,
  cameraStream,
  cameraEnabled,
  mask,
  participantVolumes,
  onVolumeChange,
}: {
  members: DemoMember[];
  compact: boolean;
  speakerId: string;
  cameraStream: MediaStream | null;
  cameraEnabled: boolean;
  mask: Mask;
  participantVolumes: ParticipantVolumes;
  onVolumeChange: (id: string, value: number) => void;
}) {
  const reducedMotion = useReducedMotion();
  const gridRef = useRef<HTMLDivElement>(null);
  const [gridSize, setGridSize] = useState<{ width: number; height: number }>();

  useEffect(() => {
    const grid = gridRef.current;
    if (compact || !grid) return;
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      setGridSize({ width, height });
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, [compact]);

  const fit = gridSize && fitParticipantGrid(gridSize.width, gridSize.height, members.length);
  const layout = compact
    ? 'echo-tiles-compact flex shrink-0 justify-center gap-1.5 overflow-hidden p-1 sm:gap-2'
    : 'echo-tiles-expanded mx-auto grid min-h-0 w-full max-w-[1170px] flex-1 content-center items-start justify-center gap-3';
  const style = compact
    ? undefined
    : { gridTemplateColumns: fit ? `repeat(${fit.columns}, ${fit.width}px)` : `repeat(${Math.min(members.length, 4)}, minmax(0, 1fr))` };

  return (
    <div ref={gridRef} aria-label="Участники" className={`relative ${layout}`} style={style}>
      {members.map((member) => {
        const speaking = member.micOn && !member.deafened && member.id === speakerId;
        const small = compact || (fit?.width ?? 220) < 220;
        const iconSize = small ? 'size-5' : 'size-7';
        const volume = participantVolumes[member.id]?.voice ?? 100;

        return (
          <motion.div
            key={member.id}
            className={compact ? 'min-w-0 w-[clamp(6rem,16vw,9.5rem)]' : 'min-w-0'}
            layout={!reducedMotion}
            transition={{ duration: 0.24, ease: 'easeOut' }}
          >
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <article
                  className={`echo-participant relative aspect-video min-h-0 w-full overflow-hidden border transition-colors duration-200 ${
                    compact ? 'rounded-lg' : 'max-h-full rounded-2xl'
                  } ${speaking ? 'border-emerald-400 ring-2 ring-emerald-400/70 shadow-emerald-500/20' : 'border-[#28282b]'}`}
                >
                  {member.isYou && cameraEnabled && cameraStream ? (
                    <LocalCameraVideo stream={cameraStream} />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center">
                      <Avatar
                        data-compact={small}
                        className={`echo-avatar-glow ${small ? 'size-7' : 'size-[84px] max-h-[45%] max-w-[45%] aspect-square h-auto'} transition-transform duration-200 ${
                          speaking ? 'scale-105' : ''
                        }`}
                      >
                        <AvatarFallback className="echo-avatar">
                          <span className={`echo-avatar-initial ${small ? 'text-xs' : 'text-[32px]'}`}>
                            {member.name.slice(0, 1).toUpperCase()}
                          </span>
                        </AvatarFallback>
                      </Avatar>
                    </div>
                  )}

                  <div
                    className={`absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 ${
                      member.isYou && cameraEnabled ? 'bg-gradient-to-t from-black/80 to-transparent' : ''
                    } ${small ? 'px-1.5 pb-1 pt-3' : 'px-3.5 pb-2.5 pt-10'}`}
                  >
                    <span className={`truncate font-medium text-white ${small ? 'text-[10px]' : 'text-xs'}`}>
                      {member.name}
                      {member.isYou && <span className="text-zinc-400"> • Вы</span>}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {member.deafened && (
                        <span className={`grid place-items-center rounded-full bg-[#7f1d1d] text-white ${iconSize}`}>
                          <VolumeX className="size-3.5" aria-hidden="true" />
                        </span>
                      )}
                      <span
                        className={`grid place-items-center rounded-full ${iconSize} ${
                          member.micOn ? (speaking ? 'bg-emerald-400 text-zinc-950' : 'bg-black/40 text-zinc-100') : 'bg-[#7f1d1d] text-white'
                        }`}
                      >
                        {member.micOn ? <Mic className="size-3.5" aria-hidden="true" /> : <MicOff className="size-3.5" aria-hidden="true" />}
                      </span>
                    </div>
                  </div>

                  {speaking && !small && (
                    <span className="absolute left-3 top-3 rounded-full bg-emerald-400 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-950">
                      Говорит
                    </span>
                  )}

                  {member.isYou && mask !== 'off' && !small && (
                    <span className="absolute right-3 top-3 rounded-full border border-emerald-500/50 bg-emerald-950/90 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300">
                      Маска: {masks[mask]}
                    </span>
                  )}
                </article>
              </ContextMenuTrigger>
              <VolumeMenu value={volume} label={`Громкость · ${member.name}`} onChange={(v) => onVolumeChange(member.id, v)} />
            </ContextMenu>
          </motion.div>
        );
      })}
    </div>
  );
}

function LocalCameraVideo({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay muted playsInline className="absolute inset-0 size-full scale-x-[-1] object-cover" />;
}

function VolumeMenu({
  label,
  value,
  onChange,
  container,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  container?: HTMLElement | null;
}) {
  const percent = new Intl.NumberFormat('ru-RU', { style: 'percent' }).format(value / 100);
  return (
    <ContextMenuContent container={container} aria-label={label} className="w-72 max-w-[calc(100vw-16px)] border-zinc-800 bg-zinc-950 p-3 text-zinc-100">
      <div className="flex items-center justify-between text-xs text-zinc-300">
        <span>{label}</span>
        <span className="font-mono text-emerald-300">{percent}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Сбросить громкость до 100%" onClick={() => onChange(100)}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
        </Button>
        <input
          aria-label={label}
          type="range"
          min="0"
          max="500"
          step="5"
          value={value}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
          className="h-1.5 min-w-0 flex-1 cursor-pointer accent-emerald-400"
        />
      </div>
    </ContextMenuContent>
  );
}

function DemoVoiceMaskMenu({ value, onChange }: { value: Mask; onChange: (mode: Mask) => void }) {
  const [listen, setListen] = useState(false);
  const [error, setError] = useState(false);
  const [source, setSource] = useState<MediaStreamAudioSourceNode | null>(null);

  useEffect(() => {
    if (!listen) return;
    let closed = false;
    let stream: MediaStream | undefined;
    let ctx: AudioContext | undefined;
    const stop = () => {
      closed = true;
      stream?.getTracks().forEach((track) => track.stop());
      void ctx?.close();
    };
    const start = async () => {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      await ctx.resume();
      if (closed) return;
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
      if (closed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.getAudioTracks()[0].onended = () => setListen(false);
      setSource(ctx.createMediaStreamSource(stream));
    };
    void start().catch(() => {
      if (!closed) {
        setError(true);
        setListen(false);
      }
    });
    return stop;
  }, [listen]);

  useEffect(() => {
    if (!listen) {
      setSource(null);
      return;
    }
    if (!source) return;
    const volume = new GainNode(source.context, { gain: 0.6 });
    const disconnect = connectMask(source, volume, value);
    volume.connect(source.context.destination);
    return () => {
      disconnect();
      volume.disconnect();
    };
  }, [listen, source, value]);

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) {
          setListen(false);
          setError(false);
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          className="echo-call-control"
          data-tone={value === 'off' ? 'neutral' : 'active'}
          aria-label="Маска голоса"
          data-tip={value === 'off' ? 'Маска голоса' : `Маска голоса · ${masks[value]}`}
        >
          <span className="echo-call-icon">
            <LottieHoverIcon name="mask" />
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" sideOffset={10} collisionPadding={8} className="echo-call-settings w-72 border-zinc-800 bg-zinc-950 p-3 text-zinc-100">
        <DropdownMenuLabel className="px-0 pt-0">Маска голоса</DropdownMenuLabel>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(Object.keys(masks) as Mask[]).map((mode) => {
            const Icon = maskIcons[mode];
            return (
              <DropdownMenuItem
                key={mode}
                onSelect={(event) => {
                  if (listen) event.preventDefault();
                  onChange(mode);
                }}
                aria-current={value === mode}
                className="cursor-pointer gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-xs text-zinc-300 first:col-span-2 focus:bg-zinc-800 focus:text-white aria-[current=true]:border-emerald-500/60 aria-[current=true]:bg-emerald-950 aria-[current=true]:text-emerald-300"
              >
                <Icon className="size-4" />
                {masks[mode]}
                {value === mode && <Check className="ml-auto size-4" />}
              </DropdownMenuItem>
            );
          })}
        </div>
        <DropdownMenuSeparator className="my-3 bg-zinc-800" />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            setError(false);
            setListen(!listen);
          }}
          role="menuitemcheckbox"
          aria-checked={listen}
          className="cursor-pointer justify-between px-1 focus:bg-zinc-800 focus:text-white"
        >
          Слышать себя
          <span aria-hidden="true" className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${listen ? 'bg-emerald-500' : 'bg-zinc-700'}`}>
            <span className={`size-4 rounded-full bg-white transition-transform ${listen ? 'translate-x-4' : ''}`} />
          </span>
        </DropdownMenuItem>
        <p className="px-1 pt-1 text-xs text-zinc-400">Живой Web Audio предпросмотр, пока меню открыто.</p>
        {error && <p role="alert" className="px-1 pt-2 text-xs text-red-400">Нет доступа к микрофону в браузере.</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DemoSettingsMenu({
  shareFps,
  onShareFpsChange,
  recordingEnabled,
  onRecordingChange,
  onStartLiveScreen,
}: {
  shareFps: ShareQuality;
  onShareFpsChange: (v: ShareQuality) => void;
  recordingEnabled: boolean;
  onRecordingChange: (v: boolean) => void;
  onStartLiveScreen: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="icon" className="echo-call-control" data-tip="Параметры" aria-label="Настройки звонка">
          <span className="echo-call-icon">
            <LottieHoverIcon name="settings" />
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} collisionPadding={8} className="echo-call-settings w-72 border-zinc-800 bg-zinc-950 p-3 text-zinc-100">
        <DropdownMenuLabel className="px-0 text-zinc-100">Параметры</DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-zinc-800" />
        <div className="grid grid-cols-1 gap-3 pt-3">
          <div className="grid gap-1.5">
            <span className="text-xs text-zinc-400">Качество демонстрации</span>
            <Select value={shareFps} onValueChange={(v) => onShareFpsChange(v as ShareQuality)}>
              <SelectTrigger aria-label="Качество демонстрации" className="border-zinc-700 bg-zinc-900 text-zinc-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="15">1080p · 15 FPS</SelectItem>
                <SelectItem value="30">1080p · 30 FPS</SelectItem>
                <SelectItem value="60">1080p · 60 FPS</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2 border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 hover:text-white"
            onClick={onStartLiveScreen}
          >
            <MonitorUp className="size-4" />
            Поделиться своим экраном
          </Button>
        </div>
        <DropdownMenuSeparator className="my-4 bg-zinc-800" />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          role="switch"
          aria-checked={recordingEnabled}
          className="w-full justify-between px-1 text-zinc-100"
          onClick={() => onRecordingChange(!recordingEnabled)}
        >
          Запись клипов
          <span aria-hidden="true" className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${recordingEnabled ? 'bg-emerald-500' : 'bg-zinc-700'}`}>
            <span className={`size-4 rounded-full bg-white transition-transform ${recordingEnabled ? 'translate-x-4' : ''}`} />
          </span>
        </Button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
