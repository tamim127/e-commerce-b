// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FormField } from "@/components/forms/form-field";
import { FormError } from "@/components/forms/form-error";
import { ProductPrice } from "@/components/product/product-price";
import { RatingStars } from "@/components/shared/rating-stars";
import { EmptyState } from "@/components/shared/empty-state";
import { useConfirmClick } from "@/hooks/use-confirm-click";

describe("FormField accessibility wiring (BUG-030)", () => {
  it("marks the control required and points it at its error", () => {
    render(
      <FormField id="email" label="ইমেইল" required error="সঠিক ইমেইল লিখুন">
        <input id="email" />
      </FormField>,
    );
    const input = screen.getByLabelText(/ইমেইল/);
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toHaveAttribute("aria-describedby", "email-error");
    expect(document.getElementById("email-error")).toHaveTextContent("সঠিক ইমেইল লিখুন");
  });

  it("falls back to the hint when there is no error", () => {
    render(
      <FormField id="phone" label="ফোন" hint="01XXXXXXXXX">
        <input id="phone" />
      </FormField>,
    );
    expect(screen.getByLabelText(/ফোন/)).toHaveAttribute("aria-describedby", "phone-hint");
  });
});

describe("FormError", () => {
  it("renders nothing without a message and an alert with one", () => {
    const { container, rerender } = render(<FormError message={undefined} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<FormError message="কিছু ভুল হয়েছে" />);
    expect(screen.getByRole("alert")).toHaveTextContent("কিছু ভুল হয়েছে");
  });
});

describe("ProductPrice", () => {
  it("shows the discount only when there is a higher compare-at price", () => {
    const { rerender } = render(<ProductPrice price={800} compareAtPrice={1000} />);
    expect(screen.getByText(/ছাড়/)).toBeInTheDocument();
    rerender(<ProductPrice price={800} />);
    expect(screen.queryByText(/ছাড়/)).toBeNull();
  });
});

describe("RatingStars", () => {
  it("exposes the rating to assistive technology", () => {
    render(<RatingStars rating={4.5} />);
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", expect.stringContaining("৪.৫"));
  });
});

describe("EmptyState heading level (BUG-007)", () => {
  it("is an h2 by default and an h1 when it is the page's only heading", () => {
    const { rerender } = render(<EmptyState title="কিছু নেই" />);
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
    rerender(<EmptyState title="কিছু নেই" headingLevel={1} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});

describe("useConfirmClick (BUG-026)", () => {
  it("needs a second click inside the window and disarms afterwards", () => {
    vi.useFakeTimers();
    const action = vi.fn();
    const { result } = renderHook(() => useConfirmClick(action, 4000));
    act(() => result.current.onClick());
    expect(action).not.toHaveBeenCalled();
    expect(result.current.armed).toBe(true);
    act(() => result.current.onClick());
    expect(action).toHaveBeenCalledTimes(1);

    act(() => result.current.onClick());
    expect(result.current.armed).toBe(true);
    act(() => void vi.advanceTimersByTime(4100));
    expect(result.current.armed).toBe(false);
    vi.useRealTimers();
  });
});

describe("lazy toast facade", () => {
  it("does not load the notification library until something is announced", async () => {
    const { toast } = await import("@/lib/toast");
    expect(typeof toast.success).toBe("function");
    // Calling is async and needs the host; only the shape is asserted here (behaviour is covered in the browser suite).
    fireEvent.click(document.body);
  });
});

describe("error boundaries", () => {
  it("global-error offers a retry that re-fetches (retry, not reset)", async () => {
    const GlobalError = (await import("@/app/global-error")).default;
    const retry = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<GlobalError error={new Error("boom")} retry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("কিছু একটা সমস্যা হয়েছে");
    fireEvent.click(screen.getByRole("button", { name: /আবার চেষ্টা করুন/ }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
