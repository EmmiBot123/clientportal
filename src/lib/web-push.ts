"use client";

import { arrayUnion, doc, updateDoc } from "firebase/firestore";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { getFirebaseServices } from "@/lib/firebase";

let foregroundBound = false;
let registeredUidForSession: string | null = null;

export async function showSystemNotification(
  title: string,
  body: string,
  isCall = false
): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (window.Notification.permission !== "granted") return;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: isCall ? "tracesync-call" : "tracesync-update",
        requireInteraction: isCall,
      });
      return;
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    new window.Notification(title, { body, icon: "/icons/icon-192.png" });
  } catch {
    // Ignore on browsers that disallow direct Notification constructor
  }
}

export async function registerWebPushToken(
  uid: string,
  requestPermissionIfDefault = false
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return false;

  if (!requestPermissionIfDefault && registeredUidForSession === uid) {
    return true;
  }

  const services = getFirebaseServices();
  if (!services) return false;

  const vapidKey =
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim() ||
    "BBsEFz8xJMo4Gb6y8utN315LS-1W1hOk9bqnP-k74d2WTOOZGfnHvdUys34PTBM_yaSSpgVjBlR3ueEfQfdCZzU";

  let permission = window.Notification.permission;
  if (permission === "default" && requestPermissionIfDefault) {
    permission = await window.Notification.requestPermission();
  }
  if (permission !== "granted") return false;

  if (!vapidKey) return true;

  try {
    const supported = await isSupported();
    if (!supported) return false;

    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;
    const messaging = getMessaging(services.app);

    if (!foregroundBound) {
      foregroundBound = true;
      onMessage(messaging, (payload) => {
        const title = payload.notification?.title || "TraceSync";
        const body = payload.notification?.body || "";
        const isCall = payload.data?.type === "incoming_call";
        void showSystemNotification(title, body, isCall);
      });
    }

    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (token) {
      if (registeredUidForSession !== uid) {
        registeredUidForSession = uid;
        await updateDoc(doc(services.db, "users", uid), {
          fcmTokens: arrayUnion(token),
          updatedAt: Date.now(),
        });
      }
      return true;
    }
  } catch {
    // Best-effort token registration
  }

  return false;
}
