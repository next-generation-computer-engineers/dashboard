"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useMembers } from "@/lib/members/MembersProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { onboardingFetch } from "@/lib/onboarding/client";
import { uploadSignedWaiver } from "@/lib/firebase/storage";
import {
  WAIVER_ACKNOWLEDGMENTS,
  WAIVER_SECTIONS,
  WAIVER_TITLE,
  WAIVER_VERSION,
  buildSignedWaiverHtml,
  namesMatch,
  type WaiverAckId,
} from "@/lib/onboarding/waiver";

export default function OnboardingFormsPage() {
  const { member, user } = useAuth();
  const { refresh } = useMembers();
  const [typedName, setTypedName] = useState("");
  const [acks, setAcks] = useState<Record<WaiverAckId, boolean>>({
    read: false,
    volunteer: false,
    conduct: false,
    esign: false,
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const email =
    member?.onboarding?.submitterEmail ||
    member?.personalEmail ||
    member?.schoolEmail ||
    "";

  const allChecked = useMemo(
    () => WAIVER_ACKNOWLEDGMENTS.every((a) => acks[a.id]),
    [acks]
  );
  const nameOk = member ? namesMatch(typedName, member.fullName) : false;
  const canSubmit = allChecked && nameOk && !busy;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!member || !user || !canSubmit) return;
    setBusy(true);
    setError("");
    try {
      const signedAt = new Date().toISOString();
      const ackIds = WAIVER_ACKNOWLEDGMENTS.filter((a) => acks[a.id]).map(
        (a) => a.id
      );
      const ackLabels = WAIVER_ACKNOWLEDGMENTS.filter((a) => acks[a.id]).map(
        (a) => a.label
      );
      const html = buildSignedWaiverHtml({
        fullName: member.fullName,
        typedName: typedName.trim(),
        email,
        memberId: member.id,
        signedAt,
        acknowledgments: ackLabels,
        userAgent:
          typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      });

      const uploaded = await uploadSignedWaiver({
        uid: user.uid,
        memberId: member.id,
        html,
      });

      await onboardingFetch("/api/onboarding/sign", {
        method: "POST",
        json: {
          typedName: typedName.trim(),
          documentUrl: uploaded.url,
          storagePath: uploaded.path,
          acknowledgments: ackIds,
        },
      });
      await refresh();
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit waiver");
    } finally {
      setBusy(false);
    }
  }

  if (!member) return null;

  if (
    member.onboardingStatus === "needs_review" ||
    member.onboardingStatus === "complete" ||
    done
  ) {
    return (
      <div className="space-y-4">
        <Link
          href="/onboarding"
          className="inline-flex items-center gap-1.5 text-sm text-secondary"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        <GlassCard>
          <div className="flex gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
            <div>
              <p className="text-sm font-medium">Waiver submitted</p>
              <p className="mt-1 text-[13px] text-secondary">
                Thanks — staff will review your signed waiver and activate your
                account.
              </p>
              <Link
                href="/onboarding"
                className="mt-4 inline-flex text-[13px] font-medium text-[var(--accent)]"
              >
                View status
              </Link>
            </div>
          </div>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href="/onboarding"
        className="inline-flex items-center gap-1.5 text-sm text-secondary"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </Link>
      <div>
        <p className="text-[11px] uppercase tracking-wider text-tertiary">
          Waiver {WAIVER_VERSION}
        </p>
        <h1 className="mt-1 text-lg font-medium tracking-tight">
          {WAIVER_TITLE}
        </h1>
        <p className="mt-1 text-[13px] text-secondary">
          Read the waiver, check each acknowledgment, then type your full legal
          name to sign{email ? ` as ${email}` : ""}.
        </p>
      </div>

      {error && (
        <p className="rounded-[var(--radius-sm)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger)]">
          {error}
        </p>
      )}

      <GlassCard>
        <div className="max-h-[min(50vh,420px)] space-y-4 overflow-y-auto pr-1">
          {WAIVER_SECTIONS.map((section) => (
            <div key={section.heading}>
              <h2 className="text-sm font-medium">{section.heading}</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-secondary">
                {section.body}
              </p>
            </div>
          ))}
        </div>
      </GlassCard>

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <GlassCard>
          <p className="mb-3 text-sm font-medium">Acknowledgments</p>
          <ul className="space-y-3">
            {WAIVER_ACKNOWLEDGMENTS.map((ack) => (
              <li key={ack.id}>
                <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={acks[ack.id]}
                    onChange={(e) =>
                      setAcks((prev) => ({
                        ...prev,
                        [ack.id]: e.target.checked,
                      }))
                    }
                  />
                  <span className="text-secondary">{ack.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </GlassCard>

        <GlassCard>
          <label className="block text-sm font-medium">
            Electronic signature
          </label>
          <p className="mt-1 text-[12px] text-tertiary">
            Type your full legal name exactly as shown:{" "}
            <span className="text-secondary">{member.fullName}</span>
          </p>
          <input
            type="text"
            autoComplete="name"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder={member.fullName}
            className="mt-3 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
          {typedName.trim() && !nameOk && (
            <p className="mt-2 text-[12px] text-[var(--danger)]">
              Name must match your roster name.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" size="md" loading={busy} disabled={!canSubmit}>
              Sign &amp; submit waiver
            </Button>
            <Link href="/onboarding">
              <Button type="button" size="md" variant="ghost">
                Cancel
              </Button>
            </Link>
          </div>
        </GlassCard>
      </form>
    </div>
  );
}
