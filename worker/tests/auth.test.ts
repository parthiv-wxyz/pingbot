import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/auth";
describe("password helpers", () => {
  it("hashes and verifies passwords", async () => {
    const hash = await hashPassword("StrongPassword1");
    expect(hash).not.toContain("StrongPassword1");
    expect(await verifyPassword("StrongPassword1", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});
