"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import type { Member } from "@/types";
import {
  DEMO_USER_ID,
  MEMBERS as SEED_MEMBERS,
  findMemberByEmail as findSeedMemberByEmail,
  getMember as getSeedMember,
  emailsMatch,
} from "@/data/roster";
import { buildSearchKeywords } from "@/lib/utils";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import {
  fetchAllMembers,
  fetchMemberByEmail,
  linkAuthUserToMember,
  updateMemberProfile,
  adminUpdateMember,
} from "@/lib/firebase/members";

type ProfilePatch = Partial<
  Pick<
    Member,
    | "bio"
    | "phone"
    | "preferredName"
    | "linkedIn"
    | "portfolio"
    | "pfpUrl"
    | "volunteerHoursUrl"
  >
>;

type AdminMemberPatch = Partial<
  Pick<
    Member,
    | "teamIds"
    | "roleIds"
    | "status"
    | "title"
    | "fullName"
    | "preferredName"
    | "bio"
    | "phone"
    | "school"
    | "grade"
    | "personalEmail"
    | "schoolEmail"
    | "cengEmail"
    | "cengEmailAliases"
    | "linkedIn"
    | "portfolio"
    | "pfpUrl"
    | "volunteerHoursUrl"
    | "onboardingStatus"
    | "affiliation"
  >
>;

interface MembersContextValue {
  members: Member[];
  loading: boolean;
  source: "firestore" | "seed";
  getById: (id: string) => Member | undefined;
  findByEmail: (email?: string | null) => Member | undefined;
  refresh: () => Promise<Member[]>;
  linkAuthUser: (opts: {
    uid: string;
    email: string;
    displayName?: string | null;
    photoURL?: string | null;
  }) => Promise<Member | null>;
  saveProfile: (memberId: string, patch: ProfilePatch) => Promise<Member>;
  adminPatchMember: (
    memberId: string,
    patch: AdminMemberPatch
  ) => Promise<Member>;
}

const MembersContext = createContext<MembersContextValue | null>(null);

/** Overlay Firestore profile edits onto the full seed roster (partial cloud data must not wipe the directory). */
function mergeRoster(seed: Member[], remote: Member[]): Member[] {
  const map = new Map<string, Member>();
  for (const m of seed) map.set(m.id, m);
  for (const m of remote) {
    const prev = map.get(m.id);
    map.set(m.id, prev ? { ...prev, ...m } : m);
  }
  return Array.from(map.values());
}

export function MembersProvider({ children }: { children: ReactNode }) {
  const firebaseReady = isFirebaseConfigured();
  const [members, setMembers] = useState<Member[]>(SEED_MEMBERS);
  const [source, setSource] = useState<"firestore" | "seed">("seed");
  const [loading, setLoading] = useState(firebaseReady);
  const initialLoadDone = useRef(false);
  const refreshInFlight = useRef<Promise<Member[]> | null>(null);
  const membersRef = useRef(members);
  membersRef.current = members;

  const refresh = useCallback(async (): Promise<Member[]> => {
    if (!firebaseReady) {
      setMembers(SEED_MEMBERS);
      setSource("seed");
      setLoading(false);
      initialLoadDone.current = true;
      return SEED_MEMBERS;
    }
    if (refreshInFlight.current) return refreshInFlight.current;

    // Only block the UI on the first load — later refreshes must not unmount the app
    if (!initialLoadDone.current) setLoading(true);

    const run = (async (): Promise<Member[]> => {
      let next = membersRef.current;
      try {
        const remote = await fetchAllMembers();
        if (remote.length > 0) {
          next = mergeRoster(SEED_MEMBERS, remote);
          setMembers(next);
          setSource("firestore");
        } else if (!initialLoadDone.current) {
          next = SEED_MEMBERS;
          setMembers(SEED_MEMBERS);
          setSource("seed");
        }
      } catch (err) {
        console.warn("[members] Firestore load failed, using seed", err);
        if (!initialLoadDone.current) {
          next = SEED_MEMBERS;
          setMembers(SEED_MEMBERS);
          setSource("seed");
        }
      } finally {
        refreshInFlight.current = null;
        initialLoadDone.current = true;
        setLoading(false);
      }
      return next;
    })();

    refreshInFlight.current = run;
    return run;
  }, [firebaseReady]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // One silent refresh after sign-in (rules may require auth). Do not re-run on token refresh loops.
  useEffect(() => {
    if (!firebaseReady) return;
    const auth = getFirebaseAuth();
    if (!auth) return;
    let lastUid: string | null = null;
    return onAuthStateChanged(auth, (u) => {
      const uid = u?.uid ?? null;
      if (uid && uid !== lastUid) {
        lastUid = uid;
        void refresh();
      }
      if (!uid) lastUid = null;
    });
  }, [firebaseReady, refresh]);

  const getById = useCallback(
    (id: string) => members.find((m) => m.id === id) ?? getSeedMember(id),
    [members]
  );

  const findByEmail = useCallback(
    (email?: string | null) => {
      if (!email) return undefined;
      return (
        members.find((m) => emailsMatch(m, email)) ??
        findSeedMemberByEmail(email)
      );
    },
    [members]
  );

  const linkAuthUser = useCallback(
    async (opts: {
      uid: string;
      email: string;
      displayName?: string | null;
      photoURL?: string | null;
    }) => {
      // After Google sign-in, the local roster may still be seed-only (members
      // require auth to read). Refresh / query Firestore before giving up.
      let local = findByEmail(opts.email);
      if (!local && firebaseReady) {
        try {
          const roster = await refresh();
          local =
            roster.find((m) => emailsMatch(m, opts.email)) ??
            (await fetchMemberByEmail(opts.email)) ??
            undefined;
          if (local) {
            setMembers((prev) => {
              const exists = prev.some((m) => m.id === local!.id);
              return exists
                ? prev.map((m) => (m.id === local!.id ? { ...m, ...local! } : m))
                : mergeRoster(prev, [local!]);
            });
          }
        } catch (err) {
          console.warn("[members] post-auth roster lookup failed", err);
        }
      }
      if (!local) return null;
      if (!firebaseReady) {
        return { ...local, authUid: opts.uid };
      }
      try {
        const linked = await linkAuthUserToMember({
          ...opts,
          member: local,
        });
        setMembers((prev) => {
          const base =
            prev.length < SEED_MEMBERS.length
              ? mergeRoster(SEED_MEMBERS, prev)
              : prev;
          const exists = base.some((m) => m.id === linked.id);
          if (!exists) return [...base, linked];
          return base.map((m) =>
            m.id === linked.id ? { ...m, ...linked } : m
          );
        });
        setSource("firestore");
        return linked;
      } catch (err) {
        console.warn("[members] linkAuthUser failed", err);
        return { ...local, authUid: opts.uid };
      }
    },
    [findByEmail, firebaseReady, refresh]
  );

  const saveProfile = useCallback(
    async (memberId: string, patch: ProfilePatch) => {
      const current = getById(memberId);
      if (!current) throw new Error("Member not found");
      const updated: Member = {
        ...current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };

      // Optimistic local update first so the UI doesn't snap back
      setMembers((prev) => {
        const exists = prev.some((m) => m.id === memberId);
        if (!exists) return [...prev, updated];
        return prev.map((m) => (m.id === memberId ? updated : m));
      });

      if (firebaseReady) {
        try {
          await updateMemberProfile(memberId, patch);
          setSource("firestore");
        } catch (err) {
          console.warn("[members] saveProfile firestore failed", err);
        }
      }

      return updated;
    },
    [firebaseReady, getById]
  );

  const adminPatchMember = useCallback(
    async (memberId: string, patch: AdminMemberPatch) => {
      const current = getById(memberId);
      if (!current) throw new Error("Member not found");
      const updated: Member = {
        ...current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      updated.searchKeywords = buildSearchKeywords([
        updated.fullName,
        updated.preferredName,
        updated.title,
        updated.personalEmail,
        updated.schoolEmail,
        updated.cengEmail,
        ...(updated.cengEmailAliases ?? []),
        updated.phone,
        updated.school,
        updated.grade,
        updated.affiliation,
        ...updated.roleIds,
        ...updated.teamIds,
      ]);

      setMembers((prev) => {
        const exists = prev.some((m) => m.id === memberId);
        if (!exists) return [...prev, updated];
        return prev.map((m) => (m.id === memberId ? updated : m));
      });

      if (firebaseReady) {
        try {
          await adminUpdateMember(memberId, {
            ...patch,
            searchKeywords: updated.searchKeywords,
          });
          setSource("firestore");
        } catch (err) {
          console.warn("[members] adminPatchMember firestore failed", err);
        }
      }

      return updated;
    },
    [firebaseReady, getById]
  );

  const value = useMemo<MembersContextValue>(
    () => ({
      members,
      loading,
      source,
      getById,
      findByEmail,
      refresh,
      linkAuthUser,
      saveProfile,
      adminPatchMember,
    }),
    [
      members,
      loading,
      source,
      getById,
      findByEmail,
      refresh,
      linkAuthUser,
      saveProfile,
      adminPatchMember,
    ]
  );

  return (
    <MembersContext.Provider value={value}>{children}</MembersContext.Provider>
  );
}

export function useMembers() {
  const ctx = useContext(MembersContext);
  if (!ctx) throw new Error("useMembers must be used within MembersProvider");
  return ctx;
}

export { DEMO_USER_ID, SEED_MEMBERS };
