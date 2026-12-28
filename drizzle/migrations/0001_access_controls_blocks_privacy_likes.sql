-- Helpers live outside the API-exposed schema, so clients cannot call them as RPCs.
CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;
GRANT USAGE ON SCHEMA app_private TO authenticated, service_role;

-- ===== New tables =====
CREATE TABLE public.blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked_idx ON public.blocks (blocked_id, blocker_id);
REVOKE ALL ON public.blocks FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE, INSERT (blocker_id, blocked_id) ON public.blocks TO authenticated;
GRANT ALL ON public.blocks TO service_role;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own blocks" ON public.blocks FOR SELECT TO authenticated USING (blocker_id = (select auth.uid()));
CREATE POLICY "Block as yourself" ON public.blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = (select auth.uid()));
CREATE POLICY "Remove own blocks" ON public.blocks FOR DELETE TO authenticated USING (blocker_id = (select auth.uid()));

CREATE TABLE public.like_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','followers','public')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.like_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.like_settings TO authenticated;
GRANT ALL ON public.like_settings TO service_role;
ALTER TABLE public.like_settings ENABLE ROW LEVEL SECURITY;

-- ===== Helpers: always answer for auth.uid(), never for a caller-supplied viewer =====
CREATE FUNCTION app_private.blocked_peers() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT b.blocked_id FROM public.blocks b WHERE b.blocker_id = (select auth.uid())
  UNION
  SELECT b.blocker_id FROM public.blocks b WHERE b.blocked_id = (select auth.uid());
$$;

CREATE FUNCTION app_private.can_view(owner_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = owner_id AND (select auth.uid()) IS NOT NULL AND (
      p.user_id = (select auth.uid())
      OR (
        NOT EXISTS (SELECT 1 FROM public.blocks b WHERE b.blocker_id = (select auth.uid()) AND b.blocked_id = p.user_id)
        AND NOT EXISTS (SELECT 1 FROM public.blocks b WHERE b.blocker_id = p.user_id AND b.blocked_id = (select auth.uid()))
        AND (NOT p.is_private OR EXISTS (
          SELECT 1 FROM public.follows f
          WHERE f.follower_id = (select auth.uid()) AND f.following_id = p.user_id AND f.status = 'accepted'))
      )
    )
  );
$$;

-- Set form of can_view, evaluated once per query in policies.
CREATE FUNCTION app_private.visible_owner_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.user_id FROM public.profiles p
  WHERE (select auth.uid()) IS NOT NULL AND (
    p.user_id = (select auth.uid())
    OR (
      p.user_id NOT IN (SELECT app_private.blocked_peers())
      AND (NOT p.is_private OR p.user_id IN (
        SELECT f.following_id FROM public.follows f
        WHERE f.follower_id = (select auth.uid()) AND f.status = 'accepted'))
    )
  );
$$;

CREATE FUNCTION app_private.visible_liker_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.user_id FROM public.like_settings s
  WHERE s.user_id IN (SELECT app_private.visible_owner_ids())
    AND (s.visibility = 'public' OR (s.visibility = 'followers' AND s.user_id IN (
      SELECT f.following_id FROM public.follows f
      WHERE f.follower_id = (select auth.uid()) AND f.status = 'accepted')));
$$;

-- Totals only, never who; nothing unless the caller may see the review.
CREATE FUNCTION app_private.review_totals(target uuid)
RETURNS TABLE (like_count integer, helpful_avg numeric, helpful_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (SELECT count(*) FROM public.review_likes l WHERE l.review_id = r.id)::int,
         (SELECT round(avg(x.stars), 1) FROM public.review_ratings x WHERE x.review_id = r.id),
         (SELECT count(*) FROM public.review_ratings x WHERE x.review_id = r.id)::int
  FROM public.reviews r WHERE r.id = target AND app_private.can_view(r.user_id);
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app_private FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app_private TO authenticated, service_role;

CREATE POLICY "Read permitted like settings" ON public.like_settings FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR user_id IN (SELECT app_private.visible_liker_ids()));
CREATE POLICY "Create own like setting" ON public.like_settings FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Change own like setting" ON public.like_settings FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

-- ===== Least-privilege grants =====
REVOKE ALL ON public.profiles, public.films, public.follows, public.user_films, public.film_notes,
  public.reviews, public.review_likes, public.review_ratings, public.review_comments, public.review_feed
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.films, public.review_feed TO authenticated;
GRANT SELECT, DELETE, INSERT (follower_id, following_id), UPDATE (status) ON public.follows TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_films, public.film_notes, public.reviews, public.review_ratings TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.review_likes, public.review_comments TO authenticated;

-- ===== Follows =====
ALTER POLICY "See own follow links" ON public.follows USING (
  (follower_id = (select auth.uid()) OR following_id = (select auth.uid()))
  AND follower_id NOT IN (SELECT app_private.blocked_peers())
  AND following_id NOT IN (SELECT app_private.blocked_peers()));
ALTER POLICY "Follow as yourself" ON public.follows WITH CHECK (
  follower_id = (select auth.uid()) AND following_id NOT IN (SELECT app_private.blocked_peers()));
ALTER POLICY "Approve requests to you" ON public.follows
  USING (following_id = (select auth.uid()) AND follower_id NOT IN (SELECT app_private.blocked_peers()))
  WITH CHECK (following_id = (select auth.uid()) AND status = 'accepted' AND follower_id NOT IN (SELECT app_private.blocked_peers()));

-- ===== Protected content =====
ALTER POLICY "Read films of people you can see" ON public.user_films USING (
  user_id = (select auth.uid()) OR user_id IN (SELECT app_private.visible_owner_ids()));
ALTER POLICY "Read reviews of people you can see" ON public.reviews USING (
  user_id = (select auth.uid()) OR user_id IN (SELECT app_private.visible_owner_ids()));

-- Own rows stay manageable. Review owners still see who commented on or rated their review unless blocked.
ALTER POLICY "Read comments on visible reviews" ON public.review_comments USING (
  user_id = (select auth.uid())
  OR (user_id IN (SELECT app_private.visible_owner_ids()) AND review_id IN (SELECT id FROM public.reviews))
  OR (user_id NOT IN (SELECT app_private.blocked_peers())
      AND review_id IN (SELECT id FROM public.reviews WHERE reviews.user_id = (select auth.uid()))));
ALTER POLICY "Read ratings on visible reviews" ON public.review_ratings USING (
  user_id = (select auth.uid())
  OR (user_id IN (SELECT app_private.visible_owner_ids()) AND review_id IN (SELECT id FROM public.reviews))
  OR (user_id NOT IN (SELECT app_private.blocked_peers())
      AND review_id IN (SELECT id FROM public.reviews WHERE reviews.user_id = (select auth.uid()))));
ALTER POLICY "Change own rating" ON public.review_ratings USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid())
    AND review_id IN (SELECT id FROM public.reviews WHERE reviews.user_id <> (select auth.uid())));
ALTER POLICY "Read likes on visible reviews" ON public.review_likes USING (
  user_id = (select auth.uid())
  OR (user_id IN (SELECT app_private.visible_liker_ids()) AND review_id IN (SELECT id FROM public.reviews)));

-- ===== Feed view: same columns, totals through the guarded helper =====
CREATE OR REPLACE VIEW public.review_feed WITH (security_invoker = true) AS
SELECT r.id, r.user_id, r.film_id, r.rating, r.body, r.contains_spoilers, r.created_at,
  f.title AS film_title, f.year AS film_year, f.poster_url AS film_poster_url,
  p.display_name AS author_name, p.username AS author_username, p.avatar_url AS author_avatar_url,
  coalesce(t.like_count, 0) AS like_count,
  (SELECT count(*) FROM public.review_comments c WHERE c.review_id = r.id)::int AS comment_count,
  t.helpful_avg,
  coalesce(t.helpful_count, 0) AS helpful_count,
  EXISTS (SELECT 1 FROM public.review_likes l WHERE l.review_id = r.id AND l.user_id = auth.uid()) AS liked_by_me,
  (SELECT x.stars FROM public.review_ratings x WHERE x.review_id = r.id AND x.user_id = auth.uid()) AS my_helpful
FROM public.reviews r
JOIN public.films f ON f.id = r.film_id
JOIN public.profiles p ON p.user_id = r.user_id
LEFT JOIN LATERAL app_private.review_totals(r.id) t ON true;

-- ===== Existing functions =====
CREATE OR REPLACE FUNCTION public.set_follow_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT is_private FROM public.profiles WHERE user_id = NEW.following_id) THEN
    NEW.status := 'pending';
  ELSE
    NEW.status := 'accepted';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.accept_pending_on_public() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.is_private AND NOT NEW.is_private THEN
    UPDATE public.follows f SET status = 'accepted'
    WHERE f.following_id = NEW.user_id AND f.status = 'pending'
      AND NOT EXISTS (SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = f.follower_id AND b.blocked_id = f.following_id)
           OR (b.blocker_id = f.following_id AND b.blocked_id = f.follower_id));
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_follow_status(), public.accept_pending_on_public() FROM PUBLIC, anon, authenticated;

-- NULL means "hidden from you", which is different from zero.
CREATE OR REPLACE FUNCTION public.profile_counts(target uuid) RETURNS TABLE (followers integer, following integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH live AS (
    SELECT f.follower_id, f.following_id FROM public.follows f
    WHERE f.status = 'accepted' AND (f.follower_id = target OR f.following_id = target)
      AND NOT EXISTS (SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = f.follower_id AND b.blocked_id = f.following_id)
           OR (b.blocker_id = f.following_id AND b.blocked_id = f.follower_id))
  )
  SELECT CASE WHEN v.ok THEN (SELECT count(*) FROM live WHERE following_id = target)::int END,
         CASE WHEN v.ok THEN (SELECT count(*) FROM live WHERE follower_id = target)::int END
  FROM (SELECT app_private.can_view(target) AS ok) v;
$$;

CREATE OR REPLACE FUNCTION public.suggested_profiles(lim integer DEFAULT 6)
RETURNS TABLE (user_id uuid, username text, display_name text, avatar_url text, bio text, is_private boolean, review_count integer, follower_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.user_id, p.username, p.display_name, p.avatar_url, p.bio, p.is_private,
    CASE WHEN NOT p.is_private THEN (SELECT count(*) FROM public.reviews r WHERE r.user_id = p.user_id)::int END,
    CASE WHEN NOT p.is_private THEN (SELECT count(*) FROM public.follows f WHERE f.following_id = p.user_id AND f.status = 'accepted')::int END
  FROM public.profiles p
  WHERE p.user_id <> (select auth.uid())
    AND p.user_id NOT IN (SELECT app_private.blocked_peers())
    AND NOT EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = (select auth.uid()) AND f.following_id = p.user_id)
  ORDER BY 7 DESC NULLS LAST, 8 DESC NULLS LAST, p.created_at
  LIMIT least(greatest(lim, 1), 30);
$$;

-- ===== Self-check on synthetic rows. The inner block always rolls itself back; a failed rule aborts the migration. =====
DO $test$
DECLARE
  a uuid := gen_random_uuid(); -- private author
  b uuid := gen_random_uuid(); -- follower / liker
  c uuid := gen_random_uuid(); -- outsider
  film uuid := gen_random_uuid(); ra uuid := gen_random_uuid(); rc uuid := gen_random_uuid();
  n int; ok boolean;
BEGIN
  BEGIN
    INSERT INTO public.profiles (user_id, username, display_name, is_private) VALUES
      (a, 'zz_' || left(md5(a::text), 16), 'A', true), (b, 'zz_' || left(md5(b::text), 16), 'B', false), (c, 'zz_' || left(md5(c::text), 16), 'C', false);
    INSERT INTO public.films (id, source, source_id, title) VALUES (film, 'sample', film::text, 'T');
    INSERT INTO public.reviews (id, user_id, film_id, rating, body) VALUES (ra, a, film, 4, 'x'), (rc, c, film, 4, 'x');
    INSERT INTO public.user_films (user_id, film_id, watched) VALUES (a, film, true);
    SET LOCAL ROLE authenticated;

    -- B requests A: pending, sees nothing yet; private counts hidden
    PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    INSERT INTO public.follows (follower_id, following_id) VALUES (b, a);
    ASSERT (SELECT status FROM public.follows WHERE follower_id = b AND following_id = a) = 'pending', 'request pending';
    ASSERT NOT EXISTS (SELECT 1 FROM public.review_feed WHERE id = ra), 'pending sees no review';
    ASSERT NOT EXISTS (SELECT 1 FROM public.user_films WHERE user_id = a), 'pending sees no films';
    ASSERT (SELECT followers IS NULL FROM public.profile_counts(a)), 'private counts hidden';
    ASSERT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = a), 'profile discoverable';
    ok := false; BEGIN INSERT INTO public.review_comments (review_id, user_id, body) VALUES (ra, b, 'x'); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    ASSERT ok, 'pending cannot comment';

    -- A approves; B can see and interact
    PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    UPDATE public.follows SET status = 'accepted' WHERE follower_id = b AND following_id = a;
    ok := false; BEGIN UPDATE public.follows SET follower_id = c WHERE following_id = a; EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    ASSERT ok, 'cannot forge follower';
    PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    ASSERT EXISTS (SELECT 1 FROM public.review_feed WHERE id = ra), 'accepted sees review';
    ASSERT EXISTS (SELECT 1 FROM public.user_films WHERE user_id = a), 'accepted sees films';
    INSERT INTO public.review_likes (review_id, user_id) VALUES (ra, b), (rc, b) ON CONFLICT DO NOTHING;
    INSERT INTO public.review_comments (review_id, user_id, body) VALUES (ra, b, 'x');
    INSERT INTO public.review_ratings (review_id, user_id, stars) VALUES (rc, b, 5);
    ASSERT (SELECT liked_by_me AND like_count = 1 FROM public.review_feed WHERE id = ra), 'own like';

    -- Private liker hidden, total kept
    PERFORM set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
    ASSERT NOT EXISTS (SELECT 1 FROM public.review_likes WHERE user_id = b), 'default private liker';
    ASSERT (SELECT like_count = 1 AND NOT liked_by_me AND helpful_count = 1 FROM public.review_feed WHERE id = rc), 'totals kept';
    ASSERT NOT EXISTS (SELECT 1 FROM public.review_feed WHERE id = ra), 'outsider sees no private review';
    ok := false; BEGIN INSERT INTO public.like_settings (user_id, visibility) VALUES (b, 'public'); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    ASSERT ok, 'cannot set another like mode';

    -- followers, then public
    PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    INSERT INTO public.like_settings (user_id, visibility) VALUES (b, 'followers');
    PERFORM set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
    ASSERT NOT EXISTS (SELECT 1 FROM public.review_likes WHERE user_id = b), 'followers mode hides from non-follower';
    INSERT INTO public.follows (follower_id, following_id) VALUES (c, b);
    ASSERT (SELECT count(*) FROM public.review_likes WHERE user_id = b) = 1, 'follower sees only likes on visible content';
    DELETE FROM public.follows WHERE follower_id = c AND following_id = b;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    INSERT INTO public.like_settings (user_id, visibility) VALUES (b, 'public') ON CONFLICT (user_id) DO UPDATE SET user_id = excluded.user_id, visibility = excluded.visibility;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
    ASSERT (SELECT count(*) FROM public.review_likes WHERE user_id = b) = 1, 'public mode respects content privacy';

    -- A blocks B: both directions closed
    PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    INSERT INTO public.blocks (blocker_id, blocked_id) VALUES (a, b) ON CONFLICT DO NOTHING;
    ASSERT NOT EXISTS (SELECT 1 FROM public.review_comments WHERE user_id = b), 'blocked comment hidden';
    ASSERT NOT EXISTS (SELECT 1 FROM public.review_likes WHERE user_id = b), 'blocked liker hidden';
    ASSERT NOT EXISTS (SELECT 1 FROM public.follows WHERE follower_id = b), 'blocked follow hidden';
    ok := false; BEGIN INSERT INTO public.follows (follower_id, following_id) VALUES (a, b); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    ASSERT ok, 'blocker cannot follow';
    ok := false; BEGIN INSERT INTO public.blocks (blocker_id, blocked_id) VALUES (b, c); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    ASSERT ok, 'cannot block for another';
    PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    ASSERT NOT EXISTS (SELECT 1 FROM public.blocks), 'blocked cannot read block';
    DELETE FROM public.blocks WHERE blocker_id = a; GET DIAGNOSTICS n = ROW_COUNT;
    ASSERT n = 0, 'blocked cannot remove block';
    ASSERT NOT EXISTS (SELECT 1 FROM public.review_feed WHERE id = ra), 'blocked sees no review';
    ASSERT NOT EXISTS (SELECT 1 FROM public.user_films WHERE user_id = a), 'blocked sees no films';
    ASSERT NOT EXISTS (SELECT 1 FROM public.suggested_profiles(30) s WHERE s.user_id = a), 'blocked not suggested';
    ok := false; BEGIN INSERT INTO public.review_comments (review_id, user_id, body) VALUES (ra, b, 'y'); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    ASSERT ok, 'blocked cannot comment';
    DELETE FROM public.review_comments WHERE user_id = b; GET DIAGNOSTICS n = ROW_COUNT;
    ASSERT n = 1, 'own comment still manageable';

    -- Unblock restores the earlier relationship
    PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    DELETE FROM public.blocks WHERE blocker_id = a AND blocked_id = b;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    ASSERT EXISTS (SELECT 1 FROM public.review_feed WHERE id = ra), 'unblock restores access';

    -- Signed-out callers have no access
    SET LOCAL ROLE anon;
    ok := false; BEGIN PERFORM 1 FROM public.profiles; EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    ASSERT ok, 'anon denied';
    RAISE EXCEPTION 'access_self_check_passed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'access_self_check_passed' THEN RAISE; END IF;
  END;
END $test$;
NOTIFY pgrst, 'reload schema';