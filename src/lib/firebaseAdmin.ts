import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function envValue(value?: string) {
  return value?.trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim();
}

export function getAdminDb() {
  const existing = getApps().find(app => app.name === "[DEFAULT]");
  if (existing) return getFirestore(existing);

  const projectId = envValue(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const clientEmail = envValue(process.env.FIREBASE_CLIENT_EMAIL);
  // Hosting dashboards can preserve wrapping quotes and escaped PEM line breaks.
  const privateKey = envValue(process.env.FIREBASE_PRIVATE_KEY)
    ?.replace(/\\r\\n|\\n|\r\n/g, "\n");
  if (!projectId || Boolean(privateKey) !== Boolean(clientEmail)) {
    throw Object.assign(new Error("Incomplete Firebase Admin configuration"), { code: "app/missing-config" });
  }
  // Keep Application Default Credentials available for managed Google environments.
  const credential = privateKey && clientEmail ? cert({ projectId, clientEmail, privateKey }) : undefined;
  return getFirestore(initializeApp({ projectId, ...(credential && { credential }) }));
}
