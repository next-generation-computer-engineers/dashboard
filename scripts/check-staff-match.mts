// Reports which staff names on the session tabs resolve to a volunteer account.
import { UPCOMING_CLASSES, CLASS_ASSIGNMENTS } from "../src/data/seed";
import { unmatchedStaffNames, getMember } from "../src/data/roster";

for (const cls of UPCOMING_CLASSES) {
  const mine = CLASS_ASSIGNMENTS.filter((a) => a.classId === cls.id);
  console.log(`\n${cls.id}: ${mine.length} assigned ->`,
    mine.map((a) => `${getMember(a.memberId)?.fullName} (${a.classRole})`).join(", "));
}
console.log("\nUNMATCHED (no volunteer account found):");
for (const u of unmatchedStaffNames(UPCOMING_CLASSES)) console.log(" ", u.classId, "→", JSON.stringify(u.label));
