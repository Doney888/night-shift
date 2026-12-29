export type Chip = { id: string; g: [number, number, number, number] };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Stable six-chip seed archive. Gene order: cost, tempo, cooling, resistance. */
export function initial(): Chip[] {
  return [
    { id: 'NS-01', g: [5, 0, 3, 1] }, { id: 'NS-02', g: [12, 1, 3, 1] },
    { id: 'NS-03', g: [8, 2, 1, 2] }, { id: 'NS-04', g: [9, 1, 2, 3] },
    { id: 'NS-05', g: [7, 3, 0, 0] }, { id: 'NS-06', g: [10, 0, 2, 2] },
  ];
}

/** Bellman decision for the one-step diagnosis problem. */
export function solve(chip: Chip, p: number, attack: boolean, pavel: boolean, profile: boolean): { protocol: string; score: number; protection: number; seconds: number; hot: boolean; heat: number; action: string } {
  if (!chip || !Array.isArray(chip.g) || chip.g.length !== 4 || chip.g.some(v => !Number.isFinite(v))) throw new Error('Некорректный чип');
  const [cost] = chip.g;
  p = clamp(Number.isFinite(p) ? p : 0, 0, 1);
  const fault = Math.max(90, pavel ? 65 : 35); // diagnose vs reset after a known local fault
  const cyber = Math.max(0, pavel ? 65 : 35); // isolate vs reset after a known attack
  const score = p * fault + (1 - p) * cyber - cost;
  const diagnose = score > 60 + 1e-9;
  const action = diagnose ? 'Диагностика' : 'Сброс';
  const protocol = diagnose ? (attack ? 'Изоляция' : 'Калибровка') : 'Сброс';
  const protection = diagnose ? (attack ? cyber : 90) : 60;
  return { protocol, score, protection, ...operationDuration(chip, p, diagnose, profile), action };
}

export function operationDuration(chip: Chip, p: number, diagnose: boolean, profile: boolean) {
  const [, tempo, cooling, resistance] = chip.g;
  const interference = Math.max(0, Math.round(3 * (1 - p)) - resistance);
  const heat = tempo + interference + (diagnose ? 1 : 0);
  const hot = heat > cooling;
  const seconds = (diagnose ? 60 : 40) - 4 * tempo + (hot ? 20 : 0) + (profile ? 0 : 28);
  return { seconds, hot, heat };
}

/** Deterministic, replayable GA generation: two complementary cuts (2), then a seeded parent order and cut (1 or 3), with one seeded single-gene mutation. */
export function offspringDetails(a: Chip, b: Chip, existingIds: Iterable<string>, generation: number): { chips: Chip[]; details: { left: string; right: string; cut: number; mutation: { gene: number; from: number; to: number } | null }[] } {
  if (!a || !b || a.id === b.id) throw new Error('Нужны два разных родителя');
  const used = new Set(existingIds);
  const makeId = () => { let n = 1; while (used.has(`GA-${generation}-${String(n).padStart(2, '0')}`)) n++; const id = `GA-${generation}-${String(n).padStart(2, '0')}`; used.add(id); return id; };
  let seed = [...a.id, ...b.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, generation >>> 0);
  const rand = (max: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 16) % max; };
  const child = (left: Chip, right: Chip, cut: number) => ({ chip: { id: makeId(), g: [...left.g.slice(0, cut), ...right.g.slice(cut)] as Chip['g'] }, detail: { left: left.id, right: right.id, cut, mutation: null as { gene: number; from: number; to: number } | null } });
  const first = child(a, b, 2), second = child(b, a, 2), kids = [first, second];
  const reverse = rand(2) === 1;
  kids.push(child(reverse ? b : a, reverse ? a : b, rand(2) ? 3 : 1));
  const target = kids[rand(3)].chip, detail = kids.find(k=>k.chip===target)!.detail, gene = rand(4), options = gene === 0 ? [5,6,7,8,9,10,11,12] : [0,1,2,3];
  const alternatives = options.filter(v => v !== target.g[gene]);
  const from = target.g[gene], to = alternatives[rand(alternatives.length)]; target.g[gene] = to; detail.mutation = { gene, from, to };
  return { chips: kids.map(k=>k.chip), details: kids.map(k=>k.detail) };
}

export function offspring(a: Chip, b: Chip, existingIds: Iterable<string>, generation: number): Chip[] {
  return offspringDetails(a,b,existingIds,generation).chips;
}

export type Trial = { p: number; attack: boolean; pavel: boolean; profile: boolean; limit: number };
// Identical conditions for every candidate in one generation. Each set
// contrasts local equipment, an ambiguous station incident without a cyber
// specialist, and a cyber incident with a specialist working off-profile.
// Limits measure work duration, not arrival. F/S/T/H remain unchanged.
const trialSets: Trial[][] = [
  [{p:.8,attack:false,pavel:false,profile:true,limit:55}, {p:.56,attack:true,pavel:false,profile:true,limit:55}, {p:.25,attack:true,pavel:true,profile:false,limit:75}],
  [{p:.8,attack:false,pavel:false,profile:true,limit:55}, {p:.56,attack:true,pavel:false,profile:true,limit:55}, {p:.25,attack:true,pavel:true,profile:false,limit:75}],
  [{p:.75,attack:false,pavel:false,profile:true,limit:55}, {p:.56,attack:true,pavel:false,profile:true,limit:55}, {p:.2,attack:true,pavel:true,profile:false,limit:75}],
];

/** Current-generation scenarios shared by the laboratory and offline experiments. */
export function labTrials(generation: number): Trial[] {
  const index = ((Math.floor(generation) % trialSets.length) + trialSets.length) % trialSets.length;
  return trialSets[index].map(t => ({ ...t }));
}

/** Fitness on exactly the displayed trials; all three criteria use raw values. */
export function gradeChip(chip: Chip, trials: readonly Trial[], weights: readonly number[]) {
  if (!trials.length || weights.length !== 3) throw new Error('Нужны испытания и три веса');
  const results = trials.map(t => solve(chip, t.p, t.attack, t.pavel, t.profile));
  const S = results.reduce((n, r) => n + r.protection / 100, 0) / results.length;
  const T = results.filter((r, i) => r.seconds <= trials[i].limit).length / results.length;
  const H = results.filter(r => !r.hot).length / results.length;
  return { results, S, T, H, F: weights[0] * S + weights[1] * T + weights[2] * H };
}
