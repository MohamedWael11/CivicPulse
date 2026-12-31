// CivicPulse — Transactional Email Service (Resend)
// Never logs or exposes API keys or OTP codes in production.

export interface EmailSendResult {
  delivered: boolean;
  provider: "resend" | "unconfigured" | "resend-error";
  messageId?: string;
  reason?: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

function buildOtpHtmlTemplate(params: {
  recipientName: string;
  code: string;
  purpose: "LOGIN" | "REGISTER";
  expiresMinutes: number;
}): string {
  const actionLabel =
    params.purpose === "REGISTER"
      ? "verify your new CivicPulse account"
      : "complete your CivicPulse sign-in";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#4f46e5,#6366f1);padding:24px 28px;color:#ffffff;">
              <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">CivicPulse</div>
              <div style="font-size:12px;opacity:0.85;margin-top:2px;">Infrastructure Intelligence &amp; Operations</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px;font-size:15px;">Hello <strong>${params.recipientName.replace(/</g, "&lt;")}</strong>,</p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                Use the one-time verification code below to ${actionLabel}. This code expires in <strong>${params.expiresMinutes} minutes</strong> and can only be used once.
              </p>
              <div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px;">
                <span style="font-family:'SFMono-Regular',Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#312e81;">${params.code}</span>
              </div>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                If you did not request this code, someone may have entered your credentials. Ignore this email and consider updating your password.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;text-align:center;">
              CivicPulse Automated Security Notification · Do not share this code with anyone.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendOtpEmail(params: {
  to: string;
  recipientName: string;
  code: string;
  purpose: "LOGIN" | "REGISTER";
  expiresMinutes: number;
}): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return {
      delivered: false,
      provider: "unconfigured",
      reason: "RESEND_API_KEY is not configured.",
    };
  }

  const from = process.env.EMAIL_FROM || "CivicPulse Security <onboarding@resend.dev>";
  const subject =
    params.purpose === "REGISTER"
      ? "Verify your CivicPulse account — One-Time Code"
      : "Your CivicPulse sign-in verification code";

  const text = `Hello ${params.recipientName},\n\nYour CivicPulse verification code is: ${params.code}\n\nIt expires in ${params.expiresMinutes} minutes and can only be used once.\n\nIf you did not request this, ignore this email.`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject,
        html: buildOtpHtmlTemplate(params),
        text,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error(`Resend email delivery failed (${res.status}): ${errBody.slice(0, 200)}`);
      const isSandboxRestriction = res.status === 403 && errBody.includes("verify a domain");
      return {
        delivered: false,
        provider: "resend-error",
        reason: isSandboxRestriction
          ? "External email delivery requires a verified domain in Resend (EMAIL_FROM)."
          : "Email provider could not deliver the verification code right now.",
      };
    }

    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return {
      delivered: true,
      provider: "resend",
      messageId: data.id,
    };
  } catch (err) {
    return {
      delivered: false,
      provider: "resend-error",
      reason: err instanceof Error ? err.message : "Email request timed out.",
    };
  }
}
