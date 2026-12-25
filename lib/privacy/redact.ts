// Remove contact details before any text reaches the LLM (SKILL.md §9).

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Phone-like sequences: optional +country code, 7+ digits allowing spaces, dashes, dots, brackets.
const PHONE = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g;
const URL_PROFILE = /\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|t\.me|wa\.me)\/[^\s|,]+/gi;

// Dates and pay ranges look like phone numbers to PHONE, so they are kept first. When unsure, redact.
const YEAR = String.raw`(?:19[5-9]\d|20[0-4]\d)`;
const MONTH = String.raw`(?:1[0-2]|0?[1-9])`;
const DAY = String.raw`(?:3[01]|[12]\d|0?[1-9])`;
const JOIN = String.raw`[ \t]*(?:[-–—~～至到]|to)[ \t]*`;
/** 2022.09, 2022-09-01, 09/2022 */
const DATE = String.raw`(?:${YEAR}[./-]${MONTH}(?:[./-]${DAY})?|${MONTH}[./-]${YEAR})(?!\d)`;
/** 202209 or 20220901: only trusted as part of a range, because alone it could be a phone number. */
const COMPACT = String.raw`${YEAR}(?:1[0-2]|0[1-9])(?:3[01]|[12]\d|0[1-9])?(?!\d)`;
const CURRENCY = String.raw`(?:[$¥￥€£]|\b(?:SGD|RMB|CNY|USD|HKD)\b)`;
// Not in the middle of a longer number such as "138 2020 2021" or "+65 2021-2022".
const START = String.raw`(?<![\d+(])(?<!\d[ \t.)-])(?<!\d\)[ \t])`;

const KEEP = new RegExp(
  [
    `(?<dates>${START}${DATE}(?:${JOIN}(?:${DATE}|${YEAR}(?!\\d)))?)`,
    `(?<toDate>${START}${YEAR}${JOIN}${DATE})`,
    `(?<compact>${START}${COMPACT}${JOIN}${COMPACT})`,
    `(?<years>${START}${YEAR}(?:[ \\t-]${YEAR})+(?![ \\t.-]?\\d))`,
    `(?<pay>${CURRENCY}[ \\t]?\\d{3,7}(?:${JOIN}${CURRENCY}?[ \\t]?\\d{3,7})?(?![ \\t.-]?\\d))`,
    `(?<range>${START}\\d{4,6}${JOIN}\\d{4,6}(?![ \\t.-]?\\d))`,
  ].join("|"),
  "g",
);
const PHONE_LABEL = /(?:\b(?:tel|telephone|phone|mobile|cell|hp|whatsapp|contact)(?: (?:no|number))?|电话|手机号?|联系方式|微信)[\s.:：]*$/i;

function shouldKeep(groups: Record<string, string | undefined>, before: string): boolean {
  if (PHONE_LABEL.test(before)) return false;
  const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number);
  if (groups.years) return numbers(groups.years).every((year, i, all) => i === 0 || year >= all[i - 1]);
  if (groups.range) {
    // "15000-20000" or "3500-4200": round, rising and close together. "9123-4567" is a phone number.
    const [low, high] = numbers(groups.range);
    return low < high && high <= low * 5 && low % 100 === 0 && high % 100 === 0;
  }
  return true;
}

function redactPhones(text: string): string {
  return text.replace(PHONE, (match) => (match.replace(/\D/g, "").length >= 7 ? "[phone removed]" : match));
}

export function redactContacts(text: string): string {
  const clean = text.replace(EMAIL, "[email removed]").replace(URL_PROFILE, "[profile link removed]");
  let out = "";
  let last = 0;
  for (const match of clean.matchAll(KEEP)) {
    if (!shouldKeep(match.groups ?? {}, clean.slice(Math.max(0, match.index - 30), match.index))) continue;
    out += redactPhones(clean.slice(last, match.index)) + match[0];
    last = match.index + match[0].length;
  }
  return out + redactPhones(clean.slice(last));
}
