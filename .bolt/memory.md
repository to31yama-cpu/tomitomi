# Project memory

## Product

- 「家マッチ」 is a Japanese-language vacant-property information board prototype, starting in Ibaraki.
- Ibaraki is the initial focus. The listing experience supports 0-yen transfer, low-cost sale, and paid transfer categories, with nationwide prefecture filters available.
- The reference is zero.estate for feature inspiration. Keep copy and visual assets original.

## Current implementation

- React, TypeScript, and Vite frontend.
- Listings, search and filters, home-page municipality links, details, favorites, comparison, saved searches, recent views, owner submission/editing and photo upload, seller selection priorities and preferred use, buyer wish forms, inquiries, reports, guides, FAQ, legal pages, moderation, and JSON/CSV exports.
- A same-origin Node.js server stores listing submissions, inquiries, buyer wishes, and reports in `data/marketplace.json`; uploaded JPEG, PNG, and WebP photos live in a sibling `uploads` folder. The admin screen can review records. Favorites, saved searches, recent views, comparisons, and drafts use browser localStorage. There is no account system or email delivery.
- `pnpm dev` starts the combined Vite/API server on port 3000. Development admin password defaults to `demo-admin`; production mode requires `ADMIN_PASSWORD`. `DATA_FILE` can set the JSON store path.
- `.replit` configures GitHub-imported Replit workspaces to install with pnpm and run the private development preview on port 3000. It does not configure publishing/deployment.
- Seed listings are fictitious samples and must stay clearly identified as such.

## Legal and product constraints

- The operator is not a licensed real-estate broker and the prototype does not mediate, represent, negotiate, conclude contracts, verify title, or provide legal advice.
- Forms write to the prototype server when it is available; the operator can review submissions in the admin screen. There are no email notifications or automatic messages to listing owners. Browser-only fallback data is not synchronized.
- Legal pages are provisional and must be reviewed by a qualified specialist before production use.

## Working preferences

- Continue improving and repairing the working prototype without unnecessary pauses.
- The user authorized changes and commits to the private `to31yama-cpu/tomitomi` repository. Keep it private; do not publish or deploy the site publicly, and do not incur paid service charges without renewed authorization.
- Before handoff, confirm `pnpm typecheck` and `pnpm build` pass.

