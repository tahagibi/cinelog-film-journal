import { CineLoading } from "@/components/cine-loading";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { ProfileView } from "@/components/profile-view";
import { ErrorNote } from "@/components/states";
import { useMe } from "@/hooks/use-me";
import { pageHead } from "@/lib/head";
import { useLang } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => pageHead("Profile", "CineLog"),
  component: MyProfile,
});
function MyProfile() {
  const { t } = useLang();
  const { profile, userId, profileError } = useMe();
  return (
    <Page title={t("Profile")}>
      {profileError ? (
        <ErrorNote message={t("Could not load your profile.")} />
      ) : profile && userId ? (
        <ProfileView profile={profile} me={userId} />
      ) : (
        <CineLoading inline />
      )}
    </Page>
  );
}
