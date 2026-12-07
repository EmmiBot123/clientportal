export interface ResolvedAuthIdentifier {
  authEmail: string;
  username?: string;
  isRealEmail: boolean;
}

const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

/**
 * Accepts either an email address (e.g. `user@company.com`) or a username
 * (e.g. `rahul_dev`). Usernames are mapped deterministically to a valid
 * internal email domain so Firebase Auth Email/Password works seamlessly.
 */
export function resolveAuthIdentifier(raw: string): ResolvedAuthIdentifier {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Please enter an email address or username.");
  }

  if (trimmed.includes("@")) {
    const lower = trimmed.toLowerCase();
    return {
      authEmail: lower,
      isRealEmail: true,
    };
  }

  if (!USERNAME_REGEX.test(trimmed)) {
    throw new Error(
      "Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens."
    );
  }

  const lower = trimmed.toLowerCase();
  return {
    authEmail: `${lower}@users.tracesync.local`,
    username: lower,
    isRealEmail: false,
  };
}
