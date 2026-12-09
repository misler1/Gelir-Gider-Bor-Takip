import { fetchApp } from "@/lib/queryClient";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Wallet, FilePlus2 } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recordRowHeight } from "@/components/ui/table";
import { readScenarioResponse, scenariosPath, type Scenario } from "@/lib/scenario";

const startOptions = [
  { value: "copy", title: "Mevcut hesapla başla", description: "Gelirleri, giderleri ve banka borçlarını kopyala.", icon: Wallet },
  { value: "empty", title: "Sıfırdan başla", description: "Sıfır bakiyeyle ve boş hesapla başla.", icon: FilePlus2 },
] as const;

export default function Scenarios() {
  const [start, setStart] = useState<Scenario["start"]>();
  const [name, setName] = useState("");
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { data: scenarios = [], isPending, error, refetch } = useQuery({
    queryKey: [scenariosPath],
    queryFn: async () => readScenarioResponse<Scenario[]>(await fetchApp(scenariosPath), "Senaryolar yüklenemedi."),
  });
  const create = useMutation({
    mutationFn: async (input: Pick<Scenario, "name" | "start">): Promise<Scenario> => {
      const response = await fetchApp(scenariosPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      return readScenarioResponse<Scenario>(response, "Senaryo oluşturulamadı.");
    },
    onSuccess: (scenario) => {
      queryClient.setQueryData([`${scenariosPath}/${scenario.id}`], scenario);
      void queryClient.invalidateQueries({ queryKey: [scenariosPath] });
      navigate(`/scenarios/${scenario.id}/wallet`);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (start && name.trim() && !create.isPending) create.mutate({ start, name: name.trim() });
  }

  return (
    <Layout>
      <h1 className="text-3xl font-bold">Senaryolar</h1>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <form onSubmit={submit} className="space-y-5 rounded-xl border bg-card p-5">
          <fieldset className="space-y-3" disabled={create.isPending}>
            <legend className="mb-3 text-lg font-semibold">Yeni senaryo</legend>
            {startOptions.map(({ value, title, description, icon: Icon }) => (
              <label key={value} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-muted/50 has-[:checked]:border-primary has-[:checked]:bg-muted">
                <input
                  type="radio" name="scenario-start" value={value} checked={start === value}
                  onChange={() => { setStart(value); create.reset(); }}
                  className="accent-primary"
                />
                <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{description}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {start && (
            <div className="space-y-3">
              <Label htmlFor="scenario-name">Senaryo adı</Label>
              <Input
                id="scenario-name" value={name} maxLength={120} required disabled={create.isPending}
                onChange={(event) => { setName(event.currentTarget.value); create.reset(); }}
              />
              {create.isError && <p role="alert" className="text-sm text-destructive">{create.error.message}</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={create.isPending} onClick={() => {
                  setStart(undefined);
                  setName("");
                  create.reset();
                }}>Vazgeç</Button>
                <Button type="submit" disabled={!name.trim() || create.isPending}>
                  {create.isPending ? "Oluşturuluyor…" : "Senaryoyu oluştur"}
                </Button>
              </div>
            </div>
          )}
        </form>

        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-4 text-lg font-semibold">Kayıtlı senaryolar</h2>
          {isPending && <p role="status" className="text-sm text-muted-foreground">Senaryolar yükleniyor…</p>}
          {error && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">{error.message}</p>
              <Button variant="outline" onClick={() => void refetch()}>Tekrar dene</Button>
            </div>
          )}
          {!isPending && !error && scenarios.length === 0 && (
            <p className="text-sm text-muted-foreground">Henüz kayıtlı senaryo yok.</p>
          )}
          <ul className="divide-y">
            {scenarios.map((scenario) => (
              <li key={scenario.id} className={recordRowHeight}>
                <Link href={`/scenarios/${scenario.id}/wallet`}
                  className="flex h-full items-center justify-between gap-3 rounded-md px-3 hover:bg-muted">
                  <span className="min-w-0 truncate font-medium" title={scenario.name}>{scenario.name}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Layout>
  );
}
