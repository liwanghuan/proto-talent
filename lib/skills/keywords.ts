import { hasKeyword } from "@/lib/llm/mock";
import type { RoleTaxonomy } from "./taxonomy";
export function keywordScan(role: RoleTaxonomy, jd: string, resume: string) {
  return role.skills.flatMap((skill) =>
    skill.keywords
      .filter((k) => hasKeyword(jd, k))
      .map((term) => ({
        term,
        skill: skill.name,
        id: skill.id,
        found: hasKeyword(resume, term),
        related: skill.keywords.filter((k) => k !== term && hasKeyword(resume, k)).slice(0, 3),
      })),
  );
}
