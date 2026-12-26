-- ========== PROFILES ==========
CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60),
  avatar_url text,
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 280),
  is_private boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users create own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

-- ========== FILMS (shared catalogue, written only by server code) ==========
CREATE TABLE public.films (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('tmdb','sample')),
  source_id text NOT NULL,
  title text NOT NULL,
  year integer,
  poster_url text,
  overview text NOT NULL DEFAULT '',
  runtime integer,
  genres text[] NOT NULL DEFAULT '{}',
  directors text[] NOT NULL DEFAULT '{}',
  director_ids integer[] NOT NULL DEFAULT '{}',
  cast_names text[] NOT NULL DEFAULT '{}',
  cast_ids integer[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_id)
);
CREATE INDEX films_title_idx ON public.films (lower(title));
GRANT SELECT ON public.films TO authenticated;
GRANT ALL ON public.films TO service_role;
ALTER TABLE public.films ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can read films" ON public.films FOR SELECT TO authenticated USING (true);

-- ========== FOLLOWS ==========
CREATE TABLE public.follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending','accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX follows_following_idx ON public.follows (following_id, status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.follows TO authenticated;
GRANT ALL ON public.follows TO service_role;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own follow links" ON public.follows FOR SELECT TO authenticated
  USING (follower_id = (select auth.uid()) OR following_id = (select auth.uid()));
CREATE POLICY "Follow as yourself" ON public.follows FOR INSERT TO authenticated
  WITH CHECK (follower_id = (select auth.uid()));
CREATE POLICY "Approve requests to you" ON public.follows FOR UPDATE TO authenticated
  USING (following_id = (select auth.uid())) WITH CHECK (following_id = (select auth.uid()) AND status = 'accepted');
CREATE POLICY "Remove own follow links" ON public.follows FOR DELETE TO authenticated
  USING (follower_id = (select auth.uid()) OR following_id = (select auth.uid()));

-- A follow of a private profile always starts as a request, whatever the client sends.
CREATE FUNCTION public.set_follow_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT is_private FROM public.profiles WHERE user_id = NEW.following_id) THEN
    NEW.status := 'pending';
  ELSE
    NEW.status := 'accepted';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER follows_set_status BEFORE INSERT ON public.follows FOR EACH ROW EXECUTE FUNCTION public.set_follow_status();

-- Going public approves every waiting request.
CREATE FUNCTION public.accept_pending_on_public() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.is_private AND NOT NEW.is_private THEN
    UPDATE public.follows SET status = 'accepted' WHERE following_id = NEW.user_id AND status = 'pending';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_accept_pending AFTER UPDATE OF is_private ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.accept_pending_on_public();

-- ========== USER FILMS (vault + watchlist) ==========
CREATE TABLE public.user_films (
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  film_id uuid NOT NULL REFERENCES public.films(id) ON DELETE CASCADE,
  watched boolean NOT NULL DEFAULT false,
  watched_on date,
  rating numeric(2,1) CHECK (rating IS NULL OR (rating BETWEEN 0.5 AND 5 AND rating * 2 = floor(rating * 2))),
  on_watchlist boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, film_id)
);
CREATE INDEX user_films_watched_idx ON public.user_films (user_id, watched_on DESC);
CREATE INDEX user_films_film_idx ON public.user_films (film_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_films TO authenticated;
GRANT ALL ON public.user_films TO service_role;
ALTER TABLE public.user_films ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read films of people you can see" ON public.user_films FOR SELECT TO authenticated USING (
  user_id = (select auth.uid())
  OR user_id IN (SELECT p.user_id FROM public.profiles p WHERE NOT p.is_private)
  OR user_id IN (SELECT f.following_id FROM public.follows f WHERE f.follower_id = (select auth.uid()) AND f.status = 'accepted')
);
CREATE POLICY "Add to own vault" ON public.user_films FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Change own vault" ON public.user_films FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Remove from own vault" ON public.user_films FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- ========== PRIVATE NOTES (owner only, always) ==========
CREATE TABLE public.film_notes (
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  film_id uuid NOT NULL REFERENCES public.films(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) <= 10000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, film_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.film_notes TO authenticated;
GRANT ALL ON public.film_notes TO service_role;
ALTER TABLE public.film_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own notes" ON public.film_notes FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Write own notes" ON public.film_notes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Edit own notes" ON public.film_notes FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Delete own notes" ON public.film_notes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- ========== REVIEWS ==========
CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  film_id uuid NOT NULL REFERENCES public.films(id) ON DELETE CASCADE,
  rating numeric(2,1) NOT NULL CHECK (rating BETWEEN 0.5 AND 5 AND rating * 2 = floor(rating * 2)),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  contains_spoilers boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, film_id)
);
CREATE INDEX reviews_created_idx ON public.reviews (created_at DESC, id);
CREATE INDEX reviews_user_idx ON public.reviews (user_id, created_at DESC);
CREATE INDEX reviews_film_idx ON public.reviews (film_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read reviews of people you can see" ON public.reviews FOR SELECT TO authenticated USING (
  user_id = (select auth.uid())
  OR user_id IN (SELECT p.user_id FROM public.profiles p WHERE NOT p.is_private)
  OR user_id IN (SELECT f.following_id FROM public.follows f WHERE f.follower_id = (select auth.uid()) AND f.status = 'accepted')
);
CREATE POLICY "Post own reviews" ON public.reviews FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Edit own reviews" ON public.reviews FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Delete own reviews" ON public.reviews FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- ========== LIKES ==========
CREATE TABLE public.review_likes (
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, user_id)
);
CREATE INDEX review_likes_user_idx ON public.review_likes (user_id);
GRANT SELECT, INSERT, DELETE ON public.review_likes TO authenticated;
GRANT ALL ON public.review_likes TO service_role;
ALTER TABLE public.review_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read likes on visible reviews" ON public.review_likes FOR SELECT TO authenticated USING (review_id IN (SELECT id FROM public.reviews));
CREATE POLICY "Like visible reviews" ON public.review_likes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND review_id IN (SELECT id FROM public.reviews));
CREATE POLICY "Remove own like" ON public.review_likes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- ========== HELPFUL RATINGS (1-5 stars on a review, not on your own) ==========
CREATE TABLE public.review_ratings (
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, user_id)
);
CREATE INDEX review_ratings_user_idx ON public.review_ratings (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.review_ratings TO authenticated;
GRANT ALL ON public.review_ratings TO service_role;
ALTER TABLE public.review_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read ratings on visible reviews" ON public.review_ratings FOR SELECT TO authenticated USING (review_id IN (SELECT id FROM public.reviews));
CREATE POLICY "Rate other people's reviews" ON public.review_ratings FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND review_id IN (SELECT id FROM public.reviews WHERE user_id <> (select auth.uid())));
CREATE POLICY "Change own rating" ON public.review_ratings FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Remove own rating" ON public.review_ratings FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- ========== COMMENTS ==========
CREATE TABLE public.review_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX review_comments_review_idx ON public.review_comments (review_id, created_at);
CREATE INDEX review_comments_user_idx ON public.review_comments (user_id);
GRANT SELECT, INSERT, DELETE ON public.review_comments TO authenticated;
GRANT ALL ON public.review_comments TO service_role;
ALTER TABLE public.review_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read comments on visible reviews" ON public.review_comments FOR SELECT TO authenticated USING (review_id IN (SELECT id FROM public.reviews));
CREATE POLICY "Comment on visible reviews" ON public.review_comments FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND review_id IN (SELECT id FROM public.reviews));
CREATE POLICY "Delete own comments" ON public.review_comments FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- ========== FEED VIEW (runs with the reader's own access) ==========
CREATE VIEW public.review_feed WITH (security_invoker = true) AS
SELECT r.id, r.user_id, r.film_id, r.rating, r.body, r.contains_spoilers, r.created_at,
  f.title AS film_title, f.year AS film_year, f.poster_url AS film_poster_url,
  p.display_name AS author_name, p.username AS author_username, p.avatar_url AS author_avatar_url,
  (SELECT count(*) FROM public.review_likes l WHERE l.review_id = r.id)::int AS like_count,
  (SELECT count(*) FROM public.review_comments c WHERE c.review_id = r.id)::int AS comment_count,
  (SELECT round(avg(x.stars), 1) FROM public.review_ratings x WHERE x.review_id = r.id) AS helpful_avg,
  (SELECT count(*) FROM public.review_ratings x WHERE x.review_id = r.id)::int AS helpful_count,
  EXISTS (SELECT 1 FROM public.review_likes l WHERE l.review_id = r.id AND l.user_id = auth.uid()) AS liked_by_me,
  (SELECT x.stars FROM public.review_ratings x WHERE x.review_id = r.id AND x.user_id = auth.uid()) AS my_helpful
FROM public.reviews r
JOIN public.films f ON f.id = r.film_id
JOIN public.profiles p ON p.user_id = r.user_id;
GRANT SELECT ON public.review_feed TO authenticated;
GRANT SELECT ON public.review_feed TO service_role;

-- ========== FUNCTIONS ==========
CREATE FUNCTION public.film_stats(p_year integer DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH w AS (
    SELECT uf.rating, coalesce(uf.watched_on, uf.created_at::date) AS d, f.genres
    FROM user_films uf JOIN films f ON f.id = uf.film_id
    WHERE uf.user_id = (select auth.uid()) AND uf.watched
      AND (p_year IS NULL OR extract(year FROM coalesce(uf.watched_on, uf.created_at::date))::int = p_year)
  )
  SELECT jsonb_build_object(
    'watched', (SELECT count(*) FROM w),
    'avg_rating', (SELECT round(avg(rating), 1) FROM w WHERE rating IS NOT NULL),
    'genres', coalesce((SELECT jsonb_agg(jsonb_build_object('genre', g, 'count', c) ORDER BY c DESC, g)
        FROM (SELECT g, count(*) c FROM w, unnest(w.genres) g GROUP BY g ORDER BY c DESC, g LIMIT 8) t), '[]'::jsonb),
    'per_year', coalesce((SELECT jsonb_agg(jsonb_build_object('year', y, 'count', c) ORDER BY y)
        FROM (SELECT extract(year FROM d)::int y, count(*) c FROM w GROUP BY 1) t), '[]'::jsonb),
    'ratings', coalesce((SELECT jsonb_agg(jsonb_build_object('rating', rating, 'count', c) ORDER BY rating)
        FROM (SELECT rating, count(*) c FROM w WHERE rating IS NOT NULL GROUP BY rating) t), '[]'::jsonb)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.film_stats(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.film_stats(integer) TO authenticated, service_role;

CREATE FUNCTION public.profile_counts(target uuid) RETURNS TABLE (followers integer, following integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM follows WHERE following_id = target AND status = 'accepted')::int,
    (SELECT count(*) FROM follows WHERE follower_id = target AND status = 'accepted')::int;
$$;
REVOKE EXECUTE ON FUNCTION public.profile_counts(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.profile_counts(uuid) TO authenticated, service_role;

CREATE FUNCTION public.suggested_profiles(lim integer DEFAULT 6)
RETURNS TABLE (user_id uuid, username text, display_name text, avatar_url text, bio text, is_private boolean, review_count integer, follower_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.username, p.display_name, p.avatar_url, p.bio, p.is_private,
    (SELECT count(*) FROM reviews r WHERE r.user_id = p.user_id)::int AS review_count,
    (SELECT count(*) FROM follows f WHERE f.following_id = p.user_id AND f.status = 'accepted')::int AS follower_count
  FROM profiles p
  WHERE p.user_id <> auth.uid()
    AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = auth.uid() AND f.following_id = p.user_id)
  ORDER BY 7 DESC, 8 DESC, p.created_at
  LIMIT least(greatest(lim, 1), 30);
$$;
REVOKE EXECUTE ON FUNCTION public.suggested_profiles(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.suggested_profiles(integer) TO authenticated, service_role;

-- ========== SAMPLE CATALOGUE AND SAMPLE MEMBERS ==========
INSERT INTO public.films (id, source, source_id, title, year, poster_url, overview, runtime, genres, directors, cast_names) VALUES
('f0000000-0000-4000-8000-000000000001','sample','long-shadow','The Long Shadow',2024,'/__l5e/assets-v1/4078b267-829f-48a3-9143-8f4dc2b274ea/cinelog-long-shadow.jpg','A night-court stenographer notices the same man in the back row of every trial she records, and starts following him home.',118,'{Thriller,Mystery}','{Ilse Varga}','{Dae Okonkwo,Mirela Sand,Tobias Reyes}'),
('f0000000-0000-4000-8000-000000000002','sample','velvet-hour','Velvet Hour',2023,'/__l5e/assets-v1/764bfdf1-c14c-4d4c-8931-f9f7f1dc80fc/cinelog-velvet-hour.jpg','Over one last closing shift, a jazz-club singer and the pianist she never forgave decide what to do with the hour they have left.',104,'{Drama,Romance}','{Camille Aubert}','{Mirela Sand,Jun Takeda}'),
('f0000000-0000-4000-8000-000000000003','sample','crosswalk','Crosswalk',2022,'/__l5e/assets-v1/b469b08a-3cc1-4974-9e65-d00a687b372e/cinelog-crosswalk.jpg','Three strangers cross the same intersection at the moment of a hit-and-run. Each of them saw a different driver.',109,'{Thriller,Crime}','{Ilse Varga}','{Tobias Reyes,Anneke Bos}'),
('f0000000-0000-4000-8000-000000000004','sample','red-silence','Red Silence',2023,'/__l5e/assets-v1/18d4499b-f3e1-4024-8b31-8d4ae9cf1d33/cinelog-red-silence.jpg','A sound engineer restoring a lost opera recording hears a voice on the tape that answers when she speaks.',97,'{Thriller,Horror}','{Marek Dvorak}','{Saoirse Vale,Dae Okonkwo}'),
('f0000000-0000-4000-8000-000000000005','sample','low-tide','Low Tide',2021,'/__l5e/assets-v1/5c18c9d9-6b1a-426f-87ac-ee29ef6bdd41/cinelog-low-tide.jpg','A lighthouse keeper''s daughter returns to sell the family house and finds her father still keeping the log.',112,'{Drama}','{Camille Aubert}','{Anneke Bos,Elias Moreau}'),
('f0000000-0000-4000-8000-000000000006','sample','avenue-of-elms','Avenue of Elms',2020,'/__l5e/assets-v1/78c6949a-21c2-4e78-a20b-f301e609eee4/cinelog-avenue-elms.jpg','A retired postman walks his old route one last time, delivering letters that were never sent.',101,'{Drama,Mystery}','{Hana Ishikawa}','{Elias Moreau,Jun Takeda}'),
('f0000000-0000-4000-8000-000000000007','sample','monochrome','Monochrome',2019,'/__l5e/assets-v1/f006bb56-3a65-4a18-a305-bba0a5fa0c32/cinelog-monochrome.jpg','A portrait photographer losing her colour vision takes one final commission from a client who refuses to be seen.',95,'{Drama,Thriller}','{Ilse Varga}','{Saoirse Vale}'),
('f0000000-0000-4000-8000-000000000008','sample','night-shift','Night Shift',2022,'/__l5e/assets-v1/558d28d6-99c3-484d-b0c6-c9be810a29aa/cinelog-night-shift.jpg','A locksmith on the graveyard shift is called to the same apartment door three nights running, by three different tenants.',106,'{Crime,Thriller}','{Marek Dvorak}','{Tobias Reyes,Leila Haddad}'),
('f0000000-0000-4000-8000-000000000009','sample','glass-room','Glass Room',2024,'/__l5e/assets-v1/6ae5f6fd-dc34-4428-ba6a-cdc93a9da97d/cinelog-glass-room.jpg','An interpreter at a closed-door negotiation realises both sides are being fed the same lie, and she is the one translating it.',121,'{Mystery,Thriller}','{Hana Ishikawa}','{Mirela Sand,Leila Haddad}'),
('f0000000-0000-4000-8000-000000000010','sample','lantern-street','Lantern Street',2018,'/__l5e/assets-v1/303508d5-31c1-4fc7-ad11-0c2a99b4a546/cinelog-lantern-street.jpg','A night-market cook and the food critic who once ruined him share one table, one pot and a long-overdue apology.',99,'{Drama,Romance}','{Camille Aubert}','{Jun Takeda,Leila Haddad}');

INSERT INTO public.profiles (user_id, username, display_name, avatar_url, bio, created_at) VALUES
('a0000000-0000-4000-8000-000000000001','noor','Noor Adeyemi','/__l5e/assets-v1/18736a58-fb7d-4d67-a2bf-38029217960b/cinelog-avatar-noor.jpg','Thrillers, corridors, anything lit by a single lamp.', now() - interval '40 days'),
('a0000000-0000-4000-8000-000000000002','theo','Theo Marchetti','/__l5e/assets-v1/ea5a39fd-6829-4b6f-b459-26923fbfe22b/cinelog-avatar-theo.jpg','Hard to please. Easy to argue with.', now() - interval '39 days'),
('a0000000-0000-4000-8000-000000000003','ines','Ines Kowalczyk',NULL,'Slow cinema and long walks home after.', now() - interval '38 days'),
('a0000000-0000-4000-8000-000000000004','samir','Samir Halabi',NULL,'Night screenings only.', now() - interval '37 days');

INSERT INTO public.follows (follower_id, following_id) VALUES
('a0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001'),
('a0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001'),
('a0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001'),
('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002'),
('a0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000002'),
('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003');

INSERT INTO public.user_films (user_id, film_id, watched, watched_on, rating) VALUES
('a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001',true,current_date - 2,5),
('a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000009',true,current_date - 9,4.5),
('a0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000004',true,current_date - 3,3),
('a0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000008',true,current_date - 11,4),
('a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000002',true,current_date - 5,4),
('a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000005',true,current_date - 14,3.5),
('a0000000-0000-4000-8000-000000000004','f0000000-0000-4000-8000-000000000003',true,current_date - 6,4.5),
('a0000000-0000-4000-8000-000000000004','f0000000-0000-4000-8000-000000000007',true,current_date - 16,4);

INSERT INTO public.reviews (id, user_id, film_id, rating, body, contains_spoilers, created_at) VALUES
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001',5,'Every frame is lit like a confession. The final corridor sequence held the whole theatre''s breath — I haven''t stopped thinking about it.',false, now() - interval '2 days'),
('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000004',3,'Gorgeous to look at, hollow to sit through. The score does the heavy lifting the script refuses to.',false, now() - interval '3 days'),
('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000002',4,'The pianist was never going to stay, and the film knows it from the first chord. That empty stool in the last shot undid me.',true, now() - interval '5 days'),
('b0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000004','f0000000-0000-4000-8000-000000000003',4.5,'Three witnesses, three versions, and the camera never tells you which one to trust. Tight, mean and over in a blink.',false, now() - interval '6 days'),
('b0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000009',4.5,'A thriller built entirely out of pauses. Watch the interpreter''s hands, not her face.',false, now() - interval '9 days'),
('b0000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000008',4,'Scrappy and funny until it suddenly isn''t. The third door is the one that stays with you.',false, now() - interval '11 days'),
('b0000000-0000-4000-8000-000000000007','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000005',3.5,'Patient to a fault, but the tide-table scene is as good as anything this year.',false, now() - interval '14 days'),
('b0000000-0000-4000-8000-000000000008','a0000000-0000-4000-8000-000000000004','f0000000-0000-4000-8000-000000000007',4,'A film about looking that actually makes you look harder. Ninety-five minutes, not one wasted.',false, now() - interval '16 days');

INSERT INTO public.review_likes (review_id, user_id) VALUES
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002'),
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003'),
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004'),
('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001'),
('b0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001'),
('b0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000003'),
('b0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000004');

INSERT INTO public.review_ratings (review_id, user_id, stars) VALUES
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002',5),
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003',4),
('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001',3),
('b0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001',5);

INSERT INTO public.review_comments (review_id, user_id, body, created_at) VALUES
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002','The corridor shot is one take, right? I counted no cuts.', now() - interval '40 hours'),
('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004','Seeing it again on Friday because of this.', now() - interval '30 hours'),
('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','Harsh but fair. The score deserved a better film.', now() - interval '60 hours');