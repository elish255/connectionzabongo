import { useQuery } from "@tanstack/react-query";
import { getCurrentUser } from "./auth.functions";

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

export function useAuth() {
  const { data, isPending } = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: () => getCurrentUser(),
    staleTime: 60_000,
  });
  const user = data ?? null;
  return { user, isAdmin: !!user?.isAdmin, ready: !isPending };
}

export const formatTsh = (n: number) => `TSH ${n.toLocaleString("en-US")}`;
