'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, MouseEvent } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Trash2, Upload } from 'lucide-react';
import { LottieHoverIcon } from './lottie-icon';
import { Button } from '@/components/ui/button';

type PresetId = 'airhorn' | 'rimshot' | 'applause' | 'alert' | 'fanfare' | 'boom' | 'sparkle' | 'oops';

type DemoSlot =
  | { kind: 'preset'; id: PresetId; emoji: string; label: string; duration: number }
  | { kind: 'file'; file: File; emoji: string; label: string };

const PRESET_SLOTS: DemoSlot[] = [
  { kind: 'preset', id: 'airhorn', emoji: '🔥', label: 'Аирхорн', duration: 0.9 },
  { kind: 'preset', id: 'rimshot', emoji: '🥁', label: 'Бадум-тсс', duration: 0.85 },
  { kind: 'preset', id: 'applause', emoji: '👏', label: 'Аплодисменты', duration: 1.1 },
  { kind: 'preset', id: 'alert', emoji: '🚨', label: 'Тревога', duration: 0.85 },
  { kind: 'preset', id: 'fanfare', emoji: '🎺', label: 'Фанфары', duration: 1.0 },
  { kind: 'preset', id: 'boom', emoji: '💥', label: 'Бум', duration: 0.9 },
  { kind: 'preset', id: 'sparkle', emoji: '✨', label: 'Магия', duration: 0.8 },
  { kind: 'preset', id: 'oops', emoji: '😂', label: 'Ой-ой', duration: 0.75 },
];

const AUDIO_FILES = 'audio/*,.wav,.mp3,.ogg,.m4a,.flac,.opus,.aac';

function playPresetSound(ctx: AudioContext, dest: AudioNode, id: PresetId) {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.32, now);
  master.connect(dest);

  if (id === 'airhorn') {
    for (const freq of [392, 493.88, 587.33]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.96, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.06);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.03);
      g.gain.setValueAtTime(0.26, now + 0.65);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
      osc.connect(g).connect(master);
      osc.start(now);
      osc.stop(now + 0.9);
    }
  } else if (id === 'rimshot') {
    const hits = [
      { t: 0, f: 170, dur: 0.14 },
      { t: 0.18, f: 130, dur: 0.14 },
    ];
    for (const h of hits) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(h.f, now + h.t);
      osc.frequency.exponentialRampToValueAtTime(55, now + h.t + h.dur);
      g.gain.setValueAtTime(0.8, now + h.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + h.t + h.dur);
      osc.connect(g).connect(master);
      osc.start(now + h.t);
      osc.stop(now + h.t + h.dur + 0.02);
    }
    const noiseLen = Math.floor(ctx.sampleRate * 0.45);
    const buf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.14));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5000;
    src.connect(hp).connect(master);
    src.start(now + 0.36);
  } else if (id === 'applause') {
    const len = Math.floor(ctx.sampleRate * 1.1);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      const clap = Math.sin(i / 480) > 0.2 ? 1 : 0.35;
      data[i] = (Math.random() * 2 - 1) * env * clap * 0.7;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 0.7;
    src.connect(bp).connect(master);
    src.start(now);
  } else if (id === 'alert') {
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.38;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(660, t);
      osc.frequency.linearRampToValueAtTime(980, t + 0.16);
      osc.frequency.linearRampToValueAtTime(660, t + 0.32);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  } else if (id === 'fanfare') {
    const notes = [
      { t: 0, f: 523.25, d: 0.16 },
      { t: 0.16, f: 659.25, d: 0.16 },
      { t: 0.32, f: 783.99, d: 0.16 },
      { t: 0.48, f: 1046.5, d: 0.48 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      g.gain.setValueAtTime(0.55, now + n.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(g).connect(master);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    }
  } else if (id === 'boom') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.75);
    g.gain.setValueAtTime(1.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + 0.88);
  } else if (id === 'sparkle') {
    const freqs = [880, 1174.66, 1396.91, 1760, 2349.32];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  } else if (id === 'oops') {
    const notes = [
      { t: 0, f: 420, end: 360, d: 0.25 },
      { t: 0.28, f: 350, end: 220, d: 0.44 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      osc.frequency.setValueAtTime(n.f, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.end, now + n.t + n.d);
      g.gain.setValueAtTime(0.35, now + n.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(lp).connect(g).connect(master);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    }
  }
}

function pulseSlot(event: MouseEvent<HTMLButtonElement>) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const button = event.currentTarget;
  const pulse = button.querySelector<HTMLElement>('[data-slot-pulse]');
  if (pulse) {
    const { left, top, width, height } = button.getBoundingClientRect();
    const x = event.detail ? event.clientX - left : width / 2;
    const y = event.detail ? event.clientY - top : height / 2;
    const diameter = 2 * Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    pulse.getAnimations().forEach((a) => a.cancel());
    Object.assign(pulse.style, { left: `${x}px`, top: `${y}px`, width: `${diameter}px`, height: `${diameter}px` });
    pulse.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.12)', opacity: 0.9 },
        { opacity: 0.65, offset: 0.35 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
      ],
      { duration: 450, easing: 'ease-out' },
    );
  }
  button.querySelector('[data-slot-emoji]')?.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: 0.4 }, { transform: 'scale(1)' }],
    { duration: 230, easing: 'ease-out' },
  );
}

export function Soundpad({ muted, onPlayLabel }: { muted: boolean; onPlayLabel?: (label: string) => void }) {
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<(DemoSlot | null)[]>(PRESET_SLOTS);
  const [playing, setPlaying] = useState<{ index: number; duration: number; key: number } | null>(null);
  const [managing, setManaging] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadIndexRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      void audioRef.current?.close();
    };
  }, []);

  const getAudio = useCallback(async () => {
    if (!audioRef.current) {
      audioRef.current = new AudioContext();
    }
    if (audioRef.current.state === 'suspended') {
      await audioRef.current.resume();
    }
    return audioRef.current;
  }, []);

  const triggerSlot = async (index: number, event: MouseEvent<HTMLButtonElement>) => {
    const slot = slots[index];
    if (!slot) {
      uploadIndexRef.current = index;
      fileInputRef.current?.click();
      return;
    }
    pulseSlot(event);
    onPlayLabel?.(`${slot.emoji} ${slot.label}`);

    let duration = slot.kind === 'preset' ? slot.duration : 1.5;
    if (!muted) {
      try {
        const ctx = await getAudio();
        if (slot.kind === 'preset') {
          playPresetSound(ctx, ctx.destination, slot.id);
        } else {
          const buffer = await ctx.decodeAudioData(await slot.file.arrayBuffer());
          duration = Math.min(buffer.duration, 10);
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.start();
        }
      } catch {
        // Fallback visual pulse even if audio context is blocked
      }
    }

    const key = Date.now();
    setPlaying({ index, duration, key });
    window.setTimeout(() => {
      setPlaying((current) => (current?.key === key ? null : current));
    }, Math.round(duration * 1000));
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const idx = uploadIndexRef.current;
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 16) || 'Звук';
    setSlots((prev) => prev.map((s, i) => (i === idx ? { kind: 'file', file, emoji: '🔊', label: cleanName } : s)));
  };

  return (
    <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setManaging(false); }}>
      <Popover.Trigger asChild>
        <Button
          variant="secondary"
          size="icon"
          className="echo-call-control"
          data-tone={open ? 'active' : 'neutral'}
          data-tip="Саундпад"
          aria-label="Саундпад"
          aria-expanded={open}
        >
          <span className="echo-call-icon">
            <LottieHoverIcon name="micro" />
          </span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          sideOffset={12}
          collisionPadding={8}
          className="z-50 w-[308px] rounded-2xl border border-zinc-800 bg-zinc-950/95 p-3 text-zinc-100 shadow-2xl backdrop-blur-md"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-white">Саундпад</p>
              <p className="text-[11px] text-zinc-400">Нажмите на слот, чтобы проиграть звук</p>
            </div>
            <button
              type="button"
              onClick={() => setManaging((m) => !m)}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                managing ? 'bg-zinc-200 text-zinc-950' : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {managing ? 'Готово' : 'Свои'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {slots.map((slot, index) => {
              const isPlaying = playing?.index === index;
              return (
                <div key={index} className="relative">
                  <button
                    type="button"
                    onClick={(event) => void triggerSlot(index, event)}
                    title={slot ? slot.label : 'Загрузить звук'}
                    className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border transition-colors ${
                      isPlaying
                        ? 'border-white/40 bg-zinc-800 text-white'
                        : slot
                          ? 'border-zinc-800 bg-zinc-900/90 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800/90'
                          : 'border-dashed border-zinc-800 bg-zinc-950 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'
                    }`}
                  >
                    <span data-slot-pulse className="echo-soundpad-pulse pointer-events-none absolute rounded-full opacity-0" />
                    {slot ? (
                      <>
                        <span data-slot-emoji className="text-xl leading-none">{slot.emoji}</span>
                        <span className="max-w-[90%] truncate text-[10px] text-zinc-400">{slot.label}</span>
                      </>
                    ) : (
                      <Upload className="size-4" />
                    )}
                    {isPlaying && (
                      <span
                        key={playing.key}
                        aria-hidden="true"
                        className="echo-soundpad-progress pointer-events-none absolute inset-x-2 bottom-1.5 h-0.5 origin-left rounded-full"
                        style={{ animationDuration: `${playing.duration}s` }}
                      />
                    )}
                  </button>
                  {managing && slot && (
                    <button
                      type="button"
                      aria-label={`Очистить слот ${slot.label}`}
                      onClick={() => setSlots((prev) => prev.map((s, i) => (i === index ? null : s)))}
                      className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-red-900 hover:text-white"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <input ref={fileInputRef} type="file" accept={AUDIO_FILES} className="hidden" onChange={handleFileChange} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
