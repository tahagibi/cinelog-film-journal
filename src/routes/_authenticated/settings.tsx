import { PictureInput } from "@/components/picture-input";
import { useLibrary } from "@/hooks/use-library";
import { Preferences } from "@/components/inbox";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Page } from "@/components/app-shell";
import { ManageAccountControl, SignOutControl } from "@/components/auth-controls";
import { ErrorNote } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-me";
import { updateProfile } from "@/lib/api";
import { pageHead } from "@/lib/head";
import { LangSwitch } from "@/components/language";
import { useLang } from "@/lib/i18n";
import type { Profile } from "@/lib/types";
import { USERNAME_PATTERN } from "@/lib/username";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => pageHead("Settings", "CineLog"),
  component: Settings,
});

function Settings() {
  const { profile, profileError } = useMe();
  const { t } = useLang();
  return (
    <Page title={t("Settings")}>
      <div className="max-w-2xl space-y-6">
        {profileError ? (
          <ErrorNote message={t("Could not load your profile.")} />
        ) : profile ? (
          <Editor key={profile.user_id} profile={profile} />
        ) : (
          t("Loading")
        )}
        <div className="flex items-center justify-between rounded-xl border border-border bg-card p-5">
          {t("Language")}
          <LangSwitch />
        </div>
        <Preferences />
        <div className="flex flex-wrap gap-3">
          <ManageAccountControl>
            <Button variant="outline">{t("Manage account")}</Button>
          </ManageAccountControl>
          <SignOutControl>
            <Button variant="ghost">{t("Sign out")}</Button>
          </SignOutControl>
        </div>
      </div>
    </Page>
  );
}
function Editor({ profile }: { profile: Profile }) {
  const { t } = useLang();
  const qc = useQueryClient();
  const { prefs, update } = useLibrary();
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [cover, setCover] = useState(prefs.cover);
  const [name, setName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [privacy, setPrivacy] = useState(profile.is_private);
  const valid = USERNAME_PATTERN.test(username);
  const save = useMutation({
    mutationFn: () =>
      updateProfile(profile.user_id, {
        avatar_url: avatar || null,
        display_name: name.trim(),
        username,
        bio,
        is_private: privacy,
      }),
    onSuccess: async () => {
      await Promise.all(
        [
          "profile",
          "counts",
          "requests",
          "people",
          "suggested",
          "reviews",
          "comments",
          "follows",
        ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      if (cover !== prefs.cover) update({ cover });
      setName(name.trim());
      toast.success(t("Profile saved"));
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && name.trim() && !save.isPending) save.mutate();
      }}
    >
      <fieldset
        disabled={save.isPending}
        className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-5 text-sm"
      >
        <PictureInput cover value={cover} change={setCover} />
        <PictureInput value={avatar} change={setAvatar} />
        <label className="block space-y-2">
          <span>{t("Display name")}</span>
          <Input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block space-y-2">
          <span>{t("Username")}</span>
          <Input
            required
            maxLength={24}
            value={username}
            aria-invalid={!valid}
            autoCapitalize="none"
            onChange={(e) => {
              setUsername(e.target.value.toLowerCase());
              save.reset();
            }}
          />
          <span className={valid ? "text-muted-foreground" : "text-destructive"}>
            {t("Use 3–24 lowercase letters (a–z), digits or underscores.")}
          </span>
        </label>
        <label className="block space-y-2">
          <span>{t("Bio")}</span>
          <Textarea rows={4} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} />
          <span className="text-xs text-muted-foreground">{bio.length}/280</span>
        </label>
        <div className="flex items-start justify-between gap-4 border-t border-border pt-5">
          <label htmlFor="private">
            {t("Private account")}
            <span className="mt-1 block text-muted-foreground">
              {t(
                "Only approved followers can see your films and reviews. Going public accepts all pending requests.",
              )}
            </span>
          </label>
          <Switch id="private" checked={privacy} onCheckedChange={setPrivacy} />
        </div>
        {save.error && <ErrorNote message={t(save.error.message)} />}
        <Button disabled={!valid || !name.trim() || save.isPending}>{t("Save changes")}</Button>
      </fieldset>
    </form>
  );
}
