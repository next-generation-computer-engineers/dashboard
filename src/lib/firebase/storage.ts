import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseStorage } from "@/lib/firebase/client";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const WAIVER_MAX_BYTES = 2 * 1024 * 1024;

export async function uploadProfilePhoto(uid: string, file: File): Promise<string> {
  const storage = getFirebaseStorage();
  if (!storage) throw new Error("Firebase Storage is not configured.");

  if (!ALLOWED.has(file.type)) {
    throw new Error("Use a JPG, PNG, WebP, or GIF image.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Image must be under 5 MB.");
  }

  const ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : file.type === "image/gif"
          ? "gif"
          : "jpg";

  const path = `profile-photos/${uid}/avatar.${ext}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, {
    contentType: file.type,
    cacheControl: "public,max-age=3600",
  });
  return getDownloadURL(storageRef);
}

/** Upload the signed waiver HTML receipt for a volunteer (auth uid owns the path). */
export async function uploadSignedWaiver(opts: {
  uid: string;
  memberId: string;
  html: string;
}): Promise<{ url: string; path: string }> {
  const storage = getFirebaseStorage();
  if (!storage) throw new Error("Firebase Storage is not configured.");

  const blob = new Blob([opts.html], { type: "text/html;charset=utf-8" });
  if (blob.size > WAIVER_MAX_BYTES) {
    throw new Error("Waiver document is too large to upload.");
  }

  const path = `waivers/${opts.uid}/${opts.memberId}-signed.html`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob, {
    contentType: "text/html;charset=utf-8",
    cacheControl: "private,max-age=0",
    customMetadata: {
      memberId: opts.memberId,
      kind: "signed_waiver",
    },
  });
  const url = await getDownloadURL(storageRef);
  return { url, path };
}
