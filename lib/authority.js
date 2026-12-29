// Who may do what. The server asks this before it saves anything, so hiding a button is never the only guard.
import { whoCanDecide } from "./checks.js";

export const levelOf = (role, guide) => guide.authority.levels.findIndex((l) => l.role === role); // -1 for assistants and compliance

// The level needed to quote. Dana: any exception to the guide is referred, whatever its size.
// We count a file with items missing, or on the decline list, as an exception too.
export function levelToQuote(checks, guide) {
  const top = guide.authority.levels.length - 1, bySize = whoCanDecide(checks.together, guide);
  return checks.flags.length || checks.blocking.length ? Math.min(bySize + 1, top) : bySize;
}

// Returns null if allowed, or a plain sentence saying why not.
export function whyNot(action, person, file, guide) {
  const level = levelOf(person.role, guide), role = (n) => guide.authority.levels[n].role.toLowerCase();
  if (person.role === "Compliance") return "Compliance can read everything and change nothing";
  const decided = file.state === "quoted" || file.state === "declined";
  if (action === "reopen") return !decided ? "This file is still open" : level < 0 ? "Only an underwriter can reopen a decision" : null;
  if (decided) return "This file is already decided. Reopen it first";
  if (action === "ask" || action === "reply" || action === "reread" || action === "correct") return null;
  if (level < 0) return "Assistants prepare files. An underwriter decides";
  if (action === "settle") return null;
  if (action === "refer") return level === guide.authority.levels.length - 1 ? "There is nobody above the Chief Underwriting Officer to refer to" : null;
  if (file.referredTo != null && level < file.referredTo) return `This was referred to the ${role(file.referredTo)}, so it is theirs to decide`;
  if (action === "quote") {
    const need = levelToQuote(file.checks, guide);
    if (level < need) {
      const why = file.checks.flags.length || file.checks.blocking.length ? "This is an exception to the guide" : `The value is above your limit`;
      return `${why}. Only the ${role(need)}${need < guide.authority.levels.length - 1 ? " or above" : ""} can quote it. You can refer it`;
    }
  }
  return null;
}
