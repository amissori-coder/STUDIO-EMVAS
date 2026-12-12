/**
 * Indirizzi delle API Google. In produzione sono quelli veri. Nei test automatici la variabile
 * GOOGLE_API_BASE li sposta tutti su un server finto locale (scripts/google-finto.ts), così i flussi
 * si provano senza un account Google. Viene ignorata se non punta a questo stesso computer (127.0.0.1 o
 * localhost): i token di Google non devono mai essere inviati a un altro server.
 */
export type ApiGoogle = "gmail" | "calendar" | "drive" | "driveUpload" | "people";

const VERI: Record<ApiGoogle | "auth" | "token" | "userinfo", string> = {
  auth: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
  gmail: "https://gmail.googleapis.com/gmail/v1",
  calendar: "https://www.googleapis.com/calendar/v3",
  drive: "https://www.googleapis.com/drive/v3",
  driveUpload: "https://www.googleapis.com/upload/drive/v3",
  people: "https://people.googleapis.com/v1",
};

const FINTI: Record<keyof typeof VERI, string> = {
  auth: "/auth",
  token: "/token",
  userinfo: "/userinfo",
  gmail: "/gmail/v1",
  calendar: "/calendar/v3",
  drive: "/drive/v3",
  driveUpload: "/upload/drive/v3",
  people: "/people/v1",
};

/** GOOGLE_API_BASE vale solo se punta a questo stesso computer: i token non devono mai finire altrove. */
function baseFinta(): string | null {
  const raw = process.env.GOOGLE_API_BASE?.replace(/\/$/, "");
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname;
    return host === "127.0.0.1" || host === "localhost" ? raw : null;
  } catch {
    return null;
  }
}

export function indirizzoApi(api: keyof typeof VERI): string {
  const base = baseFinta();
  return base ? base + FINTI[api] : VERI[api];
}
