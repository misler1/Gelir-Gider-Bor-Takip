export function passwordResetMailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.PASSWORD_RESET_FROM?.trim();
  const base = process.env.PASSWORD_RESET_BASE_URL?.trim();
  if (!apiKey || !from || !base) return;
  try {
    const url = new URL(base);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (!url.username && !url.password && (url.protocol === "https:" || (local && url.protocol === "http:"))) {
      return { apiKey, from, url };
    }
  } catch {
    return;
  }
}

export async function sendPasswordReset(
  { apiKey, from, url }: NonNullable<ReturnType<typeof passwordResetMailConfig>>,
  email: string,
  token: string,
) {
  url.hash = `sifre-yenile=${token}`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Uz Finans şifre sıfırlama",
      text: `Yeni şifre belirlemek için bu bağlantıyı aç: ${url.href}\n\nBağlantı tek kullanımlıktır ve 30 dakika geçerlidir. Bu isteği siz göndermediyseniz e-postayı yok sayabilirsiniz.`,
    }),
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Şifre sıfırlama e-postası gönderilemedi.");
}
