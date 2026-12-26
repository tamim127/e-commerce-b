import { sandboxPageCsp } from "./payments.controller";

describe("sandboxPageCsp (FS-005)", () => {
  it("omits upgrade-insecure-requests over plain http (WebKit would upgrade the form POST to https)", () => {
    expect(sandboxPageCsp(false)).not.toContain("upgrade-insecure-requests");
  });

  it("keeps upgrade-insecure-requests over https", () => {
    expect(sandboxPageCsp(true)).toContain("upgrade-insecure-requests");
  });

  it.each([false, true])("stays strict (secure=%s): no scripts, inline style only, posts to self, no framing", (secure) => {
    const d = sandboxPageCsp(secure).split("; ");
    expect(d).toEqual(
      expect.arrayContaining([
        "default-src 'none'",
        "style-src 'unsafe-inline'",
        "form-action 'self'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
      ]),
    );
    expect(sandboxPageCsp(secure)).not.toMatch(/script-src|unsafe-eval|\*/);
  });
});
