import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { signOut as signOutFn } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const signOut = async () => {
    await signOutFn();
    await qc.cancelQueries();
    qc.clear();
    navigate({ to: "/auth", replace: true });
  };
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold tracking-tight text-foreground">
          <img src="/brand/logo.png" alt="" width={32} height={32} className="h-8 w-8 rounded-md object-cover" />
          <span>
            CONNECTION <span className="text-primary">TZ</span>
          </span>
        </Link>
        <nav className="flex items-center gap-2">
          {isAdmin && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link to="/admin">Admin</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/elly">Ruhusa</Link>
              </Button>
            </>
          )}
          {user ? (
            <Button size="sm" variant="ghost" onClick={signOut}>Toka</Button>
          ) : (
            <Button asChild size="sm"><Link to="/auth">Ingia</Link></Button>
          )}
        </nav>
      </div>
    </header>
  );
}
