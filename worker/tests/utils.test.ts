import { describe, expect, it } from "vitest";
import { allowedUrl, isPrivateHost } from "../src/utils";
describe("URL security", () => {
  it("accepts web URLs only", () => {
    expect(allowedUrl("https://example.com")).toBe(true);
    expect(allowedUrl("ftp://example.com")).toBe(false);
    expect(allowedUrl("https://user:pass@example.com")).toBe(false);
  });
  it("blocks private targets", () => {
    expect(isPrivateHost("localhost")).toBe(true);
    expect(isPrivateHost("127.0.0.1")).toBe(true);
    expect(isPrivateHost("10.0.0.1")).toBe(true);
    expect(isPrivateHost("169.254.169.254")).toBe(true);
    expect(isPrivateHost("::1")).toBe(true);
    expect(isPrivateHost("example.com")).toBe(false);
  });
});
