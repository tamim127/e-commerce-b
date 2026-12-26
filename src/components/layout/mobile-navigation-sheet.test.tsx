// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MobileNavigationSheet } from "./mobile-navigation-sheet";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const tree = [{ id: "c1", slug: "fashion", name: "ফ্যাশন", parentId: null, children: [] }] as never;

describe("MobileNavigationSheet categories", () => {
  it("renders a plain category array", () => {
    render(<MobileNavigationSheet categories={tree} open onOpenChange={() => {}} />);
    expect(screen.getByRole("link", { name: "ফ্যাশন" })).toHaveAttribute("href", "/category/fashion");
  });

  it("renders categories streamed in as a promise (header passes the tree without awaiting it)", async () => {
    const categories = Promise.resolve(tree);
    await act(async () => {
      render(<MobileNavigationSheet categories={categories} open onOpenChange={() => {}} />);
    });
    expect(await screen.findByRole("link", { name: "ফ্যাশন" })).toHaveAttribute("href", "/category/fashion");
  });
});

describe("MobileNavigationSheet support phone", () => {
  it("shows the phone from getSiteInfo() once its promise resolves", async () => {
    await act(async () => {
      render(<MobileNavigationSheet categories={tree} supportPhone={Promise.resolve("+880 1700-000000")} open onOpenChange={() => {}} />);
    });
    expect(await screen.findByRole("link", { name: /\+880 1700-000000/ })).toHaveAttribute("href", "tel:+8801700000000");
  });

  it("hides the call link when no phone is configured", () => {
    render(<MobileNavigationSheet categories={tree} supportPhone="" open onOpenChange={() => {}} />);
    expect(screen.queryByRole("link", { name: /\d{4}/ })).toBeNull();
  });
});
