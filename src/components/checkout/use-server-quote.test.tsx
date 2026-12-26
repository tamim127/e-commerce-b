// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Production mode: the quote hook is inert in demo mode.
vi.mock("@/config/app-mode", () => ({ APP_MODE: "production", IS_DEMO: false, resolveAppMode: () => "production" }));
const quote = vi.fn();
vi.mock("@/lib/api/storefront", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/storefront")>()),
  checkoutApi: { quote: (...args: unknown[]) => quote(...args) },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/checkout" }));

const { useServerQuote } = await import("./checkout-view");

const address = { division: "dhaka", district: "dhaka", upazila: "dhanmondi", deliveryMethod: "standard" };

function useQuote(couponCode: string | null, enabled: boolean) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- only the watched address fields matter here
  const form = useForm<any>({ defaultValues: address });
  return useServerQuote(form.control, couponCode, enabled);
}

describe("useServerQuote", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    quote.mockReset();
    quote.mockResolvedValue({ subtotal: 1540, discount: 0, shipping: 0, tax: 0, total: 1540, issues: [] });
  });
  afterEach(() => vi.useRealTimers());

  it("quotes the address once it is complete", async () => {
    renderHook(() => useQuote("BAJAR10", true));
    await act(async () => vi.advanceTimersByTimeAsync(400));
    expect(quote).toHaveBeenCalledTimes(1);
  });

  it("sends no quote after the order was placed, even though clearing the cart changes the coupon", async () => {
    const { rerender } = renderHook(({ coupon, enabled }) => useQuote(coupon, enabled), { initialProps: { coupon: "BAJAR10" as string | null, enabled: true } });
    await act(async () => vi.advanceTimersByTimeAsync(400));
    expect(quote).toHaveBeenCalledTimes(1);
    // Order placed: the checkout disables the quote and empties the cart (coupon -> null) in the same update.
    rerender({ coupon: null, enabled: false });
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(quote).toHaveBeenCalledTimes(1);
  });

  it("drops a quote still waiting for its debounce when the order submission starts", async () => {
    const { rerender } = renderHook(({ enabled }) => useQuote("BAJAR10", enabled), { initialProps: { enabled: true } });
    await act(async () => vi.advanceTimersByTimeAsync(200)); // debounce (350 ms) not over yet
    rerender({ enabled: false }); // place-order clicked: submitting
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(quote).not.toHaveBeenCalled();
    rerender({ enabled: true }); // the order failed: quoting resumes
    await act(async () => vi.advanceTimersByTimeAsync(400));
    expect(quote).toHaveBeenCalledTimes(1);
  });
});
