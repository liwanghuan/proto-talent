import { beforeAll, describe, expect, it } from "vitest";
import { redactContacts } from "@/lib/privacy/redact";
import { encrypt, decrypt } from "@/lib/privacy/crypto";

beforeAll(() => { process.env.APP_SECRET = "test-secret-test-secret-test-secret-1234"; });

describe("redactContacts", () => {
  it("removes emails, phone numbers and profile links", () => {
    const out = redactContacts("Alex | alex.tan@example.com | +65 9123 4567 | 8234 5678 | linkedin.com/in/alex");
    expect(out).not.toMatch(/example\.com|9123|8234|linkedin/);
  });
  it("keeps years and short numbers", () => {
    expect(redactContacts("Graduated 2025, solved 150 problems")).toBe("Graduated 2025, solved 150 problems");
  });
  it.each([
    "实习 2022.09-2024.06 做后端",
    "Intern, 2022-09 - 2024-06",
    "Intern, 2022-09-01 to 2023-02-28",
    "Intern, 09/2022-06/2024",
    "Intern, 05-2021 - 06-2022",
    "2022-2024.06 Backend",
    "202209-202406 后端实习",
    "2023-2024 2024-2025 Dean's List",
    "Awards: 2021 2022 2023",
    "2022.09-2023.06\n2023.07-2024.06",
    "薪资 15000-20000",
    "薪资 15000-20000元/月",
    "Salary 3500-4200 per month",
    "SGD 4500-5250",
    "Budget $1500000",
  ])("keeps dates and pay: %s", (text) => {
    expect(redactContacts(text)).toBe(text);
  });
  it.each([
    "13812345678",
    "138-1234-5678",
    "138 2020 2021",
    "+86 138 1234 5678",
    "+65 2021-2022",
    "(65) 9123-4567",
    "(65) 3700-4900",
    "9123-4567",
    "6123 4567",
    "20220901",
    "010-12345678",
    "Tel: 2012-2024",
    "电话：8000-9000",
  ])("still removes phone numbers: %s", (text) => {
    expect(redactContacts(text)).toContain("[phone removed]");
    expect(redactContacts(text).replace(/[^\d]/g, "")).toBe("");
  });
  it("keeps a date next to a phone number it removes", () => {
    expect(redactContacts("2022.09-2024.06 91234567")).toBe("2022.09-2024.06 [phone removed]");
    expect(redactContacts("91234567 | 2022.09-2024.06")).toBe("[phone removed] | 2022.09-2024.06");
  });
});

describe("resume encryption", () => {
  it("round-trips and does not store plaintext", () => {
    const c = encrypt("Built a REST API");
    expect(c).not.toContain("REST");
    expect(decrypt(c)).toBe("Built a REST API");
  });
});
