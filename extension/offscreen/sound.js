/*
 * Muse PRO: three short sounds, made on the spot. There are no audio files.
 */
'use strict';

/** [frequency in Hz, start in seconds, length in seconds, loudness] */
const NOTES = {
  done: [[659.25, 0, 0.5, 0.5], [987.77, 0.11, 0.75, 0.42]],
  waiting: [[587.33, 0, 0.28, 0.5], [587.33, 0.24, 0.28, 0.5], [783.99, 0.48, 0.7, 0.45]],
  approved: [[1174.66, 0, 0.18, 0.22]],
};

let audio = null;

function note([frequency, start, length, loudness], output) {
  const at = audio.currentTime + 0.02 + start;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loudness, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(output);
  // A quiet octave above gives the tone some body.
  for (const [multiple, level] of [[1, 1], [2, 0.18]]) {
    const oscillator = audio.createOscillator();
    const part = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency * multiple;
    part.gain.value = level;
    oscillator.connect(part).connect(gain);
    oscillator.start(at);
    oscillator.stop(at + length + 0.05);
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'muse-pro:play' || !NOTES[message.kind]) return;
  audio ??= new AudioContext();
  const master = audio.createGain();
  master.gain.value = message.volume;
  master.connect(audio.destination);
  for (const entry of NOTES[message.kind]) note(entry, master);
});
