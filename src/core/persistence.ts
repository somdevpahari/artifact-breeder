/**
 * Discovery archive: named mechanisms saved with everything needed to reproduce them.
 *
 * Storage is injected so the archive works with localStorage in a browser, falls back to
 * memory when storage is unavailable (private mode, sandboxed frames) and can be tested
 * without a DOM.
 */
import { type Genome, repairGenome } from './genome';
import type { Evaluation, FitnessWeights } from './fitness';
import type { Validation } from './integrity';
import type { SimConfig } from './physics';
import type { EvoConfig, GenerationStats, Intervention, LineageRecord, Origin } from './evolution';
import { validateCandidate } from './evolution';
import { APP_VERSION } from './exports';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ArchivedArtifact {
  id: string;
  name: string;
  savedAt: string;
  note: string;
  appVersion: string;
  genome: Genome;
  evaluation: Evaluation | null;
  /** Robust-mode validation results at the time of saving (v0.2). */
  validation?: Validation | null;
  sim: SimConfig;
  weights: FitnessWeights;
  evoConfig: EvoConfig;
  /** Redundant with evoConfig.seed, kept at the top level because it is what people look for. */
  seed: number;
  generation: number;
  individualId: string;
  origin: Origin;
  /** First-parent ancestry back to generation 0, oldest first. */
  ancestry: LineageRecord[];
  /** Per-generation statistics of the experiment up to the moment of saving. */
  history: GenerationStats[];
  interventions: Intervention[];
}

export interface ArchiveFile {
  format: 'artifact-breeder.archive';
  formatVersion: 1;
  appVersion: string;
  artifacts: ArchivedArtifact[];
}

export const ARCHIVE_KEY = 'artifact-breeder.archive.v1';

export class MemoryStorage implements StorageLike {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function isArtifact(a: unknown): a is ArchivedArtifact {
  const x = a as ArchivedArtifact;
  return !!x && typeof x.id === 'string' && typeof x.name === 'string' && !!x.genome && !!x.sim && !!x.weights && !!x.evoConfig;
}

export class Archive {
  private items: ArchivedArtifact[] = [];
  private storage: StorageLike;
  /** False when the browser refused storage and the archive only lives in memory. */
  persistent = true;

  constructor(storage: StorageLike | null) {
    this.storage = storage ?? new MemoryStorage();
    if (!storage) this.persistent = false;
    try {
      const text = this.storage.getItem(ARCHIVE_KEY);
      if (text) this.items = this.parse(text);
    } catch {
      this.persistent = false;
      this.storage = new MemoryStorage();
    }
  }

  private parse(text: string): ArchivedArtifact[] {
    const data = JSON.parse(text) as ArchiveFile;
    if (!data || data.format !== 'artifact-breeder.archive' || !Array.isArray(data.artifacts)) {
      throw new Error('Not an Artifact Breeder archive file');
    }
    const items: ArchivedArtifact[] = [];
    for (const a of data.artifacts) {
      if (!isArtifact(a)) continue;
      const genome = repairGenome(a.genome);
      if (validateCandidate(genome).length) continue;
      items.push({ ...a, genome });
    }
    return items;
  }

  private save(): void {
    try {
      this.storage.setItem(ARCHIVE_KEY, this.exportAll());
    } catch {
      this.persistent = false;
    }
  }

  list(): ArchivedArtifact[] {
    return this.items;
  }

  get(id: string): ArchivedArtifact | undefined {
    return this.items.find((a) => a.id === id);
  }

  add(entry: Omit<ArchivedArtifact, 'id' | 'savedAt' | 'appVersion'> & { savedAt?: string }): ArchivedArtifact {
    let n = this.items.length + 1;
    while (this.items.some((a) => a.id === `artifact-${n}`)) n++;
    const artifact: ArchivedArtifact = JSON.parse(
      JSON.stringify({ ...entry, id: `artifact-${n}`, savedAt: entry.savedAt ?? new Date().toISOString(), appVersion: APP_VERSION }),
    );
    this.items.unshift(artifact);
    this.save();
    return artifact;
  }

  rename(id: string, name: string): void {
    const a = this.get(id);
    if (a && name.trim()) {
      a.name = name.trim();
      this.save();
    }
  }

  remove(id: string): void {
    this.items = this.items.filter((a) => a.id !== id);
    this.save();
  }

  exportAll(): string {
    const file: ArchiveFile = { format: 'artifact-breeder.archive', formatVersion: 1, appVersion: APP_VERSION, artifacts: this.items };
    return JSON.stringify(file, null, 2);
  }

  /** Merge artifacts from an archive file. Returns how many were added. */
  importAll(text: string): number {
    let incoming: ArchivedArtifact[];
    try {
      incoming = this.parse(text);
    } catch (e) {
      throw new Error(`Could not read archive: ${(e as Error).message}`);
    }
    let added = 0;
    for (const a of incoming) {
      const duplicate = this.items.some((b) => b.savedAt === a.savedAt && b.name === a.name && JSON.stringify(b.genome) === JSON.stringify(a.genome));
      if (duplicate) continue;
      let n = this.items.length + 1;
      while (this.items.some((b) => b.id === `artifact-${n}`)) n++;
      this.items.push({ ...a, id: `artifact-${n}` });
      added++;
    }
    this.save();
    return added;
  }
}
