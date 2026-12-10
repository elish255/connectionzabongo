import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhone, phoneToEmail } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Ingia / Jisajili — MafunzoHub" },
      { name: "description", content: "Ingia au jisajili kwa namba ya simu." },
      { property: "og:title", content: "Ingia / Jisajili — MafunzoHub" },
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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (normalizePhone(phone).length < 10) { toast.error("Weka namba sahihi ya simu"); return; }
    if (password.length < 6) { toast.error("Password iwe na herufi 6 au zaidi"); return; }
    setBusy(true);
    const email = phoneToEmail(phone);
    const { error } = mode === "signup"
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: name.trim(), phone: normalizePhone(phone) } } })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error?.code === "weak_password") { toast.error("Password hii ni rahisi kukisiwa. Chagua nyingine yenye nguvu zaidi."); return; }
    if (error) { toast.error(mode === "signup" ? "Usajili umeshindikana. Huenda namba imeshasajiliwa." : "Namba au password si sahihi"); return; }
    toast.success(mode === "signup" ? "Karibu!" : "Umeingia");
    navigate({ to: "/" });
  };

  return (
    <main className="mx-auto flex max-w-md flex-col px-4 py-12">
      <h1 className="font-display text-3xl font-bold text-foreground">{mode === "login" ? "Ingia" : "Jisajili"}</h1>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-border bg-card p-5">
        {mode === "signup" && (
          <div className="space-y-1.5"><Label htmlFor="name">Majina kamili</Label><Input id="name" required value={name} onChange={(e) => setName(e.target.value)} /></div>
        )}
        <div className="space-y-1.5"><Label htmlFor="phone">Namba ya simu</Label><Input id="phone" type="tel" placeholder="0712 345 678" required value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="pw">Password</Label><Input id="pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <Button type="submit" className="w-full" disabled={busy}>{mode === "login" ? "Ingia" : "Jisajili"}</Button>
      </form>
      <button type="button" className="mt-4 text-sm text-primary" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
        {mode === "login" ? "Huna akaunti? Jisajili" : "Una akaunti? Ingia"}
      </button>
    </main>
  );
}
