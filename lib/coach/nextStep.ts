export interface Signals {
  age: number;
  planned: boolean;
  open: boolean;
  finished: boolean;
  days: number[];
  applications: number;
  interviews: number;
  employed: boolean;
  offers: number;
}
export function recommend(s: Signals) {
  if (s.employed)
    return {
      title: "Reflect on what worked",
      path: "report",
      why: "You reported employment. Keep your strongest examples for future interviews.",
    };
  if (s.open)
    return { title: "Resume your interview", path: "interview", why: "Your unfinished practice is saved." };
  const due = [45, 14].find((day) => s.age >= day && !s.days.includes(day) && !s.days.some((d) => d > day));
  if (due)
    return {
      title: "Update your job search",
      path: "outcome",
      day: due,
      why: "Your day " + due + " check-in is ready.",
    };
  if (s.offers)
    return {
      title: "Review your strengths",
      path: "report",
      why: "You reported an offer. Review your evidence before your next conversation.",
    };
  if (s.applications >= 5 && !s.interviews)
    return {
      title: "Check your resume evidence",
      path: "diagnosis",
      why:
        "Your latest check-in recorded " +
        s.applications +
        " applications and no interviews. Check the highest priority requirement.",
    };
  if (!s.planned)
    return { title: "Build your learning plan", path: "plan", why: "Turn your diagnosis into weekly tasks." };
  if (!s.finished)
    return {
      title: "Practise a mock interview",
      path: "interview",
      why: "Your plan is ready. Check which skills you can explain with examples.",
    };
  return {
    title: "Review your interview feedback",
    path: "report",
    why: "Choose a weak answer and practise explaining the outcome.",
  };
}
