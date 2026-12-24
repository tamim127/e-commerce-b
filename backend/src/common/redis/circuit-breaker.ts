/**
 * Minimal circuit breaker for Redis calls (D11 follow-up). While Redis is down every rate-limit check would otherwise wait
 * for a command timeout before falling back to memory. After `failureThreshold` consecutive failures the circuit OPENS:
 * `allow()` returns false (callers use the in-memory fallback immediately, no waiting). After `cooldownMs` ONE probe request
 * is allowed (half-open); its success closes the circuit, its failure keeps it open for another cooldown.
 */
export class CircuitBreaker {
  private consecutiveFailures = 0;
  private openUntil = 0;

  constructor(
    private readonly failureThreshold: number,
    private readonly cooldownMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  get state(): "closed" | "open" {
    return this.consecutiveFailures >= this.failureThreshold ? "open" : "closed";
  }

  /** True when the protected call may be attempted. */
  allow(): boolean {
    if (this.consecutiveFailures < this.failureThreshold) return true;
    const t = this.now();
    if (t < this.openUntil) return false;
    // Half-open: let exactly one probe through per cooldown period.
    this.openUntil = t + this.cooldownMs;
    return true;
  }

  success(): void {
    this.consecutiveFailures = 0;
    this.openUntil = 0;
  }

  /** Returns true when this failure opened (or re-opened) the circuit. */
  failure(): boolean {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.openUntil = this.now() + this.cooldownMs;
      return true;
    }
    return false;
  }
}
