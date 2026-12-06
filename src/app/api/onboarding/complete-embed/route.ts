import {
  jsonError,
  patchMember,
  requireLinkedMember,
  writeOnboardingEvent,
} from "@/lib/onboarding/server";

export const runtime = "nodejs";

/**
 * Legacy completion endpoint (pre in-app waiver).
 * Prefer POST /api/onboarding/sign for new clients.
 */
export async function POST(req: Request) {
  try {
    const { memberId, member, idToken } = await requireLinkedMember(req);
    const body = (await req.json().catch(() => ({}))) as {
      documentUrl?: string;
    };

    if (
      member.onboardingStatus === "needs_review" ||
      member.onboardingStatus === "complete"
    ) {
      return Response.json({ ok: true, idempotent: true });
    }

    const now = new Date().toISOString();
    await patchMember(idToken, memberId, {
      onboardingStatus: "needs_review",
      onboarding: {
        ...(member.onboarding ?? {}),
        status: "completed",
        signedAt: now,
        signedDocumentUrl:
          body.documentUrl || member.onboarding?.signedDocumentUrl,
      },
    });

    await writeOnboardingEvent(idToken, {
      type: "embed.completed",
      memberId,
      payload: { hasDocument: Boolean(body.documentUrl), legacy: true },
    });

    return Response.json({ ok: true, onboardingStatus: "needs_review" });
  } catch (err) {
    return jsonError(err);
  }
}
