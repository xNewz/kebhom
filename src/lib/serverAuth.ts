import { getAdminDb } from "@/lib/firebaseAdmin";
import { isAdminUid } from "@/lib/owner";

export async function isApprovedUser(uid?: string | null): Promise<boolean> {
  if (!uid) return false;
  if (isAdminUid(uid)) return true;
  const snap = await getAdminDb().collection("users").doc(uid).get();
  return snap.exists && snap.data()?.status === "approved";
}
