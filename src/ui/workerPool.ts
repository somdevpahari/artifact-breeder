/**
 * Evaluator pool: runs physics evaluations in Web Workers so the interface stays
 * responsive, and falls back to the main thread when workers are unavailable.
 *
 * The worker script is inlined into the page at build time and started from a blob: URL,
 * so the single-file offline build needs no extra files and works from file://.
 */
import EvalWorker from './evalWorker?worker&inline';
import { evaluateGenome, type Evaluation, type FitnessWeights } from '../core/fitness';
import type { Genome } from '../core/genome';
import type { SimConfig } from '../core/physics';

export interface EvalRequest {
  genome: Genome;
  sim: SimConfig;
  weights: FitnessWeights;
}

export class CancelledError extends Error {
  constructor() {
    super('Evaluation cancelled');
    this.name = 'CancelledError';
  }
}

interface Job {
  id: number;
  request: EvalRequest;
  resolve: (e: Evaluation) => void;
  reject: (e: Error) => void;
}

interface Slot {
  worker: Worker;
  job: Job | null;
}

export class EvaluatorPool {
  /** 'workers' while Web Workers are in use; 'main-thread' after falling back. */
  mode: 'workers' | 'main-thread' = 'workers';
  /** Why the pool fell back to the main thread, if it did. */
  fallbackReason: string | null = null;
  /** Evaluations completed since the pool was created (for diagnostics and tests). */
  completed = 0;
  private slots: Slot[] = [];
  private queue: Job[] = [];
  private nextId = 1;
  private readonly size: number;
  private draining = false;

  constructor(size?: number, forceMainThread = false) {
    const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;
    this.size = Math.max(1, Math.min(4, size ?? cores - 1));
    if (forceMainThread || typeof Worker === 'undefined') {
      this.fallback(forceMainThread ? 'disabled by request' : 'Web Workers are not available in this browser');
      return;
    }
    try {
      for (let i = 0; i < this.size; i++) this.slots.push(this.spawn());
    } catch (e) {
      this.fallback(`could not start a worker (${(e as Error).message})`);
    }
  }

  get workerCount(): number {
    return this.mode === 'workers' ? this.slots.length : 0;
  }

  /** Jobs waiting or running. */
  get pending(): number {
    return this.queue.length + this.slots.filter((s) => s.job).length;
  }

  private spawn(): Slot {
    const slot: Slot = { worker: new EvalWorker(), job: null };
    slot.worker.onmessage = (e: MessageEvent<{ id: number; evaluation?: Evaluation; error?: string }>) => {
      const job = slot.job;
      if (!job || job.id !== e.data.id) return;
      slot.job = null;
      this.completed++;
      if (e.data.evaluation) job.resolve(e.data.evaluation);
      else job.reject(new Error(e.data.error ?? 'Evaluation failed in the worker'));
      this.pump();
    };
    slot.worker.onerror = (e) => {
      // A worker that cannot load or crashes: stop using workers and redo its job here.
      e.preventDefault?.();
      const job = slot.job;
      slot.job = null;
      this.fallback(`worker error (${e.message || 'script could not be loaded'})`);
      if (job) this.queue.unshift(job);
      this.pump();
    };
    return slot;
  }

  private fallback(reason: string): void {
    if (this.mode === 'main-thread') return;
    this.mode = 'main-thread';
    this.fallbackReason = reason;
    for (const s of this.slots) {
      if (s.job) this.queue.unshift(s.job);
      s.job = null;
      try {
        s.worker.terminate();
      } catch {
        /* already gone */
      }
    }
    this.slots = [];
  }

  /** Evaluate one request. Resolves with the same result the main thread would compute. */
  run(request: EvalRequest): Promise<Evaluation> {
    return new Promise<Evaluation>((resolve, reject) => {
      this.queue.push({ id: this.nextId++, request, resolve, reject });
      this.pump();
    });
  }

  private pump(): void {
    if (this.mode === 'workers') {
      for (const slot of this.slots) {
        if (slot.job || this.queue.length === 0) continue;
        const job = this.queue.shift() as Job;
        slot.job = job;
        try {
          slot.worker.postMessage({ id: job.id, ...job.request });
        } catch (e) {
          slot.job = null;
          this.fallback(`could not send work to a worker (${(e as Error).message})`);
          this.queue.unshift(job);
          break;
        }
      }
      if (this.mode === 'workers') return;
    }
    void this.drainOnMainThread();
  }

  /** Main-thread fallback: one evaluation per macrotask, so the page can still paint between them. */
  private async drainOnMainThread(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    while (this.queue.length) {
      await new Promise<void>((r) => setTimeout(r, 0));
      const job = this.queue.shift();
      if (!job) break;
      try {
        const evaluation = evaluateGenome(job.request.genome, job.request.sim, job.request.weights);
        this.completed++;
        job.resolve(evaluation);
      } catch (e) {
        job.reject(e as Error);
      }
    }
    this.draining = false;
  }

  /**
   * Cancel everything queued or running. Queued jobs are dropped; running workers are
   * terminated and replaced, so cancellation takes effect immediately and no stale
   * result can arrive later. Every cancelled job rejects with CancelledError.
   */
  cancel(): void {
    const dropped = this.queue.splice(0);
    let failure: string | null = null;
    this.slots = this.slots.map((slot) => {
      if (!slot.job) return slot;
      dropped.push(slot.job);
      slot.job = null;
      slot.worker.terminate();
      try {
        return this.spawn();
      } catch (e) {
        failure = (e as Error).message;
        return slot;
      }
    });
    if (failure) this.fallback(`could not restart a worker (${failure})`);
    for (const job of dropped) job.reject(new CancelledError());
  }

  dispose(): void {
    this.cancel();
    for (const s of this.slots) s.worker.terminate();
    this.slots = [];
  }
}
