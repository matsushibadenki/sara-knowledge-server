// Small, offline analogue of anchor-only pair selection (arXiv:2611.41696v1).
// Labels are read only after selection, so they cannot affect which pairs are bought.
const labels = ['steady', 'rising', 'falling', 'oscillating'];
const distance = (a, b) => a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0);

function select(pool, budget, vector, first) {
  const selected = [pool[first]];
  while (selected.length < budget) {
    let farthest;
    let bestDistance = -1;
    for (const sample of pool) {
      if (selected.includes(sample)) continue;
      const nearest = Math.min(...selected.map((other) => distance(vector(sample), vector(other))));
      if (nearest > bestDistance) {
        farthest = sample;
        bestDistance = nearest;
      }
    }
    selected.push(farthest);
  }
  return selected;
}

function randomDraw(pool, budget, seed) {
  const samples = [...pool];
  for (let i = 0; i < budget; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = i + Math.floor(seed / 2 ** 32 * (samples.length - i));
    [samples[i], samples[j]] = [samples[j], samples[i]];
  }
  return samples.slice(0, budget);
}

function score(selected, heldOut, vector) {
  const matches = heldOut.filter((sample) => {
    const nearest = selected.reduce((best, entry) =>
      distance(vector(sample), vector(entry)) < distance(vector(sample), vector(best)) ? entry : best);
    return nearest.label === sample.label;
  });
  return { coverage: new Set(selected.map(({ label }) => label)).size, correct: matches.length };
}

export function anchorReviewExperiment() {
  const sample = (label, index) => {
    const state = labels.map((candidate) => Number(candidate === label));
    const irrelevant = index % 4;
    return { label, state, sensor: [irrelevant] };
  };
  const pool = labels.flatMap((label, i) =>
    Array.from({ length: [25, 15, 7, 3][i] }, (_, j) => sample(label, j)));
  const heldOut = labels.flatMap((label) => Array.from({ length: 8 }, (_, i) => sample(label, 100 + i)));
  const state = ({ state }) => state;
  const sensor = ({ sensor }) => sensor;
  const budget = 4;
  const trials = 64;
  const results = { random: [], stateAnchor: [], nuisanceAnchor: [] };
  for (let seed = 1; seed <= trials; seed++) {
    const shuffled = randomDraw(pool, pool.length, Math.imul(seed, 2654435761));
    results.random.push(score(shuffled.slice(0, budget), heldOut, state));
    results.stateAnchor.push(score(select(shuffled, budget, state, 0), heldOut, state));
    // Score in the same state space to isolate the effects of *selection*.
    results.nuisanceAnchor.push(score(select(shuffled, budget, sensor, 0), heldOut, state));
  }
  return {
    budget, trials, candidates: pool.length, heldOut: heldOut.length,
    arms: Object.fromEntries(Object.entries(results).map(([arm, values]) => [arm, {
      meanLabelCoverage: values.reduce((sum, row) => sum + row.coverage, 0) / trials,
      accuracy: values.reduce((sum, row) => sum + row.correct, 0) / (trials * heldOut.length),
    }])),
  };
}

if (import.meta.main) console.log(JSON.stringify(anchorReviewExperiment(), null, 2));
