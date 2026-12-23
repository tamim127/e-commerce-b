import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Component tests render into jsdom; plain logic tests ignore this.
afterEach(() => {
  if (typeof document !== "undefined") cleanup();
});
