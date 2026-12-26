import { isSafeStoredName, mimeForStoredName, sniffImage } from "./image-sniff";

describe("image sniffing", () => {
  it("detects jpeg, png and webp by magic bytes", () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))?.mime).toBe("image/jpeg");
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.ext).toBe("png");
    expect(sniffImage(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]))?.ext).toBe("webp");
  });

  it("rejects everything else", () => {
    expect(sniffImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffImage(Buffer.from("GIF89a"))).toBeNull();
    expect(sniffImage(Buffer.from("%PDF-1.7"))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
  });

  it("only accepts generated stored names", () => {
    expect(isSafeStoredName("0123456789abcdef0123456789abcdef.png")).toBe(true);
    expect(isSafeStoredName("../etc/passwd")).toBe(false);
    expect(isSafeStoredName("0123456789abcdef0123456789abcdef.svg")).toBe(false);
    expect(isSafeStoredName("..%2F0123456789abcdef0123456789abcdef.png")).toBe(false);
    expect(mimeForStoredName("0123456789abcdef0123456789abcdef.jpg")).toBe("image/jpeg");
    expect(mimeForStoredName("x.jpg")).toBeNull();
  });
});
