/**
 * Invite / signing URL helpers for the in-app CENG waiver.
 * Signing always happens at /onboarding/forms after the volunteer creates an account.
 */

/** Absolute URL where the volunteer signs the waiver (requires login). */
export function buildSigningShareUrl(opts?: {
  email?: string;
  name?: string;
  appOrigin?: string;
}) {
  const origin =
    opts?.appOrigin?.replace(/\/$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "");
  if (!origin) return "/onboarding/forms";
  const url = new URL("/onboarding/forms", origin);
  if (opts?.email?.trim()) {
    url.searchParams.set("email", opts.email.trim().toLowerCase());
  }
  if (opts?.name?.trim()) {
    url.searchParams.set("name", opts.name.trim());
  }
  return url.toString();
}

export function inviteEmailSubject(fullName: string) {
  const first = fullName.trim().split(/\s+/)[0] || "there";
  return `CENG volunteer forms — please sign, ${first}`;
}

/** Ready-to-paste message for email / iMessage / WhatsApp. */
export function inviteShareMessage(opts: {
  fullName: string;
  signingUrl: string;
  appOrigin?: string;
}) {
  const first = opts.fullName.trim().split(/\s+/)[0] || "there";
  const origin =
    opts.appOrigin ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const accountHint = origin
    ? `\n\n1. Create your CENG account with this same email at ${origin}/signup\n2. Sign in and open ${opts.signingUrl} to sign the waiver\n3. Wait for staff approval`
    : `\n\n1. Create your CENG account with this same email\n2. Sign in and open the waiver link to sign\n3. Wait for staff approval`;

  return `Hi ${first},

Welcome to CENG! Please complete your volunteer liability waiver:
${opts.signingUrl}
${accountHint}

Thanks!
CENG Onboarding`;
}

export function mailtoInviteHref(opts: {
  to: string;
  fullName: string;
  signingUrl: string;
  appOrigin?: string;
}) {
  const subject = inviteEmailSubject(opts.fullName);
  const body = inviteShareMessage(opts);
  return `mailto:${encodeURIComponent(opts.to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function smsInviteHref(opts: {
  phone?: string;
  fullName: string;
  signingUrl: string;
}) {
  const first = opts.fullName.trim().split(/\s+/)[0] || "there";
  const body = `Hi ${first}, please sign the CENG volunteer waiver: ${opts.signingUrl}`;
  const phone = (opts.phone || "").replace(/[^\d+]/g, "");
  return phone
    ? `sms:${phone}?&body=${encodeURIComponent(body)}`
    : `sms:?&body=${encodeURIComponent(body)}`;
}
