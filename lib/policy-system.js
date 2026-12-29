// Stand-in for Tarnfield's policy system. The desk writes to it once, after a person has decided, and never before.
// To connect the real one, replace this function. Nothing else in the desk talks to it.
import { createHash } from "node:crypto";
const v = (f) => f?.value ?? null;
export function sendToPolicySystem({ desk, file, decision, by }) {
  const f = file.facts;
  return {
    reference: `TCI-${createHash("sha256").update(desk + file.id + by.at).digest("hex").slice(0, 8).toUpperCase()}`,
    insured: v(f.insured), broker: v(f.broker), industry: v(f.industry), start_date: v(f.start_date), total_insured_value: file.checks.total,
    locations: (f.locations ?? []).map((l) => ({ name: v(l.name), state: v(l.state), insured_value: v(l.insured_value), year_built: v(l.year_built) })),
    decision, decided_by: by.name, role: by.role,
  };
}
