import { useQueryClient } from "@tanstack/react-query";
import { useLang } from "@/lib/i18n";
import {
  ManageAccountButton,
  SignInButton,
  SignOutButton,
  SignUpButton,
} from "@lovable.dev/lovable-auth-js";
import { useRouter } from "@tanstack/react-router";
import { useState, type ComponentProps } from "react";

type AuthChild = NonNullable<ComponentProps<typeof SignOutButton>["children"]>;

import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";

/** Sign in and Create account, opening the hosted pages. */
export function SignInControls() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { t, lang } = useLang();
  const shared = {
    client: lovable.auth,
    callbackURL: "/feed",
    errorCallbackURL: "/",
    locale: lang,
    onSignedIn: () => {
      void router.invalidate();
    },
    onError: (e: { message?: string }) => setError(e.message ?? t("Sign-in did not complete.")),
  };
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <SignUpButton {...shared}>
          <Button size="lg">{t("Create account")}</Button>
        </SignUpButton>
        <SignInButton {...shared}>
          <Button size="lg" variant="outline">
            {t("Sign in")}
          </Button>
        </SignInButton>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SignOutControl({ children }: { children: AuthChild }) {
  const router = useRouter();
  const qc = useQueryClient();
  return (
    <SignOutButton
      client={lovable.auth}
      callbackURL="/"
      onSignedOut={() => {
        qc.clear();
        void router.invalidate();
      }}
    >
      {children}
    </SignOutButton>
  );
}

export function ManageAccountControl({ children }: { children: AuthChild }) {
  const { lang } = useLang();
  return (
    <ManageAccountButton client={lovable.auth} locale={lang}>
      {children}
    </ManageAccountButton>
  );
}
