import crypto from "node:crypto";
import { NextResponse } from "next/server";

interface PushRequestBody {
  recipientUid?: string | null;
  recipientRole?: string;
  title?: string;
  body?: string;
  projectId?: string;
  type?: string;
}

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function getServiceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<ServiceAccount>;
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          project_id: parsed.project_id,
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      return null;
    }
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, "\n"),
    };
  }
  return null;
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`OAuth token exchange failed (${tokenRes.status})`);
  }
  const data = (await tokenRes.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("Missing access_token from Google OAuth response");
  }
  return data.access_token;
}

async function verifyCallerIdToken(idToken: string): Promise<boolean> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!apiKey) return false;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return false;
  const json = (await res.json()) as { users?: Array<{ localId?: string }> };
  return Boolean(json.users && json.users.length > 0);
}

interface FirestoreDocFields {
  fcmTokens?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
}

function extractTokens(fields?: FirestoreDocFields): string[] {
  const values = fields?.fcmTokens?.arrayValue?.values || [];
  return values
    .map((v) => v.stringValue?.trim())
    .filter((t): t is string => Boolean(t));
}

async function fetchRecipientTokens(
  projectId: string,
  accessToken: string,
  recipientUid?: string | null,
  recipientRole?: string
): Promise<string[]> {
  if (recipientUid) {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(recipientUid)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return [];
    const doc = (await res.json()) as { fields?: FirestoreDocFields };
    return extractTokens(doc.fields);
  }

  if (recipientRole === "admin") {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "users" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "role" },
                op: "EQUAL",
                value: { stringValue: "admin" },
              },
            },
          },
        }),
      }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      document?: { fields?: FirestoreDocFields };
    }>;
    const all = new Set<string>();
    for (const row of rows) {
      for (const tok of extractTokens(row.document?.fields)) {
        all.add(tok);
      }
    }
    return [...all];
  }

  return [];
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const sa = getServiceAccount();
    if (!sa) {
      return NextResponse.json(
        {
          ok: true,
          skipped: true,
          reason: "FIREBASE_SERVICE_ACCOUNT_JSON not configured.",
        },
        { headers: CORS_HEADERS }
      );
    }

    const authHeader = request.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!idToken || !(await verifyCallerIdToken(idToken))) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const body = (await request.json()) as PushRequestBody;
    const title = body.title?.trim();
    const msgBody = body.body?.trim();
    if (!title || !msgBody) {
      return NextResponse.json(
        { ok: false, error: "Missing title or body" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const accessToken = await getGoogleAccessToken(sa);
    const tokens = await fetchRecipientTokens(
      sa.project_id,
      accessToken,
      body.recipientUid,
      body.recipientRole
    );

    if (tokens.length === 0) {
      return NextResponse.json(
        { ok: true, sent: 0 },
        { headers: CORS_HEADERS }
      );
    }

    const channelId =
      body.type === "incoming_call" ? "tracesync_calls" : "tracesync_updates";

    let sent = 0;
    await Promise.all(
      tokens.map(async (token) => {
        const res = await fetch(
          `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: {
                token,
                notification: { title, body: msgBody },
                data: {
                  projectId: body.projectId || "",
                  type: body.type || "update",
                },
                android: {
                  priority: "high",
                  notification: {
                    channel_id: channelId,
                    sound: "default",
                  },
                },
              },
            }),
          }
        );
        if (res.ok) sent += 1;
      })
    );

    return NextResponse.json({ ok: true, sent }, { headers: CORS_HEADERS });
  } catch (err) {
    console.error("Push dispatch error:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to dispatch push notification." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
