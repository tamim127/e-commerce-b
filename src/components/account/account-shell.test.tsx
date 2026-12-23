// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/account/orders", useRouter: () => ({ replace }) }));
vi.mock("@/hooks/use-auth-ready", () => ({ useAuthReady: () => true }));
vi.mock("@/stores/auth-store", () => ({ useAuthStore: (sel: (s: { user: null; signOut: () => void }) => unknown) => sel({ user: null, signOut: vi.fn() }) }));

const { AccountShell } = await import("./account-shell");

describe("AccountShell (guest)", () => {
  it("FS-006: renders exactly one h1 and redirects to /login with next", () => {
    render(
      <AccountShell>
        <h1>child page heading (not rendered for guests)</h1>
      </AccountShell>,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("অ্যাকাউন্টে প্রবেশ করুন");
    expect(replace).toHaveBeenCalledWith("/login?next=%2Faccount%2Forders");
  });
});
