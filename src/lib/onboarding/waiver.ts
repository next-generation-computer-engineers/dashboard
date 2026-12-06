/** CENG volunteer liability waiver — shown in-app and stored as the signed record. */

export const WAIVER_TITLE = "CENG Volunteer Liability Waiver & Release";

export const WAIVER_VERSION = "2026-12";

export const WAIVER_SECTIONS: { heading: string; body: string }[] = [
  {
    heading: "1. Voluntary participation",
    body: "I am voluntarily participating as a volunteer with Next Generation Computer Engineers (CENG). I understand that my role may include online instruction, mentoring, curriculum support, and related activities for minors and families.",
  },
  {
    heading: "2. Assumption of risk",
    body: "I understand that volunteering may involve risks, including but not limited to online interactions, screen time, and travel to optional in-person events. I accept those risks and agree to follow CENG safety guidelines and adult supervision practices.",
  },
  {
    heading: "3. Release of liability",
    body: "To the fullest extent permitted by law, I release and hold harmless CENG, its officers, directors, volunteers, and partners from claims arising out of my volunteer participation, except for claims caused by gross negligence or willful misconduct.",
  },
  {
    heading: "4. Conduct & student safety",
    body: "I agree to maintain appropriate professional conduct with students and parents, protect student privacy, never share private student contact information outside approved CENG tools, and report any safety concerns to CENG leadership promptly.",
  },
  {
    heading: "5. Media & materials",
    body: "I grant CENG permission to use photos, recordings, or materials from CENG programs that include me for educational and promotional purposes, unless I notify leadership in writing that I opt out.",
  },
  {
    heading: "6. Electronic signature",
    body: "I agree that typing my full legal name below constitutes my electronic signature and has the same effect as a handwritten signature. A copy of this signed waiver will be stored with my CENG volunteer record.",
  },
];

export const WAIVER_ACKNOWLEDGMENTS = [
  {
    id: "read",
    label: "I have read and understand this waiver.",
  },
  {
    id: "volunteer",
    label: "I am volunteering of my own free will and am at least 13 years old.",
  },
  {
    id: "conduct",
    label: "I agree to follow CENG volunteer conduct and student-safety guidelines.",
  },
  {
    id: "esign",
    label: "I intend my typed name to be my electronic signature on this waiver.",
  },
] as const;

export type WaiverAckId = (typeof WAIVER_ACKNOWLEDGMENTS)[number]["id"];

export function namesMatch(typed: string, legalName: string) {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\(.*?\)/g, " ")
      .replace(/[^a-z\s'-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  return norm(typed) === norm(legalName) && norm(typed).length >= 2;
}

/** HTML receipt stored in Firebase Storage as the signed document on file. */
export function buildSignedWaiverHtml(input: {
  fullName: string;
  typedName: string;
  email: string;
  memberId: string;
  signedAt: string;
  acknowledgments: string[];
  userAgent?: string;
}): string {
  const sections = WAIVER_SECTIONS.map(
    (s) =>
      `<h2 style="font-size:14px;margin:18px 0 6px;">${escape(s.heading)}</h2><p style="margin:0;font-size:13px;line-height:1.5;">${escape(s.body)}</p>`
  ).join("");
  const acks = input.acknowledgments
    .map((a) => `<li>${escape(a)}</li>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escape(WAIVER_TITLE)} — ${escape(input.fullName)}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1c1917;max-width:720px;margin:40px auto;padding:0 20px;">
  <p style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#78716c;">CENG · Waiver ${escape(WAIVER_VERSION)}</p>
  <h1 style="font-size:22px;margin:8px 0 4px;">${escape(WAIVER_TITLE)}</h1>
  <p style="font-size:13px;color:#57534e;">Signed electronically and stored with the volunteer roster.</p>
  ${sections}
  <h2 style="font-size:14px;margin:24px 0 6px;">Acknowledgments</h2>
  <ul style="font-size:13px;line-height:1.6;">${acks}</ul>
  <h2 style="font-size:14px;margin:24px 0 6px;">Electronic signature</h2>
  <table style="font-size:13px;border-collapse:collapse;">
    <tr><td style="padding:4px 12px 4px 0;color:#78716c;">Legal name</td><td>${escape(input.fullName)}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#78716c;">Typed signature</td><td><strong>${escape(input.typedName)}</strong></td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#78716c;">Email</td><td>${escape(input.email)}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#78716c;">Member ID</td><td>${escape(input.memberId)}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#78716c;">Signed at</td><td>${escape(input.signedAt)}</td></tr>
    ${
      input.userAgent
        ? `<tr><td style="padding:4px 12px 4px 0;color:#78716c;">Device</td><td style="font-size:11px;">${escape(input.userAgent)}</td></tr>`
        : ""
    }
  </table>
  <p style="margin-top:28px;font-size:12px;color:#78716c;">This document was generated by the CENG volunteer dashboard when the volunteer submitted the in-app waiver.</p>
</body>
</html>`;
}

function escape(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
