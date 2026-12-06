import type { ClassAssignment, ClassEntity, Member } from "@/types";
import { normalizeStaffLabel } from "@/data/roster";

const STAFF_KEYS: { key: keyof ClassEntity; role: ClassAssignment["classRole"] }[] = [
  { key: "leadTeachers", role: "lead_teacher" },
  { key: "seniorMentors", role: "senior_mentor" },
  { key: "supervisors", role: "senior_mentor" },
  { key: "helpers", role: "helper" },
  { key: "floaters", role: "floater" },
  { key: "beginningStaff", role: "mentor" },
  { key: "intermediateStaff", role: "mentor" },
  { key: "advancedStaff", role: "mentor" },
];

function clean(s: string) {
  return s.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Strict name match for a sheet label vs. a signed-in member (first + last / last initial).
 * Single-name labels are never matched here — those are resolved against the roster
 * in data/roster.ts where uniqueness can be checked.
 */
export function labelMatchesMember(label: string, member: Member): boolean {
  const tokens = normalizeStaffLabel(label).split(" ").filter(Boolean);
  if (tokens.length < 2) return false;
  const first = tokens[0]!;
  const last = tokens[tokens.length - 1]!;
  const full = clean(member.fullName).split(" ").filter(Boolean);
  const firsts = [full[0], (member.preferredName ?? "").toLowerCase().split(" ")[0]];
  const memberLast = full[full.length - 1] ?? "";
  if (!firsts.includes(first)) return false;
  return memberLast.startsWith(last) || (last.length > 1 && last.startsWith(memberLast));
}

/**
 * Everything the member is staffed on: explicit assignments, plus any class whose
 * staffing list on the master sheet names them (covers people who signed up
 * after the roster was imported).
 */
export function assignmentsForMember(
  member: Member,
  assignments: ClassAssignment[],
  classes: ClassEntity[]
): ClassAssignment[] {
  const mine = assignments.filter((a) => a.memberId === member.id);
  const have = new Set(mine.map((a) => a.classId));
  const extra: ClassAssignment[] = [];
  for (const cls of classes) {
    if (have.has(cls.id)) continue;
    for (const { key, role } of STAFF_KEYS) {
      const label = ((cls[key] as string[] | undefined) ?? []).find((l) =>
        labelMatchesMember(l, member)
      );
      if (!label) continue;
      const shadow = /shadow/i.test(label);
      extra.push({
        id: `derived_${cls.id}_${member.id}`,
        classId: cls.id,
        memberId: member.id,
        classRole: shadow ? "shadow" : role,
        status: shadow ? "shadow" : "confirmed",
        sessionId: cls.sessionId,
        createdAt: "",
        updatedAt: "",
      });
      have.add(cls.id);
      break;
    }
  }
  return [...mine, ...extra];
}
