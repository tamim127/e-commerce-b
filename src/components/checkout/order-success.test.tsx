// @vitest-environment jsdom
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/types";

const svc = vi.hoisted(() => ({
  loadPlacedOrder: vi.fn(),
  loadPaymentStatus: vi.fn(),
  readOrderToken: vi.fn(),
  startPayment: vi.fn(),
}));
vi.mock("@/config/app-mode", () => ({ IS_DEMO: false }));
vi.mock("@/services/checkout.service", () => svc);
vi.mock("@/hooks/use-auth-ready", () => ({ useAuthReady: () => true }));
vi.mock("@/hooks/use-hydrated", () => ({ useIsHydrated: () => true }));
vi.mock("@/stores/auth-store", () => ({ useAuthStore: (sel: (s: { status: string }) => unknown) => sel({ status: "guest" }) }));
vi.mock("@/stores/orders-store", () => ({ useOrdersStore: (sel: (s: { orders: Order[] }) => unknown) => sel({ orders: [] }) }));

const { OrderSuccess } = await import("./order-success");

const order = {
  orderNumber: "KB-261223-CZQ2SS",
  status: "pending",
  paymentMethod: "sslcommerz",
  paymentMethodLabel: "অনলাইন পেমেন্ট",
  paymentStatus: "failed",
  total: 1250,
  items: [{ quantity: 2 }],
  shippingAddress: { upazila: "ধানমন্ডি", district: "ঢাকা" },
} as unknown as Order;

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
});

describe("OrderSuccess (production)", () => {
  it("failed payment: heading says payment not completed and offers retry", async () => {
    svc.readOrderToken.mockReturnValue("guest-token");
    svc.loadPlacedOrder.mockResolvedValue(order);
    svc.loadPaymentStatus.mockResolvedValue("failed");
    svc.startPayment.mockResolvedValue(null);
    render(<OrderSuccess orderNumber="KB-261223-CZQ2SS" />);
    expect(await screen.findByRole("heading", { level: 1, name: "পেমেন্ট সম্পন্ন হয়নি" })).toBeInTheDocument();
    expect(screen.queryByText("আপনার অর্ডার গ্রহণ করা হয়েছে")).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "আবার পেমেন্ট করুন" });
    const reload = vi.fn();
    Object.defineProperty(window, "location", { value: { ...window.location, reload, assign: vi.fn() }, configurable: true });
    fireEvent.click(retry);
    await waitFor(() => expect(svc.startPayment).toHaveBeenCalledWith("KB-261223-CZQ2SS", "guest-token"));
  });
  it("paid: success heading, no retry", async () => {
    svc.readOrderToken.mockReturnValue("guest-token");
    svc.loadPlacedOrder.mockResolvedValue({ ...order, status: "confirmed", paymentStatus: "paid" });
    svc.loadPaymentStatus.mockResolvedValue("paid");
    render(<OrderSuccess orderNumber="KB-261223-CZQ2SS" />);
    expect(await screen.findByRole("heading", { level: 1, name: "পেমেন্ট সম্পন্ন, অর্ডার নিশ্চিত হয়েছে" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "আবার পেমেন্ট করুন" })).not.toBeInTheDocument();
  });
  it("guest without the order token on this origin: tracking hint instead of 'not found'", async () => {
    svc.readOrderToken.mockReturnValue(undefined);
    svc.loadPlacedOrder.mockResolvedValue(null);
    render(<OrderSuccess orderNumber="KB-261223-CZQ2SS" />);
    expect(await screen.findByRole("heading", { level: 1, name: "এই ডিভাইসে অর্ডারের বিবরণ দেখানো যাচ্ছে না" })).toBeInTheDocument();
    expect(screen.queryByText("অর্ডারটি পাওয়া যায়নি")).not.toBeInTheDocument();
    expect(screen.getByText("অর্ডার ট্র্যাক করুন").closest("a")).toHaveAttribute("href", "/track-order?order=KB-261223-CZQ2SS");
  });
});
