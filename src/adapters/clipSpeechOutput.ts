/**
 * @name clipSpeechOutput.ts
 * @functionality Fetches the clip manifest and plays a turn's pre-made clips in order; any missing file means "not played", so the next voice speaks.
 * @layer adapters
 * @see docs/clips.md, docs/decisions.md D48
 */
import type { ClipPlayer, FetchFn } from './cloudSpeechOutput';

const CLIP_ROOT = '/clips/';
const MANIFEST_URL = `${CLIP_ROOT}manifest.json`;

export class ClipSpeechOutput {
  constructor(
    private readonly player: ClipPlayer,
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {}

  /** The raw manifest, or null when there is none; the caller validates it. */
  async loadManifest(): Promise<unknown> {
    try {
      const response = await this.fetchFn(MANIFEST_URL);
      return response.ok ? ((await response.json()) as unknown) : null;
    } catch {
      return null;
    }
  }

  /**
   * Fetches every file first and plays only if all arrived, so a turn is never half clip, half
   * device voice. Returns false when nothing was played.
   */
  async playAll(files: readonly string[], isCurrent: () => boolean): Promise<boolean> {
    const blobs = await Promise.all(files.map((file) => this.fetchClip(file)));
    if (blobs.length === 0 || blobs.some((b) => b === null)) return false;
    for (const blob of blobs) {
      if (!isCurrent()) return true;
      if (blob !== null) await this.player.play(blob);
    }
    return true;
  }

  cancel(): void {
    this.player.stop();
  }

  private async fetchClip(file: string): Promise<Blob | null> {
    try {
      const response = await this.fetchFn(`${CLIP_ROOT}${file}`);
      return response.ok ? await response.blob() : null;
    } catch {
      return null;
    }
  }
}
