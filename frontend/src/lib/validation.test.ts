import { describe, expect, it } from "vitest";
const valid = (value: string) => {
  try {
    const u = new URL(value);
    return (
      ["http:", "https:"].includes(u.protocol) &&
      !["localhost", "127.0.0.1"].includes(u.hostname)
    );
  } catch {
    return false;
  }
};
describe("frontend URL validation", () => {
  it("accepts https URLs", () =>
    expect(valid("https://example.com/health")).toBe(true));
  it("rejects non-http schemes and localhost", () => {
    expect(valid("ftp://example.com")).toBe(false);
    expect(valid("http://localhost")).toBe(false);
  });
});
