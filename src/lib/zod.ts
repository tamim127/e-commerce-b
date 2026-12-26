import { z } from "zod";

// Zod's JIT compiles validators with `new Function`, which the production Content-Security-Policy
// (no 'unsafe-eval') correctly blocks. Run in interpreted mode instead of loosening the CSP.
z.config({ jitless: true });

export { z };
