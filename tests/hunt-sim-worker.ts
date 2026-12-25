// Mario Chase: ein Rechenfaden der Balance-Simulation (tests/hunt-sim.test.ts). Jede Runde hängt nur von ihrem Seed ab.
import { parentPort } from "node:worker_threads";
import type { HuntArena } from "../src/shared/hunt.ts";
import { playRound } from "./hunt-bots.ts";

export type SimJob = { arena: HuntArena; f: number; seed: number; seconds: number };
export type SimResult = { job: SimJob; outcome: string; ticks: number };

parentPort!.on("message", (job: SimJob) => {
  const r = playRound(job.arena, job.f, job.seed, { seconds: job.seconds });
  parentPort!.postMessage({ job, outcome: r.outcome, ticks: r.ticks } satisfies SimResult);
});
