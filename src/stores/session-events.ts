/**
 * Tiny session event bus so the cart and wishlist stores can react to sign-in/sign-out without importing
 * the auth store (which would create an import cycle). Browser-only in practice; harmless on the server.
 */
export type SessionEvent = "signed-in" | "signed-out" | "expired";

type Listener = (event: SessionEvent) => void;
const listeners = new Set<Listener>();
let signedIn = false;
let resolved = false;

export function emitSessionEvent(event: SessionEvent): void {
  signedIn = event === "signed-in";
  resolved = true;
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch (error) {
      console.error("[session] listener failed:", error);
    }
  });
}

export function onSessionEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * Called by the auth store when `GET /auth/me` answered without a session change event (guest stays guest, or the
 * check failed). After this (or any session event) the signed-in state is known.
 */
export function markSessionResolved(): void {
  resolved = true;
}

/** False until the first session check finished: changes made before that must wait for the outcome. */
export function isSessionResolved(): boolean {
  return resolved;
}

/** True while a server session is known to be active (production). */
export function isSignedIn(): boolean {
  return signedIn;
}
