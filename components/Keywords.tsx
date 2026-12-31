import { decrypt } from "@/lib/privacy/crypto";
import { keywordScan } from "@/lib/skills/keywords";
import { getRole } from "@/lib/skills/taxonomy";
import type { SkillAssessmentRecord } from "@/lib/diagnosis/service";
export function Keywords({
  roleKey,
  jd,
  encrypted,
  skills,
}: {
  roleKey: string;
  jd: string;
  encrypted: string;
  skills: SkillAssessmentRecord[];
}) {
  const hits = keywordScan(getRole(roleKey), jd, decrypt(encrypted));
  const missing = hits.filter((h) => !h.found);
  return (
    <details className="rounded-xl border bg-white p-5">
      <summary className="cursor-pointer font-semibold">
        JD keyword check · {hits.length - missing.length}/{hits.length} found
      </summary>
      <p className="my-2 text-sm">
        Matches use the role dictionary. Evidence comes from your AI diagnosis. Add a term only if you can explain
        how you used it.
      </p>
      {!hits.length && <p>No dictionary terms found. Review the original requirements manually.</p>}
      {(["must", "nice", "other"] as const).map((level) => {
        const group = missing.filter(
          (h) => (skills.find((s) => s.skillId === h.id)?.importance ?? "other") === level,
        );
        if (!group.length) return null;
        return (
          <div key={level}>
            <h3 className="mt-4 text-xs uppercase tracking-wide text-teal-700">
              {{ must: "Required skills", nice: "Preferred skills", other: "Other mentions" }[level]}
            </h3>
            {group.map((h) => {
              const quote = skills.find((s) => s.skillId === h.id)?.evidenceQuotes[0];
              return (
                <div className="border-b py-3 text-sm" key={h.id + h.term}>
                  <b>{h.term}</b> · {h.skill}
                  {quote ? (
                    <p>Related evidence — “{quote}”</p>
                  ) : h.related.length ? (
                    <p>Related terms in your resume — {h.related.join(", ")}</p>
                  ) : (
                    <p>No matching evidence found. Consider a practice project.</p>
                  )}
                  {(quote || !!h.related.length) && (
                    <p className="text-slate-600">
                      If accurate, name the tool in this example and describe your contribution and a verifiable
                      result.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      <div className="mt-4 flex flex-wrap gap-2">
        {hits
          .filter((h) => h.found)
          .map((h) => (
            <span className="rounded bg-teal-50 px-2 text-sm text-teal-800" key={h.id + h.term}>
              {h.term}
            </span>
          ))}
      </div>
    </details>
  );
}
