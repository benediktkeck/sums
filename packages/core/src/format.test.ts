import { describe, expect, it } from "vitest";
import { formatDate, formatDaysAhead, formatDelta, formatEur, parseAmount, parseDate } from "./format";

describe("format", () => {
  it("formats euros in de-DE", () => {
    expect(formatEur(1234.5).replace(/ /g, " ")).toBe("1.234,50 €");
    expect(formatEur(-0.001).replace(/ /g, " ")).toBe("0,00 €");
  });
  it("formats deltas with a sign", () => {
    expect(formatDelta(-5).replace(/ /g, " ")).toBe("−5,00 €");
    expect(formatDelta(12).replace(/ /g, " ")).toBe("+12,00 €");
  });
  it("parses German and plain number input", () => {
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("1234,5")).toBe(1234.5);
    expect(parseAmount("55 €")).toBe(55);
    expect(parseAmount("12.5")).toBe(12.5);
    expect(parseAmount("1.500")).toBe(1500);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
});

describe("formatDate", () => {
  it("formats calendar days the German way, dropping the year when it matches", () => {
    expect(formatDate("2026-11-30")).toBe("30.11.2026");
    expect(formatDate("2026-11-30", "2026-11-29")).toBe("30.11.");
    expect(formatDate("2027-01-01", "2026-11-29")).toBe("01.01.2027");
    expect(formatDaysAhead(0)).toBe("heute");
    expect(formatDaysAhead(1)).toBe("morgen");
    expect(formatDaysAhead(21)).toBe("in 21 Tagen");
  });
  it("parses typed dates", () => {
    const parse = (s: string) => parseDate(s, "2026-12-22");
    for (const s of ["1.3.2027", "01.03.27", " 1/3/2027 ", "1 3 2027", "01032027", "010327", "2027-03-01"]) expect(parse(s), s).toBe("2027-03-01");
    expect(parse("29.2.2028")).toBe("2028-02-29");
  });
  it("takes the next such day when the year is missing", () => {
    const parse = (s: string) => parseDate(s, "2026-12-22");
    expect(parse("22.12.")).toBe("2026-12-22");
    expect(parse("21.12")).toBe("2027-12-21");
    expect(parse("0103")).toBe("2027-03-01");
    expect(parse("29.2.")).toBe("2028-02-29");
  });
  it("rejects what is not a calendar day", () => {
    for (const s of ["", "1", "1.", "31.2.2027", "29.2.2027", "1.13.2027", "0.1.2027", "1.3.202", "morgen"]) expect(parseDate(s, "2026-12-22"), s).toBeNull();
  });
});
