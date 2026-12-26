# CineLog roadmap

Done
- Lovable Cloud database: profiles, shared film catalogue, vault/watchlist, private notes, follows (with requests for private profiles), reviews, likes, helpful ratings, comments, feed view, stats and suggestion functions, access rules
- Sign-in set up (Lovable Auth: email code, Google, Lovable) — not yet wired into pages
- Midnight Premiere tokens and fonts tokens in src/styles.css (Google Fonts link in __root still to add)
- Sample catalogue (10 made-up films with generated posters) and 4 sample members with reviews
- Rule-based recommendation and trending logic with tests; TMDB server helper; film search/ensure/recommendation server functions; browser data layer (src/lib/api.ts)

Open (waits on credits)
- __root: session loading, AuthSessionProvider, fonts, app shell (sidebar, mobile nav), Toaster, head metadata, favicon link
- Landing page with Sign in / Create account, sign-in error state
- Screens: feed (For you tonight, From your circle, right rail), Explore tab, vault, watchlist, discover/search, film detail, review composer, review page with comments, profile + edit + privacy, follow requests, stats
- Sign-in hook that creates the profile on first sign-in (client fallback exists in api.ts)
- Index on film_notes(film_id)
- Compare home feed with the mockup at 1280x832; responsive and accessibility pass
- Ask for TMDB_API_KEY through the secrets form (waits on the user)
