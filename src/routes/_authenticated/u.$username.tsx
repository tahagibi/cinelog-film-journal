import { CineLoading } from "@/components/cine-loading";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { ProfileView } from "@/components/profile-view";
import { EmptyState, ErrorNote } from "@/components/states";
import { useMe } from "@/hooks/use-me";
import { getProfileByUsername } from "@/lib/api";
import { pageHead } from "@/lib/head";
import { useLang } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/u/$username")({
  head: () => pageHead("Member", "CineLog"),
  component: Member,
});
function Member() {
  const { username } = Route.useParams();
  const { userId } = useMe();
  const { t } = useLang();
  const member = useQuery({
    queryKey: ["profile", "member", username, userId],
    queryFn: () => getProfileByUsername(username),
    enabled: !!userId,
    gcTime: 0,
    refetchInterval: 60000,
  });
  return (
    <Page title={t("Profile")}>
      {member.isError ? (
        <ErrorNote
          message={t("Could not load this profile.")}
          onRetry={() => void member.refetch()}
        />
      ) : member.isPending || !userId ? (
        <CineLoading inline />
      ) : member.data ? (
        <ProfileView profile={member.data} me={userId} />
      ) : (
        <EmptyState title={t("Member not found")} />
      )}
    </Page>
  );
}
