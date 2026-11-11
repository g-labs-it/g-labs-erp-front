import { describe, expect, it } from "vitest";
import { whatsappUrl } from "./phone";

describe("whatsappUrl", () => {
  it("links a stored local number in international form", () => {
    expect(whatsappUrl("0771234567")).toBe("https://wa.me/94771234567");
  });

  it("accepts spaces, dashes and a +94 prefix", () => {
    expect(whatsappUrl("077 123-4567")).toBe("https://wa.me/94771234567");
    expect(whatsappUrl("+94 77 123 4567")).toBe("https://wa.me/94771234567");
  });

  it("gives no link for a missing or malformed number", () => {
    expect(whatsappUrl(null)).toBeNull();
    expect(whatsappUrl("")).toBeNull();
    expect(whatsappUrl("12345")).toBeNull();
  });
});
