export const OWNER_UID = "aWBhtKFUOiMG2hnm4AgFhkA1BWI3";

export function isAdminUid(uid?: string | null): boolean {
  return Boolean(uid && uid === OWNER_UID);
}
