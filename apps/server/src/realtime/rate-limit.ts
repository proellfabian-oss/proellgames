/** Token-Bucket: kurze Schübe erlaubt, Dauerfeuer nicht. */
export class RateLimiter {
  private buckets = new Map<string, { tokens: number; at: number }>();
  private burst: number;
  private perSecond: number;

  constructor(burst: number, perSecond: number) {
    this.burst = burst;
    this.perSecond = perSecond;
  }

  /** Ist noch Guthaben da? Verbraucht nichts. */
  allows(key: string): boolean {
    return this.level(key) >= 1;
  }

  take(key: string): boolean {
    const tokens = this.level(key);
    if (tokens < 1) return false;
    this.buckets.set(key, { tokens: tokens - 1, at: Date.now() });
    return true;
  }

  /** Volle Eimer vergessen, damit der Speicher nicht wächst. */
  prune(): void {
    for (const key of this.buckets.keys()) if (this.level(key) >= this.burst) this.buckets.delete(key);
  }

  private level(key: string): number {
    const b = this.buckets.get(key);
    return b ? Math.min(this.burst, b.tokens + ((Date.now() - b.at) / 1000) * this.perSecond) : this.burst;
  }
}
