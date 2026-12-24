// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/types/api";

// A plain function (not vi.fn) so a rejected promise is only handled by the component, not tracked by the mock.
const calls: unknown[][] = [];
let impl: (...args: unknown[]) => Promise<unknown> = () => Promise.resolve(undefined);
vi.mock("@/lib/api/features-a08", () => ({
  orderActionsApi: {
    cancel: (...args: unknown[]) => {
      calls.push(args);
      return impl(...args);
    },
  },
}));
vi.mock("@/hooks/use-orders", () => ({ invalidateOrders: () => undefined }));
vi.mock("@/lib/toast", () => ({ toast: Object.assign(() => undefined, { error: () => undefined }) }));

const { CancelOrderDialog } = await import("./cancel-order-dialog");

const order = { orderNumber: "KB-1", status: "CANCELLED", canCancel: false } as never;

const openDialog = () => fireEvent.click(screen.getByRole("button", { name: "অর্ডার বাতিল করুন" }));

describe("CancelOrderDialog (feature #17)", () => {
  beforeEach(() => {
    calls.length = 0;
    impl = () => Promise.resolve(undefined);
  });

  it("asks for confirmation and sends the optional reason with the guest token", async () => {
    impl = () => Promise.resolve(order);
    const onCancelled = vi.fn();
    render(<CancelOrderDialog orderNumber="KB-1" token="tok-1" onCancelled={onCancelled} />);

    openDialog();
    fireEvent.change(screen.getByLabelText("বাতিলের কারণ (ঐচ্ছিক)"), { target: { value: "ভুল ঠিকানা" } });
    fireEvent.click(screen.getByRole("button", { name: "হ্যাঁ, বাতিল করুন" }));

    await waitFor(() => expect(onCancelled).toHaveBeenCalledWith(order));
    expect(calls).toEqual([["KB-1", "ভুল ঠিকানা", "tok-1"]]);
  });

  it("keeps the order when the shopper answers no", () => {
    render(<CancelOrderDialog orderNumber="KB-1" onCancelled={vi.fn()} />);
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "না, রাখুন" }));
    expect(calls).toHaveLength(0);
  });

  it("shows the server message and does not change the order when cancel fails", async () => {
    impl = () => Promise.reject(new ApiError(409, { code: "INVALID_STATUS_TRANSITION", message: "অর্ডারটি বাতিল করা যাবে না" }));
    const onCancelled = vi.fn();
    render(<CancelOrderDialog orderNumber="KB-1" onCancelled={onCancelled} />);
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "হ্যাঁ, বাতিল করুন" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("অর্ডারটি বাতিল করা যাবে না");
    expect(onCancelled).not.toHaveBeenCalled();
  });
});
