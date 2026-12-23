import { getAuth } from "firebase-admin/auth";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { groups, validateBackup } from "@/lib/backup";
import { isApprovedUser } from "@/lib/serverAuth";

export async function POST(request: Request) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return Response.json({}, { status: 401 });
  try {
    const db = getAdminDb();
    const identity = await getAuth()
      .verifyIdToken(token, true)
      .catch(() => null);
    if (!identity || !(await isApprovedUser(identity.uid))) return Response.json({}, { status: 403 });
    const body = await request.json().catch(() => null);
    const backup = (() => {
      try {
        return validateBackup(body, identity.uid);
      } catch {
        return null;
      }
    })();
    if (!backup) return Response.json({}, { status: 400 });
    const rows: {
      ref: FirebaseFirestore.DocumentReference;
      data: FirebaseFirestore.DocumentData;
    }[] = [];
    for (const group of groups) {
      for (const { id, ...fields } of backup[group]) {
        // Never replay historical scheduled charges while importing an old snapshot.
        const data =
          group === "subscriptions" ? { ...fields, isActive: false } : fields;
        rows.push({ ref: db.collection(group).doc(id), data });
      }
    }
    if (backup.settings)
      rows.push({
        ref: db.collection("settings").doc(identity.uid),
        data: backup.settings,
      });
    if (!rows.length || rows.length > 150)
      return Response.json({}, { status: 400 });
    const restored = await db.runTransaction(async (tx) => {
      const snapshots = await tx.getAll(...rows.map((r) => r.ref));
      let count = 0;
      snapshots.forEach((snapshot, i) => {
        if (snapshot.exists) return;
        tx.create(rows[i].ref, rows[i].data);
        count++;
      });
      return count;
    });
    return Response.json({ restored });
  } catch {
    return Response.json({}, { status: 503 });
  }
}
