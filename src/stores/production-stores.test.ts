// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Production-mode store behaviour against a mocked API (same-origin `/api/v1/...` in the browser).
 * Modules are re-imported per test so NEXT_PUBLIC_APP_MODE=production is read at import time.
 */

type Handler = (url: string, init: RequestInit) => { status: number; body?: unknown };

function mockApi(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { status, body } = handler(String(input), init);
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const product = { id: "p1", slug: "panjabi", name: "পাঞ্জাবি", price: 1000, stock: 5 };
const cartWith = (quantity: number) => ({ lines: quantity ? [{ id: "l1", product, quantity, unitPrice: 1000, lineTotal: 1000 * quantity, available: true }] : [], subtotal: 1000 * quantity, discount: 0, itemCount: quantity });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("auth store (production)", () => {
  it("adopts the server session, keeps nothing in localStorage, and expires on 401", async () => {
    localStorage.setItem("kroybela-auth", JSON.stringify({ state: { user: { email: "old@example.test" } } }));
    const me = { id: "u1", fullName: "Test User", email: "test@example.test", phone: "01700000000", emailVerified: true, roles: ["customer"], permissions: [] };
    mockApi((url) => {
      if (url.endsWith("/auth/me")) return { status: 200, body: me };
      if (url.endsWith("/me/addresses")) return { status: 200, body: [{ id: "a1", label: "বাসা", fullName: "T", phone: "01700000000", division: "ঢাকা", district: "ঢাকা", upazila: "ধানমন্ডি", addressLine: "রোড ১, বাড়ি ২", isDefault: true }] };
      if (url.includes("/cart")) return { status: 200, body: cartWith(0) };
      if (url.endsWith("/me/wishlist")) return { status: 200, body: [] };
      if (url.endsWith("/me/orders?page=1&pageSize=50")) return { status: 401, body: { code: "UNAUTHENTICATED", message: "লগইন করুন" } };
      return { status: 404, body: { code: "NOT_FOUND", message: "নেই" } };
    });
    const { useAuthStore } = await import("./auth-store");
    expect(localStorage.getItem("kroybela-auth")).toBeNull();
    await useAuthStore.getState().refresh();
    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", user: { id: "u1", email: "test@example.test" } });
    expect(useAuthStore.getState().user!.addresses).toHaveLength(1);
    expect(localStorage.getItem("kroybela-auth")).toBeNull();

    const { ordersApi } = await import("@/lib/api/storefront");
    await expect(ordersApi.list()).rejects.toMatchObject({ status: 401 });
    expect(useAuthStore.getState()).toMatchObject({ status: "guest", user: null, sessionExpired: true });
  });

  it("is a guest when /auth/me answers 401", async () => {
    mockApi((url) => (url.endsWith("/auth/me") ? { status: 401, body: { code: "UNAUTHENTICATED", message: "x" } } : { status: 200, body: cartWith(0) }));
    const { useAuthStore } = await import("./auth-store");
    await useAuthStore.getState().refresh();
    expect(useAuthStore.getState()).toMatchObject({ status: "guest", user: null, sessionExpired: false });
  });
});

describe("cart store (production)", () => {
  it("adopts the server cart and sends mutations to the API in order", async () => {
    let quantity = 0;
    const fetchMock = mockApi((url, init) => {
      const method = init.method ?? "GET";
      if (url.endsWith("/cart/items") && method === "POST") quantity += JSON.parse(String(init.body)).quantity;
      if (url.endsWith("/cart/items/l1") && method === "PATCH") quantity = JSON.parse(String(init.body)).quantity;
      if (url.endsWith("/cart/items/l1") && method === "DELETE") quantity = 0;
      if (url.includes("/cart")) return { status: 200, body: cartWith(quantity) };
      return { status: 401, body: { code: "UNAUTHENTICATED", message: "x" } };
    });
    const { useCartStore } = await import("./cart-store");
    await useCartStore.getState().refreshFromServer();
    useCartStore.getState().addItem("p1", null, 2);
    expect(useCartStore.getState().items[0].quantity).toBe(2); // optimistic
    await vi.waitFor(() => expect(useCartStore.getState().server?.lines[0]?.quantity).toBe(2));
    useCartStore.getState().setQuantity("p1::base", 3);
    await vi.waitFor(() => expect(useCartStore.getState().server?.subtotal).toBe(3000));
    useCartStore.getState().removeItem("p1::base");
    await vi.waitFor(() => expect(useCartStore.getState().server?.lines).toHaveLength(0));
    const methods = fetchMock.mock.calls.map(([url, init]) => `${(init as RequestInit)?.method ?? "GET"} ${String(url).replace("/api/v1", "")}`);
    expect(methods).toEqual(expect.arrayContaining(["POST /cart/items", "PATCH /cart/items/l1", "DELETE /cart/items/l1"]));
    expect(JSON.parse(localStorage.getItem("kroybela-cart")!).state).not.toHaveProperty("server");
  });

  it("pushes locally cached lines into an empty server cart once", async () => {
    localStorage.setItem("kroybela-cart", JSON.stringify({ state: { items: [{ lineId: "p1::base", productId: "p1", variantId: null, quantity: 2 }], couponCode: null }, version: 1 }));
    let quantity = 0;
    mockApi((url, init) => {
      if (url.endsWith("/cart/items") && init.method === "POST") quantity += JSON.parse(String(init.body)).quantity;
      if (url.includes("/cart")) return { status: 200, body: cartWith(quantity) };
      return { status: 401, body: { code: "UNAUTHENTICATED", message: "x" } };
    });
    const { useCartStore } = await import("./cart-store");
    await useCartStore.getState().refreshFromServer();
    await flush();
    expect(useCartStore.getState().server?.lines[0]?.quantity).toBe(2);
  });

  describe("FS-008 start-up sync race", () => {
    const seed = (quantity: number) =>
      localStorage.setItem("kroybela-cart", JSON.stringify({ state: { items: [{ lineId: "p1::base", productId: "p1", variantId: null, quantity }], couponCode: null }, version: 1 }));
    function serverCart(initial = 0) {
      const state = { quantity: initial, posts: 0, patches: 0 };
      const fetchMock = mockApi((url, init) => {
        const method = init.method ?? "GET";
        if (url.endsWith("/cart/items") && method === "POST") {
          state.posts += 1;
          state.quantity += JSON.parse(String(init.body)).quantity;
        }
        if (url.endsWith("/cart/items/l1") && method === "PATCH") {
          state.patches += 1;
          state.quantity = JSON.parse(String(init.body)).quantity;
        }
        if (url.includes("/cart")) return { status: 200, body: cartWith(state.quantity) };
        return { status: 401, body: { code: "UNAUTHENTICATED", message: "x" } };
      });
      // Slow network: every response arrives 10 ms later, so the start-up sync is still in flight when the others fire.
      const respond = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (input, init) => {
        const res = await respond(input, init);
        await new Promise((resolve) => setTimeout(resolve, 10));
        return res;
      });
      return { state, fetchMock };
    }

    it("concurrent start-up syncs push a cached line once (no 1 -> 3)", async () => {
      seed(1);
      const { state } = serverCart(0);
      const { useCartStore } = await import("./cart-store");
      // hydration start + session event + visibilitychange, all at once
      await Promise.all([useCartStore.getState().refreshFromServer(), useCartStore.getState().refreshFromServer(), useCartStore.getState().refreshFromServer()]);
      await flush();
      expect(state.posts).toBe(1);
      expect(state.quantity).toBe(1);
      expect(useCartStore.getState().items).toEqual([expect.objectContaining({ lineId: "p1::base", quantity: 1 })]);
    });

    it("an add committed before the navigation is not added again", async () => {
      seed(1);
      const { state } = serverCart(1); // the aborted POST reached the API
      const { useCartStore } = await import("./cart-store");
      await Promise.all([useCartStore.getState().refreshFromServer(), useCartStore.getState().refreshFromServer()]);
      expect(state.posts).toBe(0);
      expect(useCartStore.getState().server?.lines[0]?.quantity).toBe(1);
    });

    it("pushes with set-quantity semantics when the server already held the line", async () => {
      seed(1);
      const { state, fetchMock } = serverCart(0);
      // the GET sees an empty cart, but the lost add commits just before the push
      fetchMock.mockImplementationOnce(async () => {
        const res = new Response(JSON.stringify(cartWith(0)), { status: 200 });
        state.quantity = 1;
        return res;
      });
      const { useCartStore } = await import("./cart-store");
      await useCartStore.getState().refreshFromServer();
      await flush();
      expect(state.patches).toBe(1);
      expect(state.quantity).toBe(1);
    });

    for (const committed of [false, true]) {
      it(`an add aborted by a page change survives (request ${committed ? "committed" : "never reached the API"})`, async () => {
        // Page 1: the add is cut off by the navigation.
        const server = { quantity: 0, posts: 0 };
        const abort = () => Object.assign(new Error("aborted"), { name: "AbortError" });
        vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
          const url = String(input);
          if (url.endsWith("/cart/items") && init.method === "POST") {
            if (committed) server.quantity += 1;
            throw abort();
          }
          return new Response(JSON.stringify(url.includes("/cart") ? cartWith(server.quantity) : {}), { status: url.includes("/cart") ? 200 : 401 });
        }));
        const page1 = await import("./cart-store");
        await page1.useCartStore.getState().refreshFromServer();
        page1.useCartStore.getState().addItem("p1", null, 1);
        await flush();
        await flush();
        expect(JSON.parse(localStorage.getItem("kroybela-cart")!).state.pendingAdds).toHaveProperty("p1::base");

        // Page 2 (/cart): fresh modules, same saved browser cart, the API works again.
        vi.resetModules();
        const { state } = serverCart(server.quantity);
        const { useCartStore } = await import("./cart-store");
        await Promise.all([useCartStore.getState().refreshFromServer(), useCartStore.getState().refreshFromServer()]);
        await flush();
        expect(state.posts).toBe(committed ? 0 : 1);
        expect(state.quantity).toBe(1);
        expect(useCartStore.getState().server?.lines[0]?.quantity).toBe(1);
        expect(useCartStore.getState().pendingAdds).toEqual({});
      });
    }

    it("an add and the syncs around it reach the API in order", async () => {
      const { state } = serverCart(0);
      const { useCartStore } = await import("./cart-store");
      const first = useCartStore.getState().refreshFromServer();
      useCartStore.getState().addItem("p1", null, 1);
      const second = useCartStore.getState().refreshFromServer();
      await Promise.all([first, second]);
      await flush();
      expect(state.posts).toBe(1);
      expect(state.quantity).toBe(1);
      expect(useCartStore.getState().server?.lines[0]?.quantity).toBe(1);
    });
  });

  it("surfaces coupon errors from the API", async () => {
    mockApi((url) => {
      if (url.endsWith("/cart/coupon")) return { status: 422, body: { code: "COUPON_INVALID", message: "কুপনটি সঠিক নয়" } };
      if (url.includes("/cart")) return { status: 200, body: cartWith(1) };
      return { status: 401, body: { code: "UNAUTHENTICATED", message: "x" } };
    });
    const { useCartStore } = await import("./cart-store");
    await expect(useCartStore.getState().applyCoupon("bad")).rejects.toMatchObject({ code: "COUPON_INVALID" });
  });
});

describe("wishlist store (production)", () => {
  it("FS-004: a removal made before the session is known is applied after sign-in", async () => {
    localStorage.setItem("kroybela-wishlist", JSON.stringify({ state: { productIds: ["p1", "p2"] }, version: 1 }));
    let remote = ["p1", "p2"];
    const fetchMock = mockApi((url, init) => {
      const method = init.method ?? "GET";
      if (url.endsWith("/me/wishlist/p1") && method === "DELETE") remote = remote.filter((id) => id !== "p1");
      if (url.endsWith("/me/wishlist") && method === "GET") return { status: 200, body: remote.map((productId) => ({ productId })) };
      return { status: 204 };
    });
    const { useWishlistStore } = await import("./wishlist-store");
    const events = await import("./session-events");
    await vi.waitFor(() => expect(useWishlistStore.getState().productIds).toEqual(["p1", "p2"]));
    useWishlistStore.getState().remove("p1"); // /auth/me has not answered yet
    await flush();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/v1/me/wishlist/p1", expect.anything());
    events.emitSessionEvent("signed-in");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/v1/me/wishlist/p1", expect.objectContaining({ method: "DELETE" })));
    await vi.waitFor(() => expect(useWishlistStore.getState().productIds).toEqual(["p2"]));
  });

  it("stays local for guests and writes through when signed in", async () => {
    const fetchMock = mockApi(() => ({ status: 204 }));
    const { useWishlistStore } = await import("./wishlist-store");
    const events = await import("./session-events");
    useWishlistStore.getState().toggle("p1");
    await flush();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("/me/wishlist"), expect.anything());
    // signing in merges the local list into the account
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = String(input);
      if (url.endsWith("/me/wishlist") && (init.method ?? "GET") === "GET") return new Response(JSON.stringify([{ productId: "p1" }, { productId: "p9" }]), { status: 200 });
      return new Response(null, { status: 204 });
    });
    events.emitSessionEvent("signed-in");
    await vi.waitFor(() => expect(useWishlistStore.getState().productIds).toEqual(["p1", "p9"]));
    useWishlistStore.getState().remove("p9");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/v1/me/wishlist/p9", expect.objectContaining({ method: "DELETE" })));
    events.emitSessionEvent("signed-out");
    expect(useWishlistStore.getState().productIds).toEqual([]);
  });
});
