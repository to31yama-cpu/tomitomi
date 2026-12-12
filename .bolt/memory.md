# Project memory

## Product

- 「いばらき空き家つなぎ」 is a Japanese-language vacant-home information marketplace prototype.
- Ibaraki is the initial focus. The listing experience supports 0-yen transfer, low-cost sale, and paid transfer categories, with nationwide prefecture filters available.
- The reference is zero.estate for feature inspiration. Keep copy and visual assets original.

## Current implementation

- React, TypeScript, and Vite frontend.
- Listings, search and filters, details, favorites, comparison, saved searches, recent views, owner submission/editing, buyer wish forms, inquiries, reports, guides, FAQ, legal pages, and a simple moderation screen.
- Data lives in browser localStorage only. There is no server, account system, email delivery, or cross-device sync.
- Seed listings are fictitious samples and must stay clearly identified as such.

## Legal and product constraints

- The operator is not a licensed real-estate broker and the prototype does not mediate, represent, negotiate, conclude contracts, verify title, or provide legal advice.
- Forms only demonstrate local browser behavior; entered information is not sent to the operator or listing owner.
- Legal pages are provisional and must be reviewed by a qualified specialist before production use.

## Working preferences

- Continue improving and repairing the working prototype without unnecessary pauses.
- The user authorized changes and commits to the private `to31yama-cpu/tomitomi` repository. Keep it private; do not publish or deploy the site publicly, and do not incur paid service charges without renewed authorization.
- Before handoff, confirm `pnpm typecheck` and `pnpm build` pass.
