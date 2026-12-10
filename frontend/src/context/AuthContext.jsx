import {createContext, useState, useEffect} from "react";
import {getProfile} from "../services/userService.js";
import {logout} from "../services/authService.js";
import {refreshSession} from "../api/axios.js";
import {clearCsrfTokens} from "../api/csrfStore.js";

export const AuthContext = createContext(null);

// proactive refresh under the 15-minute access-token expiration time
const REFRESH_INTERVAL_MS = 7 * 60 * 1000;
const VISIBILITY_REFRESH_AFTER_MS = 5 * 60 * 1000;
const MIN_REFRESH_GAP_MS = 10 * 1000;
const WAKE_SETTLE_DELAY_MS = 500;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // check if user is logged in on app mount/refresh
  useEffect(() => {
    async function checkAuthStatus() {
      const params = new URLSearchParams(window.location.search);
      const forcedLogout = params.get("forcedLogout") === "true";

      if (forcedLogout) {
        window.history.replaceState({}, "", window.location.pathname);
      }

      try {
        const res = await getProfile();
        setUser(res.data.user);
      } catch (err) {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    checkAuthStatus();
  }, []);

  // handle forced logout from axios
  useEffect(() => {
    const handleForcedLogout = () => {
      setUser(null);
    };

    window.addEventListener("auth:logout", handleForcedLogout);

    return () => {
      window.removeEventListener("auth:logout", handleForcedLogout);
    };
  }, []);

  // handle multiple tabs sync in browser
  useEffect(() => {
    const handleStorageChange = (event) => {
      // if another tab cleared the logout flag or CSRF tokens
      if (event.key === "app_logout_event" && event.newValue) {
        // clean up the item so it doesn't linger
        localStorage.removeItem("app_logout_event");

        setUser(null);
        clearCsrfTokens(false);
        if (window.location.pathname !== "/login") {
          window.location.href = "/login?forcedLogout=true";
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  // refresh via shared helper (never soft-logouts by itself)
  useEffect(() => {
    // only set up background refresh if a user is logged in
    if (!user) return;

    let lastRefreshTime = Date.now();
    let lastAttemptTime = 0;
    let cancelled = false;
    let isRefreshing = false;
    let settleTimer = null;

    const triggerRefresh = async (reason) => {
      const now = Date.now();
      if (cancelled || isRefreshing || now - lastAttemptTime < MIN_REFRESH_GAP_MS) {
        return;
      }

      isRefreshing = true;
      lastAttemptTime = now;

      try {
        await refreshSession({ reason });
        if (!cancelled) {
          lastRefreshTime = Date.now();
        }
      } catch (err) {
        // don't force logout from proactive refresh — user may still have a valid session
        // after a peer tab rotated tokens or the next API call will refresh properly
        console.warn("Proactive refresh skipped or failed:", err);
      } finally {
        isRefreshing = false;
      }
    };

    const scheduleRefreshIfStale = (reason, delayMs = 0) => {
      if (cancelled || document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshTime < VISIBILITY_REFRESH_AFTER_MS) return;

      if (settleTimer) {
        clearTimeout(settleTimer);
      }

      settleTimer = setTimeout(() => {
        settleTimer = null;
        if (!cancelled && document.visibilityState === "visible") {
          triggerRefresh(reason);
        }
      }, delayMs);
    };

    const interval = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        triggerRefresh("interval");
      }
    }, REFRESH_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        scheduleRefreshIfStale("visibility", WAKE_SETTLE_DELAY_MS);
      }
    };

    const handleWindowFocus = () => {
      scheduleRefreshIfStale("focus", WAKE_SETTLE_DELAY_MS);
    };

    const handlePageShow = () => {
      scheduleRefreshIfStale("pageshow", WAKE_SETTLE_DELAY_MS);
    };

    const handleOnline = () => {
      scheduleRefreshIfStale("online", WAKE_SETTLE_DELAY_MS);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("online", handleOnline);

    return () => {
      cancelled = true;
      if (settleTimer) {
        clearTimeout(settleTimer);
      }
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("online", handleOnline);
    };
  }, [user]);

  const loginUser = async () => {
    try {
      const res = await getProfile();
      setUser(res.data.user);
    } catch (err) {
      setUser(null);
    }
  };

  const logoutUser = async () => {
    try {
      await logout();
    } catch (err) {
      console.error("Backend logout failed, clearing local session anyway...", err);
    } finally {
      clearCsrfTokens();
      localStorage.setItem("app_logout_event", Date.now().toString());
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, loginUser, logoutUser }}>
      {children}
    </AuthContext.Provider>
  );
}
