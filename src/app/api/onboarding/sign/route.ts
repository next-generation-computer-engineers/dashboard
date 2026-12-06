import {
  ApiError,
  jsonError,
  patchMember,
  requireLinkedMember,
  writeOnboardingEvent,
} from "@/lib/onboarding/server";
import {
  WAIVER_ACKNOWLEDGMENTS,
  WAIVER_VERSION,
  namesMatch,
} from "@/lib/onboarding/waiver";

export const runtime = "nodejs";

/**
 * Volunteer submits the in-app waiver → needs_review.
 * Document is uploaded client-side to Storage; this route records the signature.
 */
export async function POST(req: Request) {
  try {
    const { memberId, member, idToken } = await requireLinkedMember(req);
    const body = (await req.json()) as {
      typedName?: string;
      documentUrl?: string;
      storagePath?: string;
      acknowledgments?: string[];
    };

    if (
      member.onboardingStatus === "needs_review" ||
      member.onboardingStatus === "complete"
    ) {
      return Response.json({
        ok: true,
        idempotent: true,
        onboardingStatus: member.onboardingStatus,
      });
    }

    const typedName = body.typedName?.trim() || "";
    if (!namesMatch(typedName, member.fullName)) {
      throw new ApiError(
        400,
        `Typed name must match your roster name exactly: ${member.fullName}`
      );
    }

    const required = WAIVER_ACKNOWLEDGMENTS.map((a) => a.id);
    const got = new Set(body.acknowledgments ?? []);
    if (!required.every((id) => got.has(id))) {
      throw new ApiError(400, "All acknowledgments must be checked");
    }

    if (!body.documentUrl?.trim()) {
      throw new ApiError(400, "Signed document URL is required");
    }

    const now = new Date().toISOString();
    const ackLabels = WAIVER_ACKNOWLEDGMENTS.filter((a) => got.has(a.id)).map(
      (a) => a.label
    );

    await patchMember(idToken, memberId, {
      onboardingStatus: "needs_review",
      onboarding: {
        ...(member.onboarding ?? {}),
        status: "completed",
        signedAt: now,
        typedSignature: typedName,
        waiverVersion: WAIVER_VERSION,
        acknowledgments: ackLabels,
        signedDocumentUrl: body.documentUrl.trim(),
        signedPdfStoragePath: body.storagePath?.trim() || undefined,
      },
    });

    await writeOnboardingEvent(idToken, {
      type: "waiver.signed",
      memberId,
      payload: {
        waiverVersion: WAIVER_VERSION,
        hasDocument: true,
        storagePath: body.storagePath ?? null,
      },
    });

    return Response.json({
      ok: true,
      onboardingStatus: "needs_review",
      message: "Waiver signed — waiting for staff review.",
    });
  } catch (err) {
    return jsonError(err);
  }
}
