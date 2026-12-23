import { API_ORIGIN, BASE_URL, IS_BACKEND_MODE, MODE, REUSE, clearRunId } from "./env";
import { newState, startBackend, startWeb, stopRecorded, waitForUrl } from "./servers";

/**
 * Either reuses servers given by E2E_BASE_URL / E2E_API_URL, or starts our own (API 4109 + kb_a09, Next 3209).
 * Returns the teardown, which stops only the processes recorded by this setup.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  if (REUSE) {
    await waitForUrl(`${BASE_URL}/`, 60_000);
    if (IS_BACKEND_MODE) await waitForUrl(`${API_ORIGIN}/api/v1/content/site`, 60_000).catch(() => waitForUrl(`${API_ORIGIN}/health`, 30_000));
    console.log(`[e2e] reusing ${BASE_URL} (api ${API_ORIGIN}, mode ${MODE})`);
    return async () => clearRunId();
  }
  const state = newState();
  try {
    if (IS_BACKEND_MODE) await startBackend(state);
    await startWeb(state, MODE);
  } catch (error) {
    stopRecorded();
    throw error;
  }
  console.log(`[e2e] started ${MODE} stack: web ${BASE_URL}, api ${API_ORIGIN}`);
  return async () => {
    stopRecorded();
    clearRunId();
  };
}
