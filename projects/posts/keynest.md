---
title: KeyNest
seo_title: "KeyNest: a property advisory website that keeps its own listings current"
dek: "A one-page template became a full UAE property advisory site, with 1,733 Dubai projects kept current by an agent that runs every Friday."
order: 14
light: "The agent that keeps it current"
code: WEB·14
topics: [web]
pill: Client
live: true
built_with: [Next.js, React, TypeScript, Tailwind CSS, Claude Code scheduled agent, Vercel]
cover: { src: "/assets/projects/keynest.webp", alt: "KeyNest's homepage: The UAE's finest addresses, privately advised", caption: "The live site, December 2026." }
links:
  - { label: "Open KeyNest", href: "https://keynest-realty.com" }
# Facts: the live site, plus KeyNest's own repo (private, so no code link):
# its changelog to 11 December 2026 and the weekly refresh's instructions.
# The project and unit counts are dated in the text; update both together.
# Published with KeyNest's agreement, December 2026.
---

## The brief

KeyNest is a private property advisory for buyers investing in the UAE, from Dubai and Abu Dhabi to Ras Al Khaimah and the northern emirates. Its old website was a single-page WordPress template: every menu item scrolled down the same page, and the listings were whatever had last been typed in.

The new site had to do two things a template can't. It had to carry the whole Dubai market, not a handful of featured developments, and it had to stay accurate without someone re-entering prices every week.

## What it does

- **Every Dubai project, kept current.** The Buy page lists 1,733 projects, 969 of them still selling, with 36,171 units available (11 December 2026). Sold-out projects stay listed after the ones you can still buy.
- **A page for every project.** Each one shows the Dubai Land Department registration and construction progress at the last inspection, every payment plan stage by stage, floor plans of the units still on sale, service charges, and the nearest metro station.
- **A Dubai Metro map with the projects on it.** A guide to the network and its expansion, with a layer that pins every project on sale.
- **A mortgage calculator** that produces a one-page purchase plan. The plan downloads after the visitor books a consultation, so the advisor gets the figures with the enquiry.
- **Forms that reach the team**, with spam protection, plus pages for renting, selling, careers, guides and communities in each emirate.

## The agent that keeps it current

Every Friday, a scheduled agent refreshes the catalogue with no one involved. It exports every Dubai project from the client's account with their listings provider, along with each live project's unit inventory, registration record, payment plans and floor plans: about 5,000 requests. It imports the result, type-checks and builds the site, publishes it, and then checks that the live site is serving the new data.

The safeguards matter more than the automation:

- **A bad export can't empty the site.** The import refuses an export that is incomplete, or that has more than 25% fewer projects than the live list.
- **A failed build changes nothing.** The old data is put back and the run stops.
- **It never overwrites anyone's work.** It won't run over uncommitted changes and never force-pushes.
- **People still own the judgement calls.** The handful of developments KeyNest features by hand are never changed automatically. The agent compares them with the latest data and emails a list of anything that has moved (price, sales status, handover date), and a person decides.

## Nothing invented

The site has one rule that most property sites break: nothing is made up to fill a gap. There are no stock statistics, no placeholder testimonials, and no unconfirmed licence numbers. A price, payment plan or handover date the data doesn't have stays blank, and company details stay empty until the client confirms them.

## How it's built

Next.js with React and TypeScript, styled with Tailwind CSS on a design system of its own, and deployed on Vercel. Only projects still on sale go in the sitemap, so search engines index what a buyer can act on, and the site carries structured data for search.

The agent runs on my own machine, so it needs that machine awake. When the provider moved its app to a new address in December, one Friday's run stopped before touching the site, and the export was updated to follow it.
