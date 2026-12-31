// Only explicit, dated graduation statements can support a status claim.
// Ambiguous records can still be described as studies or coursework.
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function period(line: string) {
  const dates = [
    ...line.matchAll(
      /(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[ ,]+)?((?:19|20)\d{2})(?!\d)(?:\s*(?:年|[-/.])\s*(1[0-2]|0?[1-9])(?!\d)月?)?/gi,
    ),
  ];
  const date = dates.at(-1);
  if (!date) return;
  const month = date[1] ? months.indexOf(date[1].toLowerCase()) + 1 : Number(date[3]);
  return month ? date[2] + "-" + String(month).padStart(2, "0") : date[2];
}
const pending =
  /预计|即将|有望|将于|将毕业|预期|expected|anticipat|will (?:be )?graduat|going to|due to|graduating|set to/i;
const graduation =
  /毕业|应届|在读|在校生|currently (?:a |an )?student|\bgraduat(?:e[ds]?|ing|ion)\b(?! (?:engineer|program|scheme|role|position|developer|trainee|school)\b)|class of/i;
const completed = /已于|已毕业|毕业于|获得.{0,12}学位|\b(?:graduated|earned|received)\b/i;
export function graduationPolicy(resume: string, today: string) {
  const allowed = new Map<string, string>();
  for (const line of resume.split(/[\n。；;]/)) {
    const when = period(line);
    if (!when || !graduation.test(line)) continue;
    const now = today.slice(0, when.length);
    if (when > now && pending.test(line)) allowed.set(when, "expected");
    if (when < now && !pending.test(line) && completed.test(line)) allowed.set(when, "completed");
  }
  return {
    instruction: `Today (Asia/Shanghai): ${today}. Only these graduation dates and statuses are supported: ${JSON.stringify(Object.fromEntries(allowed))}. If empty, omit graduation, degree completion and student status entirely. Describe studies neutrally ("studied ..."/"在…学习…") or focus on projects. Never infer status from a bare year, a past forecast or a job description. For any graduation claim state its exact supported year and month if known in the same clause. Never present an expected degree as completed.`,
    clean(draft: string) {
      // Remove only unsupported sentences. Preserve line breaks and technical names such as Node.js.
      return draft
        .split("\n")
        .map((line) =>
          line
            .split(/(?<=[。！？!?])|(?<=\.)(?=\s)/)
            .filter((sentence) => {
              if (
                !graduation.test(sentence) &&
                !/学位|学士|硕士|博士|\b(?:degree|bachelors?|masters)\b|master[’']s/i.test(sentence)
              )
                return true;
              const when = period(sentence);
              return !!when && allowed.get(when) === (pending.test(sentence) ? "expected" : "completed");
            })
            .join("")
            .trim(),
        )
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    },
  };
}
