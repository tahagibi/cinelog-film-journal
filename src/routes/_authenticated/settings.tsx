import { FactorSettings } from "@/components/security-controls";
import { AccountExport } from "@/components/account-export";
import { PrivacyLink } from "@/components/privacy-link";
import { AccountSessions } from "@/components/account-sessions";
import { AccountActions } from "@/components/account-actions";
import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { ConsoleLink } from "@/components/community-tools";
import { SyncSetting } from "@/components/device";
import { useServerFn } from "@tanstack/react-start";
import { accountBackup } from "@/lib/text-posts.functions";

import { PictureInput } from "@/components/picture-input";
import { useLibrary } from "@/hooks/use-library";
import { Preferences } from "@/components/inbox";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Page } from "@/components/app-shell";
import { SignOutControl } from "@/components/auth-controls";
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
  const { profile, profileError, userId } = useMe();
  const { t, lang } = useLang();
  const tr = lang === "tr";
  const [section, setSection] = useEntryState<string>(
    "settings.section",
    typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("section") === "help"
      ? "help"
      : "profile",
  );
  const groups: Record<string, string> = tr
    ? {
        profile: "Profil",
        privacy: "Gizlilik",
        appearance: "Dil ve görünüm",
        notifications: "Bildirimler",
        messages: "Mesajlar ve engeller",
        data: "Verilerim",
        account: "Hesap",
        help: "Yardım",
      }
    : {
        profile: "Profile",
        privacy: "Privacy",
        appearance: "Language and display",
        notifications: "Notifications",
        messages: "Messages and blocks",
        data: "My data",
        account: "Account",
        help: "Help",
      };

  return (
    <Page title={t("Settings")}>
      <div className="max-w-2xl space-y-6">
        <ConsoleLink />
        <nav className="flex flex-wrap gap-1 border-b pb-4" aria-label={t("Settings")}>
          {Object.entries(groups).map(([key, title]) => (
            <Button
              key={key}
              size="sm"
              variant={key === section ? "default" : "ghost"}
              aria-pressed={section === key}
              onClick={() => setSection(key)}
            >
              {title}
            </Button>
          ))}
        </nav>
        <h2 className="font-display text-xl font-semibold">{groups[section]}</h2>
        <div hidden={section !== "profile" && section !== "privacy"}>
          {profileError ? (
            <ErrorNote message={t("Could not load your profile.")} />
          ) : profile ? (
            <Editor privacyOnly={section === "privacy"} key={profile.user_id} profile={profile} />
          ) : (
            <CineLoading inline />
          )}
        </div>
        {section === "appearance" && (
          <div className="flex items-center justify-between rounded-xl border border-border bg-card p-5">
            {t("Language")}
            <LangSwitch />
          </div>
        )}

        <Preferences section={section} />
        {section === "data" && (
          <>
            <PrivacyLink area="data" />
            <SyncSetting />
            {userId && <AccountExport key={userId} owner={userId} />}
            <LocalData />
          </>
        )}
        {section === "account" && (
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" asChild>
              <Link to="/account-email">{tr ? "E-postayı değiştir" : "Change email"}</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/password">
                {tr ? "Şifre belirle veya değiştir" : "Set or change password"}
              </Link>
            </Button>
            <SignOutControl>
              <Button variant="ghost">{t("Sign out")}</Button>
            </SignOutControl>
            <PrivacyLink area="account" />
            {userId && <FactorSettings key={userId} userId={userId} username={profile?.username} />}
            {userId && <AccountSessions userId={userId} key={userId} />}
            <AccountActions />
          </div>
        )}
      </div>
    </Page>
  );
}
function Editor({ profile, privacyOnly }: { profile: Profile; privacyOnly: boolean }) {
  const { t, lang } = useLang();
  const tr = lang === "tr";
  const qc = useQueryClient();
  const { prefs, update } = useLibrary();
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [draftCover, setCover] = useState<string>();
  const cover = draftCover ?? prefs.cover;
  const [name, setName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [privacy, setPrivacy] = useState(profile.is_private);
  const valid = privacyOnly || (USERNAME_PATTERN.test(username) && !!name.trim());
  const dirty =
    avatar !== profile.avatar_url ||
    cover !== prefs.cover ||
    name !== profile.display_name ||
    username !== profile.username ||
    bio !== profile.bio ||
    privacy !== profile.is_private;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const save = useMutation({
    mutationFn: () =>
      updateProfile(
        profile.user_id,
        privacyOnly
          ? { is_private: privacy }
          : {
              avatar_url: avatar || null,
              display_name: name.trim(),
              username,
              bio,
            },
      ),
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
      if (!privacyOnly && (cover === prefs.cover || update({ cover }))) setCover(undefined);
      if (!privacyOnly) setName(name.trim());
      toast.success(t("Profile saved"));
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !save.isPending) {
          if (
            privacyOnly &&
            profile.is_private &&
            !privacy &&
            !confirm(
              t(
                "Only approved followers can see your films and reviews. Going public accepts all pending requests.",
              ),
            )
          )
            return;
          save.mutate();
        }
      }}
    >
      <fieldset
        disabled={save.isPending}
        className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-5 text-sm"
      >
        <PrivacyLink area="profile" />
        {!privacyOnly && (
          <>
            {" "}
            <PictureInput cover value={cover} change={setCover} />
            <p className="text-xs text-muted-foreground">
              {tr
                ? "Kapağın, favori filmlerin ve sabitlediğin gönderiler profilinde otomatik görünür. Gizli hesaplarda yalnızca onaylı takipçiler görebilir."
                : "Your cover, favourites and pinned posts appear automatically on your profile. Only approved followers can see them on private accounts."}
            </p>
            <PictureInput name={name} value={avatar} change={setAvatar} />
            <label className="block space-y-2">
              <span>{t("Display name")}</span>
              <Input
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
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
              <Textarea
                rows={4}
                maxLength={280}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
              <span className="text-xs text-muted-foreground">{bio.length}/280</span>
            </label>
          </>
        )}
        {privacyOnly && (
          <div className="flex items-start justify-between gap-4">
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
        )}
        {save.error && <ErrorNote message={t(save.error.message)} />}
        <Button disabled={!valid || save.isPending}>{t("Save changes")}</Button>
      </fieldset>
    </form>
  );
}

function LocalData() {
  const { prefs, update } = useLibrary();
  const { userId } = useMe();
  const tr = useLang().lang === "tr";
  const remote = useServerFn(accountBackup);
  const cloud = useMutation({
    mutationFn: async (action: "read" | "write" | "remove") => {
      const { lists, favorites, saved, pins, goals, rewatches } = prefs;
      const value = JSON.stringify({
        version: 1,
        userId,
        lists,
        favorites,
        saved,
        pins,
        goals,
        rewatches,
      });
      const result = await remote({ data: action === "write" ? { action, value } : { action } });
      if (result && !update(result)) return;
      toast.success(tr ? "İşlem tamamlandı" : "Done");
    },
    onError: () =>
      toast.error(
        tr
          ? "Yedek bulunamadı veya işlem başarısız oldu. Dosya yedeğini kullanabilirsin."
          : "Backup unavailable or action failed. You can still use file backups.",
      ),
  });
  function backup() {
    const { lists, favorites, saved, pins, goals, rewatches } = prefs;
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { version: 1, userId, lists, favorites, saved, pins, goals, rewatches },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "cinelog-" + new Date().toLocaleDateString("sv") + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 text-sm">
      <p>
        {tr
          ? "Bu tarayıcıdaki listelerini, favorilerini, kayıtlarını, sabitlerini, hedeflerini ve tekrar izlemelerini yedekle."
          : "Back up lists, favourites, bookmarks, pins, goals and rewatches stored in this browser."}
      </p>
      <fieldset disabled={!userId || cloud.isPending} className="space-y-2 border-y py-4">
        <legend className="font-semibold">
          {tr ? "Özel hesap yedeği" : "Private account backup"}
        </legend>
        <p className="text-xs text-muted-foreground">
          {tr
            ? "Bu altı kategoriyi diğer cihazına aktarabilirsin. Tek yedek tutulur, otomatik eşitleme yapılmaz. Üst sınır 1,5 MB."
            : "Transfer these six categories to another device. One manual backup, up to 1.5 MB."}
        </p>
        <div className="flex flex-wrap gap-2">
          {(["write", "read", "remove"] as const).map((action, i) => (
            <Button
              key={action}
              variant="outline"
              size="sm"
              onClick={() => {
                const prompt = (
                  tr
                    ? [
                        "Hesap yedeği bu cihazdaki verilerle değiştirilsin mi?",
                        "Bu cihazdaki altı kategori hesap yedeğiyle değiştirilsin mi?",
                        "Hesap yedeği silinsin mi? Bu cihazdaki veriler korunur.",
                      ]
                    : [
                        "Replace the account backup with this device’s data?",
                        "Replace local data in these six categories from the account backup?",
                        "Delete the account backup? Local data will stay.",
                      ]
                )[i];
                if (confirm(prompt)) cloud.mutate(action);
              }}
            >
              {
                (tr
                  ? ["Hesaba yedekle", "Hesaptan yükle", "Yedeği sil"]
                  : ["Back up to account", "Restore from account", "Delete backup"])[i]
              }
            </Button>
          ))}
        </div>
      </fieldset>
      <Button onClick={backup} disabled={!userId}>
        {tr ? "Yedek indir" : "Download backup"}
      </Button>
      <label className="block">
        {tr ? "Yedeği geri yükle" : "Restore backup"}
        <Input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file || !userId) return;
            try {
              if (file.size > 4000000) throw Error();
              const { restore } = await import("@/lib/backup");
              const data = restore(JSON.parse(await file.text()), userId);
              if (
                confirm(
                  tr
                    ? "Bu altı kategorideki yerel veriler yedekle değiştirilsin mi?"
                    : "Replace these six categories with your backup?",
                ) &&
                update(data)
              )
                toast.success(tr ? "Geri yüklendi" : "Restored");
            } catch {
              toast.error(
                tr
                  ? "Bu hesap için geçerli bir yedek seç."
                  : "Choose a valid backup for this account.",
              );
            }
          }}
        />
      </label>
      <Button
        variant="outline"
        disabled={!prefs.history.length && !prefs.recent.length}
        onClick={() => {
          if (
            confirm(
              tr
                ? "Arama ve son görüntüleme geçmişi silinsin mi?"
                : "Clear searches and recently viewed films?",
            )
          )
            update({ history: [], recent: [] });
        }}
      >
        {tr ? "Geçmişi temizle" : "Clear history"}
      </Button>
    </section>
  );
}
