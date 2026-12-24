// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mapFeatureSettings } from "@/lib/api/features-a12";
import { resetFeatureSettingsForTests } from "./use-feature-settings";
import { FreeDeliveryProgress } from "./free-delivery-progress";
import { FloatingChat } from "./floating-chat";
import { FestivalDecor } from "./festival-decor";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: () => {} }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  pathname = "/";
  document.documentElement.removeAttribute("data-festival");
});

describe("FreeDeliveryProgress", () => {
  it("shows the remaining amount with a progressbar below the threshold", () => {
    resetFeatureSettingsForTests(mapFeatureSettings({ freeDeliveryThreshold: 1500 }));
    render(<FreeDeliveryProgress subtotal={500} />);
    expect(screen.getByTestId("free-delivery-progress")).toHaveAttribute("data-state", "progress");
    expect(screen.getByRole("progressbar", { name: "ফ্রি ডেলিভারির অগ্রগতি" })).toHaveAttribute("aria-valuenow", "33");
    expect(screen.getByText("ফ্রি ডেলিভারি", { selector: "strong" })).toBeInTheDocument();
  });

  it("shows the unlocked state at the threshold", () => {
    resetFeatureSettingsForTests(mapFeatureSettings({ freeDeliveryThreshold: 1500 }));
    render(<FreeDeliveryProgress subtotal={1600} />);
    expect(screen.getByTestId("free-delivery-progress")).toHaveAttribute("data-state", "unlocked");
  });

  it("renders nothing when the owner switched free delivery off", () => {
    resetFeatureSettingsForTests(mapFeatureSettings({ freeDeliveryThreshold: null }));
    const { container } = render(<FreeDeliveryProgress subtotal={500} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("FloatingChat", () => {
  it("renders nothing without any configured channel", () => {
    resetFeatureSettingsForTests(mapFeatureSettings({ chat: { messengerUrl: null, whatsappNumber: null, phone: null } }));
    const { container } = render(<FloatingChat />);
    expect(container).toBeEmptyDOMElement();
  });

  it("opens a menu with the configured channels and closes with Escape", () => {
    resetFeatureSettingsForTests(mapFeatureSettings({ chat: { messengerUrl: "https://m.me/kroybela", whatsappNumber: "8801700000000", phone: null } }));
    render(<FloatingChat />);
    const toggle = screen.getByTestId("floating-chat-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: /মেসেঞ্জারে চ্যাট/ })).toHaveAttribute("href", "https://m.me/kroybela");
    expect(screen.getByRole("link", { name: /হোয়াটসঅ্যাপে চ্যাট/ })).toHaveAttribute("target", "_blank");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("is hidden on checkout", () => {
    pathname = "/checkout";
    resetFeatureSettingsForTests(mapFeatureSettings({ chat: { messengerUrl: null, whatsappNumber: null, phone: "+8801700000000" } }));
    const { container } = render(<FloatingChat />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("FestivalDecor", () => {
  it("renders nothing and no attribute for the none theme", () => {
    const { queryByTestId } = render(<FestivalDecor theme="none" />);
    expect(queryByTestId("festival-decor")).toBeNull();
    expect(document.documentElement.hasAttribute("data-festival")).toBe(false);
  });

  it("sets the colour attribute and the bunting for a festival", () => {
    render(<FestivalDecor theme="winter" />);
    expect(screen.getByTestId("festival-decor")).toHaveAttribute("data-festival", "winter");
    expect(document.documentElement).toHaveAttribute("data-festival", "winter");
  });
});
