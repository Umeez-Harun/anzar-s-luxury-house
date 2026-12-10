import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { setConflictListener, setUnauthorizedListener } from "@/lib/api/client";
import { queryKeys, resetSessionData } from "@/lib/api/queries";
import type { MeResponse } from "@/lib/api/types";

/**
 * Handles a 401 the API client could not recover from (token refresh failed): if someone was
 * signed in, clear the signed-in state and send them to the matching sign-in screen. Also reloads
 * the data on screen after a 409 conflict.
 */
export function ApiSessionBridge() {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    setUnauthorizedListener(() => {
      const me = queryClient.getQueryData<MeResponse | null>(queryKeys.me);
      if (!me) return; // a guest hitting a protected call is not a lost session
      void resetSessionData(queryClient, null);
      toast.error("Your session has ended. Please sign in again.");
      const onAdmin = router.state.location.pathname.startsWith("/admin");
      void router.navigate({ to: onAdmin ? "/admin" : "/account" });
    });
    // 409: stock, a duplicate or a state change happened elsewhere; reload what is on screen.
    setConflictListener(() => {
      void queryClient.invalidateQueries();
    });
    return () => {
      setUnauthorizedListener(null);
      setConflictListener(null);
    };
  }, [queryClient, router]);

  return null;
}
