export interface ProgressProblem {
  id: string;
  slug: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topics: string[];
  failureHints: { tag: string; concept: string }[];
}

export interface ProgressSubmission {
  id: string;
  problemId: string;
  verdict: string;
  hintsUsed: number;
  createdAt: Date;
  failedTag?: string;
}

export function normalizeTz(tz?: string): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export function dayKey(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekStart(key: string): string {
  const d = new Date(`${key}T00:00:00Z`);
  return addDays(key, -((d.getUTCDay() + 6) % 7));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeSummary(i: {
  problems: ProgressProblem[];
  submissions: ProgressSubmission[];
  tz: string;
  now: Date;
}) {
  const { problems, tz, now } = i;
  const byId = new Map(problems.map((p) => [p.id, p]));
  const subs = i.submissions
    .filter((s) => byId.has(s.problemId))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const today = dayKey(now, tz);
  const thisWeek = weekStart(today);

  const firstSolve = new Map<string, ProgressSubmission>();
  const touched = new Set<string>();
  const activeDays = new Set<string>();
  let accepted = 0;

  for (const s of subs) {
    touched.add(s.problemId);
    if (s.verdict === "accepted") {
      accepted++;
      activeDays.add(dayKey(s.createdAt, tz));
      if (!firstSolve.has(s.problemId)) firstSolve.set(s.problemId, s);
    }
  }

  const solved = firstSolve.size;
  const attempted = [...touched].filter((id) => !firstSolve.has(id)).length;

  const byDifficulty = {
    Easy: { solved: 0, total: 0 },
    Medium: { solved: 0, total: 0 },
    Hard: { solved: 0, total: 0 },
  };
  for (const p of problems) {
    byDifficulty[p.difficulty].total++;
    if (firstSolve.has(p.id)) byDifficulty[p.difficulty].solved++;
  }

  // streak
  const yesterday = addDays(today, -1);
  let current = 0;
  let cursor: string | null = activeDays.has(today) ? today : activeDays.has(yesterday) ? yesterday : null;
  while (cursor && activeDays.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of [...activeDays].sort()) {
    run = prev && addDays(prev, 1) === k ? run + 1 : 1;
    if (run > best) best = run;
    prev = k;
  }

  // hints
  const solves = [...firstSolve.values()];
  const hintsList = solves.map((s) => s.hintsUsed);
  const averageOnSolves = hintsList.length ? round1(hintsList.reduce((a, b) => a + b, 0) / hintsList.length) : null;
  const independentSolves = hintsList.filter((h) => h === 0).length;

  const weekMap = new Map<string, number[]>();
  for (const s of solves) {
    const ws = weekStart(dayKey(s.createdAt, tz));
    weekMap.set(ws, [...(weekMap.get(ws) ?? []), s.hintsUsed]);
  }
  const hintTrend = [];
  for (let w = 7; w >= 0; w--) {
    const ws = addDays(thisWeek, -7 * w);
    const arr = weekMap.get(ws) ?? [];
    hintTrend.push({
      weekStart: ws,
      solves: arr.length,
      avgHints: arr.length ? round1(arr.reduce((a, b) => a + b, 0) / arr.length) : null,
    });
  }
  const solvedThisWeek = weekMap.get(thisWeek)?.length ?? 0;

  // topics
  const topicMap = new Map<string, { solved: number; attempted: number; total: number; independent: number; sum: number }>();
  for (const p of problems) {
    const fs = firstSolve.get(p.id);
    const contribution = fs ? (fs.hintsUsed === 0 ? 1 : 0.6) : 0;
    for (const t of p.topics) {
      const e = topicMap.get(t) ?? { solved: 0, attempted: 0, total: 0, independent: 0, sum: 0 };
      e.total++;
      e.sum += contribution;
      if (touched.has(p.id)) e.attempted++;
      if (fs) {
        e.solved++;
        if (fs.hintsUsed === 0) e.independent++;
      }
      topicMap.set(t, e);
    }
  }
  const topics = [...topicMap.entries()]
    .map(([topic, e]) => ({
      topic,
      solved: e.solved,
      attempted: e.attempted,
      total: e.total,
      independent: e.independent,
      mastery: Math.round((100 * e.sum) / e.total),
    }))
    .sort((a, b) => a.mastery - b.mastery || a.topic.localeCompare(b.topic));

  // recurring patterns (last 30 days)
  const cutoff = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const patMap = new Map<string, { count: number; problems: Set<string>; concept?: string }>();
  for (const s of subs) {
    if (!s.failedTag || s.failedTag === "basic" || s.createdAt.getTime() < cutoff) continue;
    const p = byId.get(s.problemId)!;
    const e = patMap.get(s.failedTag) ?? { count: 0, problems: new Set<string>() };
    e.count++;
    e.problems.add(p.title);
    e.concept ??= p.failureHints.find((h) => h.tag === s.failedTag)?.concept;
    patMap.set(s.failedTag, e);
  }
  const recurringPatterns = [...patMap.entries()]
    .map(([tag, e]) => ({
      tag,
      concept: e.concept ?? tag.replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase()),
      count: e.count,
      problems: [...e.problems].slice(0, 3),
    }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 5);

  const recent = [...subs]
    .reverse()
    .slice(0, 10)
    .map((s) => {
      const p = byId.get(s.problemId)!;
      return {
        submissionId: s.id,
        problemSlug: p.slug,
        problemTitle: p.title,
        verdict: s.verdict,
        hintsUsed: s.hintsUsed,
        createdAt: s.createdAt.toISOString(),
      };
    });

  return {
    totals: {
      solved,
      totalProblems: problems.length,
      attempted,
      submissions: subs.length,
      acceptanceRate: subs.length ? Math.round((100 * accepted) / subs.length) : null,
      solvedThisWeek,
    },
    byDifficulty,
    streak: { current, best, activeToday: activeDays.has(today) },
    hints: { averageOnSolves, solvesCounted: solved, independentSolves },
    hintTrend,
    topics,
    recurringPatterns,
    recent,
  };
}

export type ProgressSummary = ReturnType<typeof computeSummary>;

export function computeStatuses(i: {
  problems: ProgressProblem[];
  submissions: ProgressSubmission[];
}): Record<string, "solved" | "attempted"> {
  const out: Record<string, "solved" | "attempted"> = {};
  const byId = new Map(i.problems.map((p) => [p.id, p]));
  for (const s of i.submissions) {
    const p = byId.get(s.problemId);
    if (!p) continue;
    if (s.verdict === "accepted") out[p.slug] = "solved";
    else if (!out[p.slug]) out[p.slug] = "attempted";
  }
  return out;
}