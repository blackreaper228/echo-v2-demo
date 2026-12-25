export const masks = {
  off: 'Без маски',
  robot: 'Робот',
  radio: 'Рация',
  echo: 'Эхо',
  chorus: 'Хор',
  giant: 'Великан',
  chipmunk: 'Бурундук',
};
export type Mask = keyof typeof masks;

export function connectMask(input: AudioNode, output: AudioNode, mode: Mask) {
  const ctx = input.context;
  const sources: AudioScheduledSourceNode[] = [];
  const gain = (value: number) => new GainNode(ctx, { gain: value });
  const modulate = (param: AudioParam, frequency: number, depth: number) => {
    const oscillator = new OscillatorNode(ctx, { frequency });
    oscillator.connect(gain(depth)).connect(param);
    sources.push(oscillator);
  };

  if (mode === 'robot') {
    const ring = gain(0.18);
    modulate(ring.gain, 76, 1.1);
    input.connect(ring).connect(output);
  } else if (mode === 'radio') {
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1550, Q: 1.4 });
    const curve = Float32Array.from({ length: 1025 }, (_, i) => 0.32 * Math.tanh((i / 512 - 1) * 12));
    input.connect(band).connect(new WaveShaperNode(ctx, { curve })).connect(output);
  } else if (mode === 'echo') {
    input.connect(gain(0.78)).connect(output);
    for (const [seconds, level] of [[0.21, 0.38], [0.42, 0.18], [0.63, 0.08]]) {
      input.connect(new DelayNode(ctx, { delayTime: seconds })).connect(gain(level)).connect(output);
    }
  } else if (mode === 'chorus') {
    input.connect(gain(0.6)).connect(output);
    for (const rate of [0.85, 1.45]) {
      const delay = new DelayNode(ctx, { delayTime: 0.016 * rate });
      modulate(delay.delayTime, rate, 0.004);
      input.connect(delay).connect(gain(0.32)).connect(output);
    }
  } else if (mode === 'giant' || mode === 'chipmunk') {
    const ratio = mode === 'giant' ? 0.7 : 1.45;
    const length = Math.round(ctx.sampleRate * 0.09);
    for (const offset of [0, length >> 1]) {
      const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      const ramp = buffer.getChannelData(0);
      const envelope = buffer.getChannelData(1);
      for (let i = 0; i < length; i++) {
        const phase = ((i + offset) % length) / length;
        ramp[i] = (ratio > 1 ? 1 - phase : phase) * Math.abs(1 - ratio) * length / ctx.sampleRate;
        envelope[i] = Math.sin(Math.PI * phase) ** 2;
      }
      const control = new AudioBufferSourceNode(ctx, { buffer, loop: true });
      const split = control.connect(new ChannelSplitterNode(ctx, { numberOfOutputs: 2 }));
      const delay = new DelayNode(ctx, { maxDelayTime: 0.1 });
      const volume = gain(0);
      split.connect(delay.delayTime, 0);
      split.connect(volume.gain, 1);
      input.connect(delay).connect(volume).connect(output);
      sources.push(control);
    }
  } else {
    input.connect(output);
  }
  const start = ctx.currentTime;
  sources.forEach((source) => source.start(start));
  return () => {
    sources.forEach((source) => source.stop());
    input.disconnect();
  };
}
