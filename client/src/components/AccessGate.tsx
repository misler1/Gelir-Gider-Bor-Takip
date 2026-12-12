import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LockKeyhole } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { AppBrand } from "@/components/AppBrand";
import { PasswordResetForm } from "@/components/PasswordResetForm";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccess } from "@/lib/access";
import { accountEmail, appPassword, scenarioPin } from "@shared/access";

function AccessForm({ setup = false, scenarios = false, previousPassword = false, onForgot, notice }: {
  setup?: boolean; scenarios?: boolean; previousPassword?: boolean; onForgot?: (email: string) => void; notice?: string;
}) {
  const { submit } = useAccess();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const creating = setup || register;
  const action = useMutation({
    mutationFn: () => scenarios ? submit("scenarios/unlock", { pin })
      : setup ? submit("setup", { email, password, pin, currentPassword: previousPassword ? currentPassword : undefined })
      : register ? submit("register", { email, password, pin }) : submit("login", { email, password }),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action.isPending) return;
    if (!scenarios && !accountEmail.safeParse(email).success) {
      setMessage("Geçerli bir e-posta adresi girin.");
      return;
    }
    if (!scenarios && !appPassword.safeParse(password).success) {
      setMessage(creating ? "En az 8 karakterlik bir şifre belirleyin." : "Şifrenizi kontrol edin.");
      return;
    }
    if (creating && password !== confirmation) {
      setMessage("Şifreler eşleşmiyor.");
      return;
    }
    if ((creating || scenarios) && !scenarioPin.safeParse(pin).success) {
      setMessage("PIN 4–6 rakam olmalı.");
      return;
    }
    setMessage("");
    action.mutate(undefined, { onError: (error) => setMessage(error.message) });
  }

  return (
    <Card className="mx-auto w-full max-w-md shadow-sm">
      <CardHeader className="space-y-3">
        {scenarios ? <LockKeyhole className="size-6 text-primary" aria-hidden="true" /> : <AppBrand />}
        <CardTitle>{scenarios ? "Senaryolar kilitli" : setup ? "İlk hesabı oluştur" : register ? "Hesap oluştur" : "Uz Finans’a giriş"}</CardTitle>
        {(scenarios || creating) && <CardDescription>
          {scenarios ? "Senaryoları açmak için PIN’ini gir."
            : setup ? "Bu bilgisayardaki mevcut kayıtlar ilk hesaba bağlanır."
            : "Giriş yapmak için e-postanı ve senaryolar için kendi PIN’ini belirle."}
        </CardDescription>}
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit}>
          {!scenarios && (
            <div className="space-y-2">
              <Label htmlFor="access-email">E-posta</Label>
              <Input id="access-email" name="email" type="email" autoComplete="username" autoCapitalize="none" maxLength={254} required
                value={email} onChange={(event) => setEmail(event.currentTarget.value)} />
            </div>
          )}
          {setup && previousPassword && (
            <div className="space-y-2">
              <Label htmlFor="access-current-password">Önceki Uz Finans şifresi</Label>
              <Input id="access-current-password" type="password" autoComplete="current-password" maxLength={128} required
                value={currentPassword} onChange={(event) => setCurrentPassword(event.currentTarget.value)} />
            </div>
          )}
          {!scenarios && (
            <div className="space-y-2">
              <Label htmlFor="access-password">Giriş şifresi</Label>
              <Input id="access-password" name="password" type="password" autoComplete={creating ? "new-password" : "current-password"}
                placeholder={creating ? "En az 8 karakter" : undefined} maxLength={128} required
                value={password} onChange={(event) => setPassword(event.currentTarget.value)} />
            </div>
          )}
          {creating && (
            <div className="space-y-2">
              <Label htmlFor="access-confirmation">Giriş şifresini tekrar gir</Label>
              <Input id="access-confirmation" type="password" autoComplete="new-password" maxLength={128} required
                value={confirmation} onChange={(event) => setConfirmation(event.currentTarget.value)} />
            </div>
          )}
          {(creating || scenarios) && (
            <div className="space-y-2">
              <Label htmlFor="access-pin">Senaryo PIN’i</Label>
              <Input id="access-pin" type="password" inputMode="numeric" autoComplete={creating ? "new-password" : "off"}
                placeholder="4–6 rakam" maxLength={6} required
                value={pin} onChange={(event) => setPin(event.currentTarget.value.replace(/\D/g, ""))} />
            </div>
          )}
          {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
          {!register && notice && <p role="status" className="text-sm">{notice}</p>}
          <Button type="submit" className="w-full" disabled={action.isPending}>
            {action.isPending ? "Lütfen bekle…" : scenarios ? "Senaryoları aç" : setup ? "Kurulumu tamamla" : register ? "Kaydol" : "Giriş yap"}
          </Button>
          {onForgot && !register && (
            <Button type="button" variant="ghost" className="w-full text-primary underline-offset-4 hover:underline" disabled={action.isPending} onClick={() => onForgot(email)}>
              Şifremi unuttum
            </Button>
          )}
          {!setup && !scenarios && (
            <Button type="button" variant="ghost" className="w-full" disabled={action.isPending} onClick={() => {
              setRegister(!register);
              setPassword("");
              setConfirmation("");
              setPin("");
              setMessage("");
            }}>{register ? "Vazgeç" : "Hesap oluştur"}</Button>
          )}
          {scenarios && (
            <Button asChild type="button" variant="ghost" className="w-full">
              <Link href="~/wallet">Vazgeç</Link>
            </Button>
          )}
          {setup && (
            <Button type="button" variant="ghost" className="w-full" disabled={action.isPending} onClick={() => {
              setEmail("");
              setCurrentPassword("");
              setPassword("");
              setConfirmation("");
              setPin("");
              setMessage("");
            }}>Vazgeç</Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function readResetToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get("sifre-yenile") || null;
}

export function LoginGate({ children }: { children: ReactNode }) {
  const { status, loading, failed, refresh } = useAccess();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [resetToken, setResetToken] = useState(readResetToken);
  const [resetEmail, setResetEmail] = useState<string>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    const update = () => setResetToken(readResetToken());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  function closeReset() {
    if (resetToken !== null) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    setResetToken(null);
    setResetEmail(undefined);
  }

  if (resetToken !== null || resetEmail !== undefined) {
    return <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <PasswordResetForm key={resetToken || "request"} token={resetToken} initialEmail={resetEmail ?? ""} onCancel={closeReset}
        onComplete={() => { closeReset(); setNotice("Şifren yenilendi. Yeni şifrenle giriş yapabilirsin."); }} />
    </main>;
  }
  if (status?.sessionUntil && status.sessionUntil > Date.now()) return <div key={status.email}>{children}</div>;
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      {!online ? <p role="status" className="text-center">Çevrimdışısın. Hesabını açmak için internet bağlantısı bekleniyor.</p>
        : loading ? <p role="status">Uz Finans açılıyor…</p>
        : failed ? (
          <div className="space-y-3 text-center">
            <p role="alert">Bağlantı kurulamadı.</p>
            <Button onClick={refresh}>Tekrar dene</Button>
          </div>
        ) : status?.setupRequired && !status.setupAllowed
          ? <p className="max-w-md text-center">İlk kurulumu Uz Finans’ın çalıştığı bilgisayarda <strong>localhost</strong> adresinden yap.</p>
          : <AccessForm key={status?.setupRequired ? "setup" : "login"} setup={status?.setupRequired}
              previousPassword={status?.legacyPasswordRequired} notice={notice}
              onForgot={status?.setupRequired ? undefined : (email) => { setNotice(undefined); setResetEmail(email); }} />}
    </main>
  );
}

export function ScenarioGate({ children }: { children: ReactNode }) {
  const { status } = useAccess();
  if (status?.scenariosUntil && status.scenariosUntil > Date.now()) return children;
  return <Layout><AccessForm scenarios /></Layout>;
}
