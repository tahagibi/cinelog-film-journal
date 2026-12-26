# CineLog Film Journal

I want to build "CineLog," a movie tracking, personal film vault, social review feed, and recommendation web app (no video streaming/player). Users log in, mark movies as watched, rate them, save private notes, share review posts (with comments and post ratings), and get personalized movie recommendations.

Start building CineLog from the Midnight Premiere home feed and the agreed plan.

## Locked
Visual direction: "Midnight Premiere", which the user picked over a warm editorial zine look and a minimal light look. The attached screen file is the home feed the user approved, drawn for desktop at 1280×832.
- Tokens: ink background #0E0E12, panel #16161C, line #26262E, velvet red accent #C8102E, gold stars #E8B04A, muted text #8A8A96, body text #ECEAE6, card radius 14px. Playfair Display for display and headings (600/700, italic 600 for emphasis), Inter for body (400/500/600). Faint film-grain dot texture on the background. Posters glow with a soft velvet-red shadow.
- Home feed layout: a 220px left sidebar with the CineLog wordmark next to a velvet dot. Nav items are Feed, My Vault, Watchlist, Discover and Profile; the active item has a velvet tint and a left border. The centre column shows "For you tonight", a row of 6 portrait posters each with a match % badge, then "From your circle", review posts with avatar, name, poster thumbnail, title + year, gold star rating, review text, like count, comment count and "Rate this review" stars. The right rail has "Your year in film", one big serif stat (films watched) plus avg rating and top genre, then a "Recently watched" mini list with ratings.

Product decisions settled by the user:
- Film data: live search via the TMDB API when picking a film. Auto-fetch its poster and metadata, and upsert only the selected film into our shared database. Use a mock fallback until the backend (Supabase / Lovable Cloud) and TMDB are connected. One shared catalogue for everyone, so all reviews of a film link to the same entry. The user turned down manual entry, admin-approved films and private per-user catalogues.
- Personal vault: mark as watched, 1–5 star rating, private notes, watchlist.
- Review posts: comments, spoiler tags (spoiler reviews are blurred until revealed), and post ratings as "helpful" 1–5 stars with the average shown on the post. Likes as shown in the design.
- Feed: "Make the home feed show only followed users by default, and add a separate Explore tab for all community posts and trending reviews (with an empty state suggesting accounts to follow)."
- Profiles: public by default. Users can make their profile private, and then follows need approval.
- Recommendations: rule-based, from genres, directors and cast of the user's highly rated films (the user turned down AI-powered and friends-based picks).
- Stats page: films per year, top genres, rating distribution.
- Turned down for the first version: custom lists.

## Open
Architecture, auth flow, the database schema and access rules, and how the Explore tab fits the nav next to Discover. Also open: the film detail page, vault, watchlist, review composer, comments, profile, follow requests, stats and search screens, all built in this kit's look. Trending logic, loading and empty states, responsive layouts for tablet and mobile worked from the desktop design, accessibility, and fixing craft flaws in the screen. Ask for the TMDB API key through the secure secrets flow when it's needed.

Build a real working app, not a clickable prototype; the screen and kit files show layout, content and look and are never code to copy. The screens are the moments the user designed, not the whole product. Before building, walk through each flow as its user would and design what the pictures leave out, as a product designer would for this product: the steps a flow needs to finish and how the app responds to what the user does, including the moments its users will actually run into, like waiting on something or finding nothing yet. Add nothing a user of this product would never meet. Never leave a step the product's core flows need as "coming soon". Where such a step needs an outside service, build every part up to it and say in your reply what's left to connect. Fill product gaps only, never a look the design set: an added step reuses the kit's tokens, chrome and parts and the nearest designed screen's layout, with no new visual direction. Look at the screen's picture before writing code. Every photo on assets.lovable.dev or images.unsplash.com is a set photo: replace it with real TMDB posters or a new image generated for its slot, any person in it one who doesn't exist. Build and check the home screen at desktop 1280×832. After building, screenshot the app and compare it with the picture, and fix every visual difference you didn't choose. End your reply with "Changed from the mockups": each deliberate change and why, and "Added beyond the mockups": each step, state or interaction you built that no screen shows.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e630e37f-3458-40dd-83c7-87d2b81c97e2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
