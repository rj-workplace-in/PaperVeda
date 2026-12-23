import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceId } from "./device";
import { tr, type Dict } from "./i18n";
import type { Language } from "./exams";
import { claimDeviceData } from "./state.functions";

const LANG_KEY = "evoluter-lang";
const LANGS: Language[] = ["en", "gu", "hi"];

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  deviceId: string;
  identityKey: string;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  deviceId: "",
  identityKey: "device:",
});

interface LangContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: Dict;
}

const LangContext = createContext<LangContextValue>({
  lang: "en",
  setLang: () => {},
  t: tr("en"),
});

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <LanguageProvider>{children}</LanguageProvider>
    </AuthProvider>
  );
}

function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const deviceId = useMemo(() => getDeviceId(), []);
  const claim = useServerFn(claimDeviceData);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setUser(session?.user ?? null);
      router.invalidate();
      if (event === "SIGNED_IN") {
        // Move this device's anonymous tests and attempts onto the account.
        claim({ data: { deviceId } }).catch(() => {});
        queryClient.clear();
      }
      if (event === "SIGNED_OUT") queryClient.clear();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient, claim, deviceId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      deviceId,
      identityKey: user ? `user:${user.id}` : `device:${deviceId}`,
    }),
    [user, loading, deviceId],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>("en");

  useEffect(() => {
    const saved = window.localStorage.getItem(LANG_KEY);
    if (saved && (LANGS as string[]).includes(saved)) setLangState(saved as Language);
  }, []);

  const setLang = (next: Language) => {
    setLangState(next);
    window.localStorage.setItem(LANG_KEY, next);
  };

  return (
    <LangContext.Provider value={{ lang, setLang, t: tr(lang) }}>
      {children}
    </LangContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

export function useLang(): LangContextValue {
  return useContext(LangContext);
}
