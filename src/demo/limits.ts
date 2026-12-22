export type LimitReached = "visitor" | "everyone";

/**
 * Caps how many questions reach the model each day, per visitor and overall,
 * so a public page cannot use up the Gemini quota. Counts live in memory and
 * reset at midnight UTC or when the server restarts.
 */
export class DailyLimits {
  private day = "";
  private total = 0;
  private readonly visitors = new Map<string, number>();

  constructor(
    private readonly perVisitor: number,
    private readonly overall: number,
    private readonly now: () => Date = () => new Date()
  ) {}

  remaining(visitor: string): number {
    this.rollOver();
    const own = this.perVisitor - (this.visitors.get(visitor) ?? 0);
    return Math.max(0, Math.min(own, this.overall - this.total));
  }

  /** Uses up one question, or says which limit prevents it. */
  take(visitor: string): LimitReached | null {
    this.rollOver();
    const used = this.visitors.get(visitor) ?? 0;
    if (used >= this.perVisitor) return "visitor";
    if (this.total >= this.overall) return "everyone";
    this.visitors.set(visitor, used + 1);
    this.total++;
    return null;
  }

  private rollOver(): void {
    const today = this.now().toISOString().slice(0, 10);
    if (today === this.day) return;
    this.day = today;
    this.total = 0;
    this.visitors.clear();
  }
}
