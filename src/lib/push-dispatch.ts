import { getFirebaseServices } from "@/lib/firebase";

const PUSH_ENDPOINT =
  process.env.NEXT_PUBLIC_PUSH_URL?.trim() ||
  (process.env.NEXT_PUBLIC_BASE_PATH
    ? "https://tracesync.netlify.app/api/push"
    : "/api/push");

export async function dispatchPushNotification(input: {
  recipientUid?: string | null;
  recipientRole?: string;
  title: string;
  body: string;
  projectId?: string;
  type?: string;
}): Promise<void> {
  try {
    const fb = getFirebaseServices();
    const idToken = await fb?.auth.currentUser?.getIdToken();
    if (!idToken) return;

    await fetch(PUSH_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(input),
    });
  } catch {
    // Best-effort push notification dispatch
  }
}
