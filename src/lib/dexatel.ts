const DEFAULT_DEXATEL_API_BASE = "https://api.dexatel.com/v1";

export type DexatelConfig = {
  apiKey: string;
  sender: string;
  apiBase: string;
};

export function getDexatelConfig(): DexatelConfig | null {
  const apiKey = process.env.DEXATEL_API_KEY?.trim();
  const sender = process.env.DEXATEL_SENDER?.trim();
  if (!apiKey || !sender) {
    return null;
  }

  const apiBase =
    process.env.DEXATEL_API_BASE?.trim().replace(/\/+$/, "") ||
    DEFAULT_DEXATEL_API_BASE;

  return { apiKey, sender, apiBase };
}

export function isDexatelConfigured(): boolean {
  return getDexatelConfig() !== null;
}

export type DexatelSendSmsResult =
  | { ok: true; messageId: string | null }
  | { ok: false; error: "NOT_CONFIGURED" | "SEND_FAILED"; detail?: string };

/**
 * Sends an SMS via Dexatel REST API (`POST /v1/messages`).
 * `to` should be a normalized phone number like `+374XXXXXXXX`.
 */
export async function sendDexatelSms(params: {
  to: string;
  text: string;
}): Promise<DexatelSendSmsResult> {
  const config = getDexatelConfig();
  if (!config) {
    return { ok: false, error: "NOT_CONFIGURED" };
  }

  const recipientDigits = params.to.replace(/\D/g, "");
  if (!recipientDigits) {
    return { ok: false, error: "SEND_FAILED", detail: "Invalid recipient" };
  }

  try {
    const response = await fetch(`${config.apiBase}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Dexatel-Key": config.apiKey,
      },
      body: JSON.stringify({
        data: {
          from: config.sender,
          to: [recipientDigits],
          text: params.text,
          channel: "SMS",
        },
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        ok: false,
        error: "SEND_FAILED",
        detail: `HTTP ${response.status}: ${detail.slice(0, 200)}`,
      };
    }

    const json = (await response.json().catch(() => null)) as {
      data?: { id?: string } | Array<{ id?: string }>;
    } | null;

    const messageId = Array.isArray(json?.data)
      ? (json.data[0]?.id ?? null)
      : (json?.data?.id ?? null);

    return { ok: true, messageId };
  } catch (err) {
    return {
      ok: false,
      error: "SEND_FAILED",
      detail: err instanceof Error ? err.message : "Network error",
    };
  }
}
