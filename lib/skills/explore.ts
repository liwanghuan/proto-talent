import { ROLES } from "./taxonomy";
import { hasKeyword } from "@/lib/llm/mock";
export function profiles(text: string) {
  return ROLES.map((role) => {
    const skills = role.skills.map((s) => ({
      name: s.name,
      terms: s.keywords.filter((k) => hasKeyword(text, k)),
    }));
    const gaps = skills.filter((s) => !s.terms.length).map((s) => s.name);
    return {
      id: role.roleKey,
      title: role.title,
      matched: skills.filter((s) => s.terms.length),
      gaps,
      coverage: Math.round((100 * (skills.length - gaps.length)) / skills.length),
    };
  });
}
export function rankRoles(rows: ReturnType<typeof profiles>, interest: string, hours: number) {
  return rows
    .map((r) => ({
      ...r,
      weeks: Math.ceil((r.gaps.length * 3) / hours),
      priority: r.coverage + (interest === r.id ? 12 : 0) - Math.ceil((r.gaps.length * 3) / hours),
    }))
    .sort((a, b) => b.priority - a.priority || b.coverage - a.coverage);
}
