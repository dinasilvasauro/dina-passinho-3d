// The arrow chart for "Cria de Verdade". Measured from the mp3: a steady
// 150 BPM with the first downbeat at 0 s, so every note sits on a 16th step.
export const BPM = 150;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const PHRASE = BAR * 4;
const STEP = BAR / 16;

export const LANES = ['left', 'down', 'up', 'right'];

// Each rhythm lists the 16th steps of one bar that carry an arrow. The 6s come
// from the tamborzão, the syncopated funk beat of the song.
const RHYTHMS = [
  [[0, 8]],
  [[0, 8, 12], [0, 4, 8], [0, 6, 12]],
  [[0, 4, 8, 12], [0, 6, 8, 12], [0, 4, 6, 12]],
  [[0, 4, 6, 8, 12], [0, 6, 8, 12, 14], [0, 4, 8, 10, 12]],
  [[0, 4, 6, 8, 10, 12], [0, 2, 4, 8, 12, 14], [0, 2, 6, 8, 12, 14]],
];

// Density climbs with the song. [first bar, rhythm level, jumps?]
const SECTIONS = [
  [2, 0, false],
  [10, 1, false],
  [18, 2, false],
  [26, 3, false], // The beat drops.
  [42, 3, true],
  [52, 3, false], // Breakdown.
  [62, 4, true], // Final drop.
];
const LAST_BAR = 73; // One closing jump, just before the fade-out.

export function buildChart() {
  // Seeded, so the chart is the same on every play.
  let seed = 150;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const notes = [];
  const add = (bar, step, lane) => notes.push({ time: bar * BAR + step * STEP, lane });

  let lastLane = -1;
  const makeMotif = (level) => {
    const rhythm = RHYTHMS[level][Math.floor(random() * RHYTHMS[level].length)];
    return rhythm.map((step) => {
      let lane;
      do lane = Math.floor(random() * 4); while (lane === lastLane);
      lastLane = lane;
      return { step, lane };
    });
  };

  SECTIONS.forEach(([from, level, jumps], i) => {
    const end = i + 1 < SECTIONS.length ? SECTIONS[i + 1][0] : LAST_BAR;
    for (let phrase = from; phrase < end; phrase += 4) {
      // Four bars: a motif, its mirror image, the motif again, then an answer.
      const motif = makeMotif(level);
      const mirror = motif.map(({ step, lane }) => ({ step, lane: 3 - lane }));
      const bars = [motif, mirror, motif, makeMotif(level)];
      for (let b = 0; b < 4 && phrase + b < end; b++) {
        bars[b].forEach(({ step, lane }) => {
          add(phrase + b, step, lane);
          if (jumps && step === 0 && b % 2 === 0) add(phrase + b, step, 3 - lane);
        });
      }
    }
  });
  add(LAST_BAR, 0, 0);
  add(LAST_BAR, 0, 3);

  // No arrow follows another in the same lane within three 16th
  // steps: quick repeats are awkward on a touch screen.
  const lastTime = [-9, -9, -9, -9];
  return notes.filter(({ time, lane }) => {
    if (time - lastTime[lane] < BEAT * 0.75) return false;
    lastTime[lane] = time;
    return true;
  });
}
