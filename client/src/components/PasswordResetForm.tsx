import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { accountEmail, appPassword } from "@shared/access";
import { AppBrand } from "@/components/AppBrand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccess } from "@/lib/access";
import { apiRequest } from "@/lib/queryClient";

export function PasswordResetForm({ token, initialEmail, onCancel, onComplete }: {
  token: string | null;
  initialEmail: string;
  onCancel: () => void;
  onComplete: () => void;
}) {
  const { submit } = useAccess();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [validation, setValidation] = useState("");
  const reset = useMutation({
    mutationFn: async () => {
      if (token) {
        await submit("password-reset/complete", { token, password });
      } else {
        await apiRequest("POST", "/api/auth/password-reset/request", { email });
      }
    },
    onSuccess: () => { if (token) onComplete(); },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reset.isPending) return;
    if (!token && !accountEmail.safeParse(email).success) {
      setValidation("Geçerli bir e-posta adresi girin.");
      return;
    }
    if (token && !appPassword.safeParse(password).success) {
      setValidation("En az 8 karakterlik bir şifre belirleyin.");
      return;
    }
    if (token && password !== confirmation) {
      setValidation("Şifreler eşleşmiyor.");
      return;
    }
    setValidation("");
    reset.mutate();
  }

  return (
    <Card className="mx-auto w-full max-w-md shadow-sm">
      <CardHeader className="space-y-3">
        <AppBrand />
        <CardTitle>{token ? "Yeni şifre belirle" : "Şifremi unuttum"}</CardTitle>
        <CardDescription>{token ? "Hesabın için yeni bir giriş şifresi seç." : "Hesabındaki e-posta adresini gir."}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={onSubmit} onChange={() => { setValidation(""); reset.reset(); }}>
          {token ? <>
            <div className="space-y-2">
              <Label htmlFor="reset-password">Yeni şifre</Label>
              <Input id="reset-password" required disabled={reset.isPending} type="password" autoComplete="new-password" maxLength={128}
                value={password} onChange={(event) => setPassword(event.currentTarget.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reset-confirmation">Yeni şifreyi tekrar gir</Label>
              <Input id="reset-confirmation" required disabled={reset.isPending} type="password" autoComplete="new-password" maxLength={128}
                value={confirmation} onChange={(event) => setConfirmation(event.currentTarget.value)} />
            </div>
          </> : (
            <div className="space-y-2">
              <Label htmlFor="reset-email">E-posta</Label>
              <Input id="reset-email" required disabled={reset.isPending} type="email" autoComplete="email" autoCapitalize="none" maxLength={254}
                value={email} onChange={(event) => setEmail(event.currentTarget.value)} />
            </div>
          )}
          {(validation || reset.error) && <p role="alert" className="text-sm text-destructive">{validation || reset.error?.message}</p>}
          {!token && reset.isSuccess && <p role="status" className="text-sm">Adres kayıtlıysa sıfırlama bağlantısı e-postayla gönderilir.</p>}
          <Button type="submit" className="w-full" disabled={reset.isPending || (!token && reset.isSuccess)}>
            {reset.isPending ? "Lütfen bekle…" : token ? "Yeni şifreyi kaydet" : "Sıfırlama bağlantısı gönder"}
          </Button>
          <Button type="button" variant="ghost" className="w-full" disabled={reset.isPending} onClick={onCancel}>Vazgeç</Button>
        </form>
      </CardContent>
    </Card>
  );
}
