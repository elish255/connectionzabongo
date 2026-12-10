import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AUTH_QUERY_KEY } from "@/lib/auth";
import { signIn, signUp } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Ingia / Jisajili — CONNECTION TZ" },
      { name: "description", content: "Ingia au jisajili kwa namba ya simu." },
      { property: "og:title", content: "Ingia / Jisajili — CONNECTION TZ" },
      { property: "og:description", content: "Ingia au jisajili kwa namba ya simu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && password.length < 8) { toast.error("Password iwe na herufi 8 au zaidi"); return; }
    setBusy(true);
    try {
      if (mode === "signup") await signUp({ data: { fullName: name, phone, password } });
      else await signIn({ data: { phone, password } });
      await qc.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      toast.success(mode === "signup" ? "Karibu!" : "Umeingia");
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error && err.message.length < 120 ? err.message : "Imeshindikana. Jaribu tena.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-md flex-col px-4 py-12">
      <h1 className="font-display text-3xl font-bold text-foreground">{mode === "login" ? "Ingia" : "Jisajili"}</h1>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        {mode === "signup" && (
          <div className="flex flex-col gap-1.5"><Label htmlFor="name">Majina kamili</Label><Input id="name" required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        )}
        <div className="flex flex-col gap-1.5"><Label htmlFor="phone">Namba ya simu</Label><Input id="phone" type="tel" placeholder="0712 345 678" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="pw">Password</Label><Input id="pw" type="password" required autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Subiri…" : mode === "login" ? "Ingia" : "Jisajili"}</Button>
      </form>
      <button type="button" className="mt-4 self-start text-sm text-primary" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
        {mode === "login" ? "Huna akaunti? Jisajili" : "Una akaunti? Ingia"}
      </button>
    </main>
  );
}
