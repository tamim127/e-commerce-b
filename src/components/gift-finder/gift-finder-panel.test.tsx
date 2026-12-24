// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { GiftFinderPanel } from "@/components/gift-finder/gift-finder-panel";
import type { GiftState } from "@/lib/gift-finder";

const base: GiftState = { interest: "any" };

describe("GiftFinderPanel", () => {
  it("asks for the first two answers before showing results", () => {
    render(<GiftFinderPanel state={base} results={null} />);
    expect(screen.getByRole("navigation", { name: "উপহারের প্রশ্নসমূহ" })).toBeTruthy();
    expect(screen.getByText(/প্রথমে “কার জন্য” ও “বাজেট” বেছে নিন/)).toBeTruthy();
  });

  it("marks the chosen answers and links each option to its own URL", () => {
    render(<GiftFinderPanel state={{ who: "parent", budget: "1000-3000", interest: "any" }} results={{ products: [], total: 0 }} />);
    const recipient = screen.getByRole("link", { name: /বাবা-মা/ });
    expect(recipient.getAttribute("aria-current")).toBe("true");
    expect(recipient.getAttribute("href")).toBe("/gift-finder?who=parent&budget=1000-3000");
    const group = screen.getByRole("group", { name: /কী পছন্দ/ });
    expect(within(group).getByRole("link", { name: /যেকোনো কিছু/ }).getAttribute("aria-current")).toBe("true");
  });

  it("shows an honest empty state with a way to widen the search", () => {
    render(<GiftFinderPanel state={{ who: "child", budget: "under-1000", interest: "gifts" }} results={{ products: [], total: 0 }} />);
    expect(screen.getByText("এই বাছাইয়ে পণ্য নেই")).toBeTruthy();
    expect(screen.getByRole("link", { name: "যেকোনো বাজেট" }).getAttribute("href")).toBe("/gift-finder?who=child&interest=gifts");
    expect(screen.getByRole("link", { name: "সব গ্রুপ" }).getAttribute("href")).toBe("/gift-finder?who=child&budget=under-1000");
  });
});
