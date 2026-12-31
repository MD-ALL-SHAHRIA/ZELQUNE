# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project
uses [Semantic Versioning](https://semver.org/) once it ships.

## [Unreleased]

### Added

- Orbital Calendar: texts and care tips in English and Bangla.
- Vases section (texts, buying guide, care tips). Sections without a published product stay off the shop menu, so it appears with the first vase.
- Book clips: sold as a set of 10 or one at a time by colour, with their own care tips. Set cards now say "Single from" instead of "Single pots from".
- Dashboard changes show in the shop at once: after a save the gateway clears its shared cache and tells the storefront to drop its cached pages (`POST /internal/refresh`, `REVALIDATE_SECRET`). Before, the next visitor still got the old page, and some pages kept old text for up to an hour.
- Dashboard: "New order" (Orders and Customers) for orders taken on WhatsApp, Facebook, Instagram, the phone or in person: customer, products, address, agreed discount and delivery fee, cash on delivery or money already sent by bKash/Nagad. The server prices it and it runs through the same checkout saga (`POST /v1/admin/orders`, needs an Idempotency-Key), so stock, tracking, customers and reports treat it like a website order. `orders.entered_by` records who typed it in; staff cannot give more than the bulk-quote discount limit without the owner.
- Dashboard: expense categories for 3D printing (filament, light parts, printers, printer parts and repair, design files). Filament and light parts bought are shown in profit and loss but not subtracted, because the cost of each sold piece already holds them.
- Product pages: every 3D-printed piece has its own little book (story, details and care in eight pages; `frontend/public/books/`), opened from a card with its cover, and its own care advice in English and Bangla. The books carry no prices, so a price change in the dashboard never contradicts them.
- Product pages: a short introduction on top and a Details table (size, light, bulb, watering, material). Both are written in one description in the dashboard: every line that starts with "-" becomes a row in Details. New texts for all 15 products in English and Bangla (docs/copy-en.md, docs/copy-bn.md).
- Dashboard: the owner's Overview shows sales, product cost and profit side by side, and Profit and loss lists sales, cost and profit per product.
- Dashboard: "Product costs" (Finance, owner only). Filament, printing time, light parts, packing, labour and other costs of one piece, with shared filament and printing prices, give the cost and the profit per piece; profit and loss uses the same figure. Staff no longer see or change unit costs, and customers never receive them.
- Storefront: smooth scrolling. The home hero rests once it is off screen (it kept the whole page redrawing), the product glide drifts flat on the compositor instead of a scripted 3D arc, headings rise by word, and no clip-path or backdrop blur follows the scroll. With a 6x slower CPU the home page went from about 40 to 56 frames a second (phone width: 44 to 58).
- Planter sets can be bought whole or one pot at a time, each with its own price; cards, the home row and search show the set's price.
- 3D view: real plants in real soil, with sun shining through leaves that stir in a soft breeze; prints with a matte, slightly uneven surface; room objects placed so phones show them too; a slower opening in which the lamp comes on.
- "In your room" in the 3D view on iPhone and Android: the piece stands on the customer's own table at its real size, through the phone's camera.
- 3D view: the rooms look like photographs: scanned objects, photographed wood, stone and linen, a real garden outside the window, a table that mirrors the room, and the piece lit by the light of its own room.
- 3D view: every piece stands in a room at its true size, lamps by the bed in the evening (switching the lamp lights the room), planters at a sunny window, desk pieces on a work desk. "Studio 360°" still shows the piece alone.
- Collection pages answer what buyers ask (price range from the live catalog, fit, delivery time) in English and Bangla, and the sitemap lists product photos for image search.
- Search engines: every collection and product page has its own title and description in the words customers type, breadcrumbs for Google, Bangla pages in the sitemap, and an IndexNow key (`frontend/public/546803f39294f35f1b861d72498e8953.txt`, public by design) to tell Bing about new pages.
- "View in 3D" on the product page of every 3D-printed piece (6 lamps, 4 planters, 2 desk pieces): turn and zoom the real model, switch a lamp on, and watch the piece print layer by layer (docs/3d-models.md). Nothing extra loads until it is opened.
- Phones: a bottom bar with Home, Shop, Cart, Track order and WhatsApp (it replaces the floating WhatsApp button, which covered text).
- Runs on a 4 GB server (measured: about 0.9 GB idle and 2.0 GB at peak for all 15 containers on a database seeded with a busy year). Every container has a memory cap and Node's heap is capped below it, so a leak or spike stops at its own container and the kernel kills that one only (stateless apps first, Postgres last); `restart` brings it back. Postgres, RabbitMQ and Redis are sized for the cap (128 MB shared buffers, a 256 MB queue memory alarm, Redis `maxmemory` 48 MB with eviction of expiring keys only). All caps can be raised from `.env.production` on a bigger server.
- Health checks for Caddy and the dashboard (every container now has one).
- `infra/scripts/healthwatch.sh`, a watchdog for cron: low RAM, swap, CPU load, full disk, stopped, unhealthy or memory-killed containers and a stale backup. It restarts a container that stays unhealthy and posts problems and the all-clear to a webhook (`ALERT_WEBHOOK_URL`).
- `infra/scripts/restore-test.sh`: a weekly proof that the newest backup restores, into a throwaway database with no network. `backup.sh` can copy each backup off the server (`BACKUP_REMOTE`, an rclone remote).
- docs/deploy.md: build on the Mac and send the images to the server (a 4 GB server cannot build), swap, one-off commands with `run --rm`, the owner seed command, Cloudflare caching rules, monitoring, measured memory and restore times.

### Changed

- The 3D view opens much sooner: the product photo is there at once, the room downloads together with the piece, the studio's shadow is worked out only when asked for, and the code is ready before the tap (not for visitors who save data).
- The bot check stays out of sight unless Cloudflare needs the visitor to do something.
- Product pages for ad visitors: on phones the price, the earlier price and "Add to cart" are on the first screen; the price comes before the description. A lower everyday price is shown quietly, with a brass hairline; red is kept for timed sales.
- Ordering: product pages have one button, "Add to cart"; "Pre-order now" and the ৳300 advance are gone from the shop's words, terms and refund rules (English and Bangla). Customers pay when the piece arrives, in cash or by bKash.
- Mallow Lamp: the 3D view and the phone camera show the new design (twelve petals, sand base, 24.2 × 24.2 cm), built from the final print files. `build.py` can hollow a spiral print the way the printer does (`spiral_mm`).

### Fixed

- Expenses: a saved expense always shows. One with an older date was hidden by the "This month" filter and looked lost; the page now opens on the last 90 days and widens to include what was saved.
- Reloading the dashboard twice quickly no longer signs you out: a refresh token rotated in the last 10 seconds is accepted again. Later reuse still ends the session.
- Dashboard and shop requests skip a repeated CORS preflight (cached for 2 hours), one round trip less per save.
- The shop no longer runs into its own request limit when many pages refresh at once (120 a minute for the whole shop). Visitors, sign-in, checkout and tracking keep their limits.
- Production now really verifies the bot check with Cloudflare; the gateway was using its development stand-in.
- Header: the menu links no longer run into the logo on laptops 1360 to 1440 px wide.
- Meta Pixel: the first page view and early events were lost because they came before Meta's script; they now wait for it. Meta's automatic button and form tracking is off.
- 3D view: opening it no longer freezes the page (up to 1.4 s on a slow phone, now about 0.1 s): shadows are worked out in small steps and the room pictures unpacked in the background.
- Phones: the buttons in the "Start a project" card no longer run past its edge or cut their text.
- The cookie message no longer covers the buttons of "View in 3D" and "See it on your wall"; it waits until they close.
- 3D view: the bulb sat too low and "Watch it print" jumped to the finished piece near the end.
- Cart and checkout show the ordered product's photo (every line showed the same sample photo of a wall shelf).
- Dropdowns show their arrow again, and form fields have a visible box.
- Phones: product labels no longer cover the photo, the announcement fits on one line, the footer folds into groups, the smallest text is 12 px, checkout has no other offers under it, and the gaps between home sections are smaller.
- Order emails show the ordered product's own photo (`/email/products/<slug>.jpg`, made from its first photo; only six demo products had one, so real orders would have shown broken pictures) and no longer say "Handcrafted" or "Solid wood".
- Planters and Desk accessories have their own line under the title, like the other categories.
- The storefront no longer runs out of memory when a crawler asks for many photo sizes at once (9 crashes in production in two days): stock room photos are kept on the site at 1920 px instead of loading 20+ megapixel originals from Unsplash, one thread per resize, no libvips cache, no 3840 px size. Same load: 307 failures and a crash before, none after (peak 367 MB of 768).
- The WhatsApp button and footer link work: numbers typed as 01… get the country code wa.me needs.
- Links shared on Facebook, Messenger and WhatsApp show the product photo and the current logo (WebP photos were skipped, and both cards still had the old logo and slogan). New home share card, iPhone and Android home-screen icons.
- A new cash-on-delivery order says "Order received" instead of "Awaiting payment".
- Day/night and materials sections show the owner's own lamps and planters instead of stock photos; "Real product photos are coming soon" is gone; Unsplash no longer receives visitors' IP addresses.
- Accessibility: page title on the 404 page, names for the design-journey steps, keyboard access to sideways-scrolling lists, ribbon contrast, a main heading on the account page.
- Saving part of a product (the dashboard's product form, or any partial update) no longer wipes the fields it did not send: categories, descriptions, SEO texts and making time were reset by the update schema's defaults. Found in production after a making-time update; the data was restored from the catalog source.

### Changed

- 3D view: the piece stands on a polished table that mirrors it, lit shades glow like in a photo, edge light draws every shape in the dark, and a new "Size" view measures the piece with the shop's own width and height. Computers read "scroll to zoom" instead of "pinch".
- Home, a calmer and more premium look: on phones the first slide is one full-width photo with the words under the lamp and a solid button; the promise ribbon, the drifting words, Bulk & Corporate and the "Start a project" card are dark with brass hairlines instead of solid gold; the featured lamp is Mallow, lit photo first (Ember already leads the hero); on desktop "All products" is two rows of four with a link to the rest instead of a sideways scroll about seven screens long; the Construction text is readable on its photo.
- 3D view: a photo-studio look with soft shadows and shading in every fold; lamps light the table and throw their real shadows; smooth camera moves with whole, close-up and from-above views; print layers show up close. Lamp N° 03's pleats are crisp and its file is half the size.
- Home, day and night: the Velora Lamp instead of the Ember Lamp, which already leads two other sections; the big words no longer touch the text under them.
- Product cards: real photos fill the 4:5 frame edge to edge (they were shrunk inside a sand box), the product's second photo now fades in on hover (the card never received one), and products without a named finish no longer show their SKU under the name. The "Sample photo" note under the shop grid only appears while a product still uses a sample photo.
- Product page: Details lists width, height and depth from the product's measurements (cm / সেমি) and where it is made; it was empty for every product created in the dashboard.
- Home: the featured spread leads with Ember Lamp, with a real detail photo and the owner's description (it pointed at the archived Alo-Arch demo).
- The admin site and every private API answer now say `Cache-Control: no-store` (set by Caddy). The orders CSV export had no cache header, and Cloudflare caches `.csv` files by default.
- Photos are resized to WebP only (no AVIF): Cloudflare's free plan caches one copy per URL whatever the browser accepts, and WebP is about 4× faster to make on the server.
- Home collections are back to the three-arch design (three across, the middle one lower; a swipe row on phones): the owner's three from the dashboard, else the catalog's first three, each with a photo of one of its own pieces.
- The site opens in night mode (Dark Walnut) by default; day mode is one tap away and remembered.
- Making time can be a range: products have an optional shortest making time ("Days to make, from" in the dashboard), so a piece shows "Made to order · 3–5 days"; delivery dates still count from the longest. Default making time 7 days (was 10). General texts: 3D-printed pieces 3–5 days, wall panels 7 days.
- Honest wording for a mix of 3D-printed and wood pieces (English and Bangla, dashboard defaults, copy docs): no more "Handcrafted", "Made by hand", "cut, sanded and oiled by hand", "Mahogany" or "handmade from wood"; "Made to order", "Designed and made in Dhaka", materials now Wood, Warm light and 3D printed. Product FAQ no longer talks about glass tubes, USB or wood care on lamp and planter pages (new: hanging wall pieces, real plants in planters, general care). Day/night section describes lamps, not a flower panel. Privacy and returns pages: the open [[placeholders]] for hosting (Microsoft Azure, Hong Kong), retention periods and cash-on-delivery refunds are filled in.
- No voltage anywhere on the site: "Safe 5V light / No 220V inside the wood" (promise ribbon, benefits, product values) is now "Warm light", the light-safety FAQ answer no longer mentions volts or USB, and product specs read "Light: warm white…" (English and Bangla, dashboard defaults, copy docs, demo seed).
- Faster pages: every photo (uploads and samples) is now resized by Next's image optimizer to the width each screen needs and cached for 30 days (a volume in production). Uploaded product photos used to be sent at full size. Home page photos: 525 → 221 KB on phones, 983 → 408 KB on desktop; product page 127 → 49 KB.
- The design and construction films download once instead of twice (the player no longer buffers its own copy while the full film loads): 17 MB instead of 35 MB on desktop.
- Browsers keep photos, films and fonts for a week (they were re-checked on every visit).
- The header is solid again; scrolled content no longer shows through it.
- The promise strip under the hero is now a brass ribbon (the logo's gold): the four promises drift by in large espresso serif with the owner's icons, between small arches with a lamp in them. It answers the visitor: scrolling pushes it (and turns it round when scrolling up) and it leans with its speed, it can be grabbed and thrown by mouse or finger, and under the pointer it eases to a stop while that promise stays bright. Still with reduced motion (a row you swipe); screen readers get the promises once as a list.
- No more console error when switching between English and Bangla.
- Cancelling an order now cancels its shipment too if the parcel has not left (pending or booked); the audit log names the consignment to cancel in the courier's panel. A parcel already with the courier is left for staff to handle as a return.
- Owner and staff passwords get the same check as customers': common passwords and ones containing the person's name, email or phone are refused (creating, resetting and changing a team password, and `OWNER_PASSWORD` at start).
- The event relay no longer keeps a database transaction open while it talks to RabbitMQ: it claims a batch under a 60-second lease, publishes, then marks each event sent (#4).
- Emails redesigned like a printed card from the workshop: the Zelqune logo in brass on espresso (embedded in each email), the ordered piece in an arch frame, a centred serif heading with the order stamp and a five-step journey, the pieces with their arch photos, a quiet total, one button, three promises (Handcrafted in Dhaka · Solid wood, warm light · Made for you), a signature and an espresso footer with the logo and Shop · Track order · Help. Email-sized product photos in `frontend/public/email/products/`.
- Delivery, Daraz-style: checkout picks Division → District → Area/Thana/Upazila from lists (all of Bangladesh: 495 upazilas plus Dhaka's 50 city thanas, English and Bangla), then house/road/flat, an optional landmark and a Home/Office label. The delivery zone comes from the chosen area, so the fee is always right. New free "Pick up from our workshop" option. Fees: one flat charge per order, whatever the weight: inside Dhaka ৳60, Dhaka outskirts ৳90, outside Dhaka ৳120 (editable in Dashboard → Settings, where a per-kg charge can be added). Box size no longer counts as weight (two pieces used to cost ৳1,290 to deliver inside Dhaka; now ৳60). The dashboard order page shows pickup, landmark and label.
- Smoother scrolling: the smooth-scroll library (Lenis) is removed, so the browser's own scroll and trackpad momentum are back; the sticky header, cookie bar, purchase bar and shop filter bar no longer blur what passes under them (re-blurred on every scroll frame, costly in Safari); the statement words light up without a blur; the curved product strip measures once per frame.
- Premium moments: on the first visit of a session an espresso curtain shows the brass mark and the name, then lifts away (about 1.25 s; never with reduced motion); page changes are instant (no transition: it held every click back by about 0.35 s) and a new page's visible content shows at once; the gliding product strip bends into a 3D arc on desktop.
- Motion, after studying bestwebsitetemplate.com: sections now arrive once, quickly, as they enter the screen (they no longer stay half-faded while you read); the statement is a "workshop table" where product photos drift in from the edges and a brass seal of our promises turns as you scroll, while the sentence lights up word by word; a strip of arch-framed products glides by under Day/Night (holds still on hover or focus, rests off screen); the brand line slides by in giant type above the FAQ; large photos drift with depth. Reduced motion keeps everything still and complete.
- Shipments: the order's shipment is reserved before the courier is called, so a double click can't book a parcel twice (409 instead of a 500).
- SMS: the send log is saved on its own right after the gateway accepts a message, so a retried event never sends it again.
- Stock: an order confirmed after its stock hold expired still deducts stock if it is free; if not, the audit log shows a stock shortage.
- Code quality audit (docs/audit/code-quality.md): dead code removed, duplicated quote-confirmation panel, WhatsApp link and URL fallbacks merged into shared code; the design consultation confirmation now takes focus like the construction one.
- Home "Find your perfect piece": collections stand in tall arches (three across, the middle set lower; a swipe row on phones) with each piece centred, instead of a wide-card carousel with arrows. Copying a heading no longer gives its text twice.

### Added

- "Your password was changed" email after a password reset or change, in the customer's language, with a reset link in case it wasn't them.
- Order and request emails (docs/email.md): customers who give an email (optional at checkout, filled in for signed-in customers) get order received (items, delivery, total, what to pay when, track link), payment received, COD order confirmed, being made, on its way, delivered, cancelled, and request received, in the language they ordered in; the owner gets new-order and new-request alerts (`OWNER_NOTIFY_EMAIL`). One shared email design with the account emails; each email is sent once per event; erasure forgets the email too.
- Saved address book: signed-in customers keep up to 10 delivery addresses on their account page (add, edit, delete, choose the default). Checkout fills in the default, offers the others with one tap, and can save a newly typed address to the account. Addresses are deleted with the account and on privacy erasure.
- Production deploy kit (docs/deploy.md): `infra/docker-compose.prod.yml` (only Caddy on 80/443, automatic HTTPS, HSTS, gzip/zstd, rotated logs, no dev passwords), Docker images for the storefront and dashboard, `dev-keys.mjs --prod` for fresh production secrets, nightly database + photo backups with a restore script.
- Cancelling a paid order puts its items back in stock (once).
- Orders with a submitted bKash/Nagad payment are no longer auto-cancelled after 48 h until staff verify or reject the payment.
- Website visit data (raw events) is deleted after 90 days; order totals stay.
- Privacy deletion also anonymises the customer's account; orders and financial records are kept.
- Internal service calls carry a shared secret (`INTERNAL_RPC_SECRET`, ADR 0024): run `pnpm keys:dev` once; required in production.

### Security

- Swagger UI and `/docs-json` can be turned off with `API_DOCS=false` (set it in production).
- Next.js 16.4.1 → 16.4.6 in the storefront and dashboard (fixes GHSA-mfr8-8qww-v76h and GHSA-vc7v-qv4w-wrv8, 'use cache' data leaking across root params).
- Customer sign-up: the password is now chosen on the email-confirmation page and the one typed at sign-up is discarded, so someone who signs up with another person's email can never sign in to that account.
- Audit second pass (docs/audit/services/order-catalog-gateway-dashboard-infra.md): home-page client links and shipment tracking links accept only http(s); the dashboard sends a CSP (no framing, plugins, base or foreign form targets) and nosniff.
- nodemailer 10.2.1 (clears all high advisories).
- Production-readiness audit (docs/audit/): next 16.4.1 (fixes two critical RCE advisories), zod 4.6.7, Nest 11.2.8, body-parser/multer overrides; gateway sends security headers (helmet); SMS console log masks the phone and omits the body outside development; SMTP requires STARTTLS when credentials are set.

### Changed

- Sign-in, sign-up, verify, reset and the other account sign-in pages have no site header or footer; the logo leads back home.
- Home hero: the slides start moving after the visitor's first scroll, tap, click or key; the photo reveal uses sliding bars, so the photo paints at once (mobile LCP).
- The cookie settings dialog loads only when opened; the first row of shop photos loads first. Report: docs/audit/frontend-performance.md.

### Fixed

- Accessibility: hero heading words readable by screen readers without an invalid label; slide counter and small text on product-page boxes meet AA contrast.
- Checkout: a coupon that expires between the cart and placing the order is no longer applied (shows "expired").
- Accounts: an owner adding a team member can no longer promote an existing customer account with that phone (409).
- Inventory: one failing reservation no longer stops all reservation expiry.
- Shipping: volumetric weight uses integer maths, so a parcel at an exact kg boundary is no longer billed one kg extra.
- Backend tests: gateway e2e suites no longer time out on busy machines.

### Changed

- Cookie notice: the card sits bottom right on wide screens (was bottom left); the WhatsApp button steps aside while it is open and returns after the choice.

### Added

- Content protection: photos, videos and the logo can no longer be saved with right-click or long-press, or dragged out of the page, on every page including images added later (it cannot stop screenshots). Every page carries a copyright meta tag and `robots: noai, noimageai`; robots.txt blocks AI-training crawlers (GPTBot, CCBot, Google-Extended, ClaudeBot and others), not search engines. Terms (EN + BN) get a Copyright section: all rights reserved, no copying, downloading or AI training without written permission, action under the Copyright Act, 2023.

### Added

- Product page: "Order today, delivered by 20 November" in the delivery card: the lead time plus the longest courier time we promise (2 days in Dhaka, 4 outside, 4 until a district is chosen), worked out in the browser in Dhaka time. The pre-order note now mentions cash on delivery.
- SMS when a shop order is marked delivered: a thank-you that asks the customer to send a photo of the piece on their wall and a few words (by reply, WhatsApp or Facebook), so the shop can collect real reviews and customer photos. Sent once per order; bulk (B2B) orders are skipped. Goes out once an SMS provider is connected.

### Fixed

- Checkout: the coupon "Apply" button (EN and BN) is no longer squeezed and cut off ("APP…"); the code field gives up the space instead.

### Added

- Guest checkout (ADR 0023): anyone can order with name and phone; signing in is offered ("Have one? Sign in to fill in your details"), never required. A signed-in customer's order is still linked to the account. Bulk, interior design and construction requests still need an account.
- Cash on delivery for pre-order and made-to-order items (ADR 0022): a new dashboard switch (Settings > Checkout, on by default). Checkout offers "Cash on delivery" beside the bKash/Nagad advance; a COD order takes no advance, the summary shows the whole total as "Pay on delivery", and staff confirm it by phone as before.
- Checkout: the bKash/Nagad receiving number has a one-tap "Copy number" button, and the advance steps say exactly what to do in the app.

### Changed

- Storefront copy (EN + BN): the announcement bar, the trust strip and the product page's "Buy with confidence" now lead with cash on delivery.

### Changed

- Home (conversion): every piece with its price now follows the trust strip, straight under the hero (products start on the second phone screen instead of about the sixth); Materials moves to the Our story page, shortening the home page by about two phone screens.
- Phones: the WhatsApp button arrives after the visitor scrolls past most of the first screen, so it no longer covers the hero line, the product title or the shop filters; the cookie banner is a short strip (no heading, tighter spacing, about 110px tall).
- Shop and category pages (phones): the decorative photo strip is hidden so the first products are on the first screen; phones download only its smallest file.

### Changed

- The shop's address is now support@zelqune.com (Cloudflare Email Routing to the owner's inbox): default `MAIL_FROM` and the dashboard email placeholder.

### Fixed

- Storefront product page (wide screens): the floating WhatsApp button no longer covers "Add to cart"; it steps aside while the buy buttons are on screen.
- Home hero (phones): the line and "Explore the collection" come straight after the Wood / Light words, so the way in is on the first screen.

### Changed

- Shop and category pages: a compact title band (title and line beside a short photo strip), so the first products are on the first screen on laptops and phones; the product grid is two-up on phones, with cards that put the price under the name in a narrow column.
- Home: the full product rail (every piece with its price) moves up to follow Shop the room, instead of sitting ninth; craft and pre-order steps now come before materials, keeping the paper / cream / espresso bands alternating.

### Changed

- Home: the brand sentence now sits on cream and its promises drift by on a slim walnut ribbon that leads into the dark Services band, instead of two espresso bands in a row with a wide gap (70–20–10: cream field, espresso bands, brass/walnut accent). Services starts closer to the ribbon.
- Footer redesigned: a walnut invitation card resting on the footer's top edge (book a design consultation or shop, beside a photo in the brand arch), so the footer stands apart from the page, the brand block with labelled contact details, link columns with a brass hover rule, a fading brass wordmark resting on a deeper bottom bar, and a back-to-top link.
- Interior design page opens with a filmed "step inside" journey: real footage of a house, a walk up to its glass front, then through the living room, dining room, kitchen, bedroom and bathroom, scrubbed by the scroll both ways (one sticky stage, the film held in memory, 720p on phones). Each room's words rise as it arrives; a room list jumps to any room. Reduced motion and data saver get one still per chapter. Footage: Pexels License (public/videos/CREDITS.md).
- Orders and requests need a customer account (ADR 0021): checkout and the bulk, interior design and construction forms show a "Sign in to continue" card to signed-out visitors (sign in or create an account, then come back), and start prefilled with the account's name, phone and email. The account id is taken from the verified token only. Order and quote tracking and privacy requests stay open without an account.

### Added

- My account lists the customer's own orders (items, total, status, link to tracking) and requests, with empty states that explain and offer a next step; `/v1/me/orders` and `/v1/me/requests` return only the caller's records.
- Dashboard: the order page shows the account behind the order (name, verified email, account phone, sign-in method); a new Customer accounts page lists sign-ups with search.
- `AUTH_EMAILS_PER_HOUR` and `CUSTOMER_LOGIN_MAX_PER_IP` are configurable in the dev stack (raised only for the CI e2e run).

### Added

- Customer sign-in pages (EN/BN, ADR 0021): sign in, create account (live password strength, show/hide), check-your-email with resend, email confirmation, forgot and reset password, Google/Facebook buttons (shown only when switched on) with a "complete your details" step, and the post-sign-in return. The account page is now the customer's portal: details (name, phone), password (change or set), signed-in devices (sign out one or all others), and links to orders and requests. Tokens are read from the URL fragment and wiped from the address bar; the access token is kept in memory only.

### Changed

- Customer sign-in has its own per-IP limit (CUSTOMER_LOGIN_MAX_PER_IP, default 30 per 15 minutes) because mobile carriers share IPs; the per-account lock after 5 wrong passwords is unchanged. Admin sign-in keeps 5 per IP.

### Added

- Customer accounts, backend (ADR 0021): /v1/auth register, verified-email sign-in, refresh/logout, email verification, forgot/reset password, profile, change password, signed-in devices (end one or all others), Google and Facebook sign-in (PKCE, state, nonce; off until keys are set). argon2id with NIST-style checks, no account enumeration, per-IP and per-account limits, single-use hashed links in URL fragments, sign-out everywhere after a reset.
- Email sending in notification-service (SMTP or console) with EN/BN account emails; Mailpit in the dev stack (http://localhost:8025). Setup guide: docs/accounts-setup.md.

### Added

- Interior design "How it works" as a scroll-driven orbit on desktop: the section pins, a ring carries the numbered steps and turns so the current step faces its text (lit in amber, with a connector), pausing on each step. Phones and reduced motion keep the drawn timeline.

### Added

- Home page motion, following a reference study (same design, new movement): headings write themselves in letter by letter (word by word in Bangla) as they scroll into view; button labels roll on hover; the product rail pins on desktop and slides sideways with the scroll (keyboard focus scrolls to the card); the craft and shop-the-room photos open from the edges and settle from a slight zoom. All of it is off for reduced motion, and phones keep the swipe row.

### Added

- Privacy requests (ADR 0020): a public form at /privacy-request (EN/BN) to see, correct or delete personal data or withdraw consent, with a status check by code and phone; an owner-only dashboard queue (Privacy requests) to confirm identity, export data as JSON, correct names/emails, erase what may be erased (sales kept as accounting records; running orders block) and reject with a reason. Erasure reaches payment, notification and analytics via the `privacy.erased` event. All steps are audited without personal data.

### Added

- Screen states, following ten rules (empty, loading, error, offline, slow, no results, permission, session, validation, success):
  - Storefront: page-shaped skeletons for shop, category and product pages; the error page says what happened, whose fault, and what to do (with an offline variant); an offline notice (page and cart stay) and a slow-connection notice. On data saver or 2G the construction page shows its photo version instead of the film, and on normal connections the film shows real download progress. Search suggests a typo fix ("Did you mean") and next searches. The empty cart says why it's empty and links to the shop. The order-placed page reassures and lists what happens next. Forms move focus to the first invalid field, and checkout errors say how to fix them.
  - Dashboard: an expired session keeps the page and unsaved edits and asks for the password in a dialog instead of redirecting to login; offline banner; network failures return a clear message instead of crashing; owner-only pages explain why and link back; empty states explain and offer a next step.

### Added

- Legal business details (legal name EN/BN, registered address EN/BN, trade licence) in Dashboard → Settings → Store. Marked "Incomplete" until all three are filled and the owner confirms they match the trade licence; only then does the public content API return them and the footer, Privacy Policy and Terms show them. Until then the policy pages keep a visible "to be confirmed" mark and the footer shows nothing.

### Changed

- The cookie banner is now a compact corner card (desktop) or short strip (phones) with a shorter text; the full explanation stays in Customize.

### Added

- Full Privacy Policy, Terms and Conditions, and Returns, Refunds and Cancellations pages (EN/BN), written from how the site actually works (audit 2026-10-31). Details the owner has not confirmed (legal name, address, trade licence, hosting, retention periods, COD refund method, reply time) stay visible as `[[...]]` marks.
- A one-line privacy notice with a Privacy Policy link beside the checkout, design, construction, bulk quote and tracking forms.

### Changed

- The short privacy summary no longer says cookies are used only for the cart and language; it now matches the consent banner.

### Added

- Cookie consent (ADR 0019): banner with Accept all / Reject all / Customize, settings dialog (footer and Cookie Policy), versioned `zq_consent` cookie. Analytics cookies and beacons only with analytics consent (cleared on refusal or withdrawal); Meta Pixel only with marketing consent.
- Cookie Policy page (EN/BN) listing every cookie with its purpose, provider and lifetime; linked from the footer, the help pages and the sitemap.

### Fixed

- Help pages: the link row no longer widens the page on phones.

### Security / privacy

- Order and quote tracking are POST requests with the phone in the body (`POST /v1/orders/track`, `POST /v1/quote-requests/track`); the old GET routes put customers' phone numbers in URLs and so in request logs. Request logs drop query strings.
- Price experiment (`?p=a|b`, `zq_p`) is off unless `PRICE_EXPERIMENT=on` (owner decision: off at launch until a lawyer clears it); an old arm cookie is cleared.
- Audit report: `docs/compliance/audit-2026-10-31.md` (data, cookies, third parties, findings, assets, open legal questions).

### Fixed

- Construction film is sharp: full HD (1920×1080) for larger screens and a separate 720p cut for phones, re-encoded from the 1080p–4K sources at much higher quality with a light denoise (was 720p at heavy compression, soft and grainy when stretched full screen). Each screen downloads only its own file; a replaced download is cancelled; the in-memory copy now loads after React's dev double-mount too.

### Changed

- Construction film: 56 s, eleven licensed Pexels shots across the seven chapters (architect drafting, concrete pour, frame, rising structure, wood-clad and pool houses, two interiors, dusk aerial), in two grades: bright and clean for day mode, warm and moody for night mode (switches with the theme, same frame). More reliable scrubbing: plays from the stream at once and swaps to the in-memory copy at the same frame; one seek at a time; redraws when ready; iPhone warm-up on first touch.
- Construction page: a brass roadmap thread runs from the film through the following sections (down one edge, across on a diagonal, down the other) and draws with the scroll, a glowing point at its tip; "Why one team" is a small point-and-line roadmap.

### Changed

- Construction journey now plays a real film: licensed Pexels footage (dusk aerial of a modern house, concrete frame, a building rising, the finished house, two finished interiors) cut, graded warm and timed to the six stage chapters; the scroll scrubs it both ways (frontend/public/videos, credits in CREDITS.md). CSP allows `media-src blob:` for smooth seeking.

### Changed

- Construction page opens with a scroll-driven journey of one building (after the owner's reference): land at dusk with survey pegs → the plan draws itself → dimensions and an approval seal → slab, columns and floors rise → glass, wood-slat facade, stone wall and garden → windows light up → the camera flies into a lit window and lands in a room with the Fluted Niche Panel. Six stage chapters rise and fade over it with a stage chip and progress rail; progress eases toward the scroll (no scroll hijack). A fly-through video can replace the drawing and is then scrubbed by the scroll. Reduced motion gets the chapters stacked. Bangla uses Bangla digits and no letter-spacing.

### Changed

- Hero slide 1 polish: "Light" in the logo's italic, warm brass with a soft glow; lamplight halo from the lit panel onto the dark wall, fine grain and a soft vignette (all still); brass hairline mount inside the tall photo; brass rules over the top line and caption; N° 01 / 02 on the piece cards. Slide 3 uses a warmer dusk photo of a modern home.

### Fixed

- Storefront (dev console): "Transition was aborted because of invalid state. Document hidden". A page change in a hidden tab now updates without the fade instead of failing the View Transition; this also removes the follow-on "Encountered a script tag" warning, which came from React re-rendering the page to recover from that error. The theme script still runs before first paint (no flash in night mode).

### Changed

- Home hero is now four slides: our panels (giant "Wood · Light" split around a tall lit panel; a loader first, then the photo opens out, then the cards and line), interior design, construction and bulk orders (full-bleed premium photo, very large headline, text and buttons). Letters rise one by one (Bangla word by word); compact controls at the foot; 7 s per slide, paused on hover, focus, a hidden tab and for reduced motion. Slide words are editable in Content → Pages and policies → Home hero.

### Fixed

- Day theme: alternate sections and cards now stand apart from the page (cream #f2eadf → #ece0ce, sand #efe6d8 → #e9dcc8, borders #e4d8c6 → #d9cab3; section bands use solid cream). Secondary text darkened (#75604f → #69543f) so it keeps ≥ 4.5:1 contrast on every surface.
- Uploaded photos (dev storage) are served with a one-year immutable cache (keys never change), so the hero photo is not downloaded again on every visit.

### Changed

- Home hero: the headline rises in word by word (masked, once, off for reduced motion); trust-strip icons draw their strokes as they scroll into view (CSS scroll-driven). A WebGL light layer and mouse parallax were tried and dropped: they washed out the photo's colours.

### Performance

- Gateway: public catalog, sale and home-content responses cached in Redis for 30 s with CDN-ready `Cache-Control` (ADR 0018).
- Quotes list: order codes fetched in one query instead of one per converted quote (N+1).
- Storefront: the sale countdown reserves its space before the clock starts (layout shift 0.11 → 0 on every page).
- Removed unused dependencies (dashboard: zod, openapi-fetch; storefront: openapi-fetch).

### Changed

- Dashboard: the content editor is now called "Website content" (it holds the home page, projects, clients and page texts); ⌘K finds it by "projects", "clients", "privacy" and more.

### Added

- Content → Projects: interior design and construction projects (title, place, note, up to 6 photos, EN/BN) shown on the Interior design and Construction pages instead of "coming soon".
- Content → Clients: company logos (name, logo, optional website) drifting across the home page under the statement band; hidden until the first client is added.

### Fixed

- Quotes: interior design and construction requests can be accepted ("Take on this project") straight from New; before, only Decline was possible because these requests are never priced.

### Added

- Content → Pages and policies: the owner edits 24 storefront texts (story, privacy, terms, FAQ answers, making time, refund days, materials, workshop, design fee, warranty, footer contact) in English and Bangla; empty keeps the built-in copy. Stored as `texts` in the home content (only listed paths are applied).

### Changed

- Copy: every `[[…]]` placeholder replaced with draft wording for the owner to review; no invented phone numbers (contact lines point to WhatsApp, whose number is set in Content).
- The product page's making time uses `{days}` (the product's lead time, 10 days by default).

### Added

- Dashboard: the sidebar panel button now collapses the sidebar to icons (names as tooltips, a dot for waiting orders and quotes); remembered per browser.

### Added

- Dashboard: "New product" button on Products; creates a draft and opens it for finishes, prices and photos.

### Changed

- Dashboard: bell, theme and profile sit on their own top row, so page buttons (Export CSV, New product) line up with the page title.

### Added

- Storefront SEO: Organization and WebSite schema on every page, category pages in the sitemap, the brand description as the default meta description (FAQ, terms, returns, privacy had none).

### Changed

- Product page redesigned after a UX audit (docs/ux/product-page-audit.md, following the Apex
  case study method): large two-column gallery; Buy now / Pre-order now plus Add to cart as the
  only primary actions; size beside the finish with "See it on your wall"; compact delivery and
  "Buy with confidence" cards right under the buttons; "Complete the wall" cross-sell with
  one-tap Add; details, timeline, delivery and care as accordions under the gallery; a Share
  action beside the title. Copy added in EN and BN.

### Changed

- Admin dashboard restyled after the owner's Northstar reference: off-white canvas with the
  sidebar and page title on it and each page in one large white panel; two-tone cards (grey
  title strip, white inset); big light numbers with monospace changes beside a circled arrow;
  smooth grey trend lines over a faint grid; the sales funnel as pill segments; tinted monospace
  status chips; lists with letter avatars, dashed separators and small outlined actions; a
  "Search or jump to" pill, monospace section labels and outlined counts in the sidebar; an
  amber-walnut primary button. Home is now "Overview" (chips for payments to check and new
  requests, GO status, payments-to-check list with Verify, Export CSV). Night mode kept.

### Added

- Admin dashboard design pass (after DashStack/BankDash on Figma, Envato admin templates and
  Dribbble): an espresso welcome band on Home (date, today's revenue/orders/to-dos, the GO target
  as a brass progress bar, quick actions), KPI cards with icon chips and trend pills on every
  page, a sales-by-channel donut, best sellers with photos, a pipeline progress bar, a recent
  activity timeline (owner), the revenue line over every day of the range, rounder cards and a
  brass marker on the active menu item.

### Fixed

- Admin pages no longer scroll sideways on phones (grid cards can shrink; screen-reader table
  labels stay inside their scroll box; segmented tabs scroll).

### Changed

- Home hero follows the owner's reference: full-bleed, warm room scenes with one of our pieces
  lit on the wall (the owner's renders widened to 2400×1350 by continuing each photo's own wall
  around it, the piece at about three quarters of the height so it is always seen whole;
  `public/images/hero`, phone cuts `-1200`), cross-fading with a slow drift every 6 s. Set
  entirely in the logo's Cormorant Garamond: "Handcrafted wood and gentle light, made to turn
  every wall of your home into a _quiet story._", "Explore the collection"; bars and a pause
  button bottom left, a "Now on the wall" caption with price and link plus square arrows bottom
  right; swipe on phones, where the scene sits above the words. Pauses on hover and focus, never
  moves by itself with reduced motion; only the first scene loads up front.
- Hero, cinematic pass: shorter lines at full size ("Handcrafted wood and gentle light, for walls
  that tell a _quiet story._"); the pieces sit further right (about 76% across);
  a film look over the scenes in both themes (fine grain, vignette, a slow beam of window light,
  a bloom on the lit piece, a hint of letterbox), golden hour by day and dimmed and lamp-lit by
  night; scenes change with a soft focus pull. The film layers arrive after the page has loaded.
- Home, after the owner's reference: a slim trust strip under the hero (Handcrafted · Safe 5V
  light · ৳300 advance · Across Bangladesh, from the copy) and a "Find your perfect piece"
  collections row (title and link left, wide room cards right with round arrows, swipe and snap)
  that replaces "Pieces for every wall". Collections and their piece counts come from the
  catalog, so new categories appear by themselves; empty ones are left out.
- Header: the Interior Design and Construction links show from 1360px wide (they stay in the
  menu), so they never collide with the wordmark.
- Day and night themes: day is the default for everyone (soft cream #F7F1E8 with espresso
  #3B2922 and antique brass; dark bands are espresso coffee, nothing black). Night (Dark Walnut)
  only when the visitor picks it with the sun/moon toggle (header; in the menu on phones); the
  choice is remembered, no flash on load. The wordmark is back in the owner's logo lettering
  (Cormorant Garamond), and the favicon and share images are the originals again.
- Storefront redesign, dark walnut luxury (owner's choice): ivory text on deep espresso with
  champagne-brass details and the warm lamp glow, Cormorant Garamond headings (the owner's original face, set at medium weight) with Jost text, an
  editorial split hero ("Make your walls feel alive.") with the lit moon panel in an arch frame,
  and the owner's own lit-shelf renders as product, category and material photos until real
  photos are uploaded from the dashboard. Share images and the favicon follow the dark palette.
- Home sections each have their own form: gallery-mount featured piece, a materials accordion
  of light, and an ivory marquee band for the brand statement.
- Footer: the oversized wordmark is shown in full (brass), link and copyright text are readable,
  and the statement is no longer repeated there.
- No more "01 / 02 / 03" step numerals anywhere: hairlines and amber dots instead.
- Motion: staggered hero entrance, scroll-linked photo settle, product cards lift with a warm
  glow on hover, drifting marquee (all off with reduced motion; transforms and opacity only).

### Added

- Owner settings and team (ADR 0017): bKash/Nagad receiving numbers (payment-service), the
  pre-order advance (order-service), delivery fees (shipping-service) and the owner alert phone
  (notification-service) are editable at `GET|PUT /v1/admin/settings/{payments,checkout,shipping,notifications}`
  (staff read, owner writes), stored per service in a `settings` table with env values as
  defaults, audited. Team management at `/v1/admin/team` (owner): add members, change role or
  access, reset passwords (sessions revoked; never yourself, never the last owner). Everyone:
  `PUT /v1/admin/account/{profile,password}`. Migrations: `settings` in four services.
- Business operations (ADR 0016):
  - **Flash and seasonal sales** (catalog `Promotion`), applied in price resolution so the
    storefront and checkout charge the sale price; public `GET /v1/catalog/sale`.
  - **Coupon codes** (order-service), checked in the cart quote and at checkout and redeemed in
    the order's own transaction; `couponCode` on quote and checkout, `discountPaisa` in the totals.
  - Unit cost per variant (`costPaisa`) and an **expense ledger** (analytics-service).
  - Reports: `GET /v1/admin/reports/sales`, `GET /v1/admin/customers`, and an OWNER-only
    `GET /v1/admin/reports/profit-loss` that compares against the previous period.
  - Admin CRUD for `/v1/admin/{coupons,promotions,expenses}`, all audited.
  - Migrations: `coupons`, `promotions_costs`, `expenses`.
- Admin dashboard redesign (Polaris/Stripe/Linear patterns): fixed sidebar with a live payment-check
  count, ⌘K search, Geist UI type, day/night themes, toasts, skeletons, unsaved-changes bar;
  Home with date ranges, KPI cards with change and sparklines, revenue chart with tooltip, GO
  ring, order pipeline, funnel and price test; order detail with a primary next step, dialogs and
  a timeline; products with drag-and-drop photos; the home page editor with a live preview.
- Admin dashboard (`dashboard/`, port 3200, step 1.5): sign-in (access token in memory, httpOnly
  refresh cookie), overview (GO counter, funnel, price experiment), orders (TanStack Table list,
  detail with verify/reject advance, confirm COD, state-machine moves, notes, shipment),
  products (details in English and Bangla, publish/archive, photo upload) and a **Home page**
  editor for the storefront content (announcement, hero words and scenes, trust strip,
  collections row, contact and social links; image upload; version check).
- Storefront reads the owner's home content (`GET /v1/content/home`, ISR 60 s): hero scenes and
  words, trust strip icons and texts, collections order and covers, the announcement bar, footer
  contact and social links, and the WhatsApp number; built-in copy wherever a field is empty.
- Local dev storage serves `content/` keys and answers CORS for the dashboard origin
  (`DEV_STORAGE_CORS_ORIGINS`).
- Storefront content (ADR 0015): catalog-service stores the home page content (hero scenes,
  trust strip, collections order, announcement, contact and social links; English + Bangla) as a
  versioned document with uploaded images. Public `GET /v1/content/home`; OWNER/STAFF
  `GET|PUT /v1/admin/content/home` (optimistic concurrency, audited) and content image upload
  (`POST /v1/admin/content/assets/uploads`, `.../:id/confirm`). Migration `site_content`.

### Added

- Premium storefront: "Shop the room" (tap markers on a room photo to see each piece),
  materials and statement sections, a shared "Buy with confidence" trust band, a "Made for you"
  timeline and mobile sticky purchase bar on product pages, "See it on your wall" (place a piece
  on a photo of your own wall; the photo never leaves the device; code-split), per-product
  share cards for Facebook (`opengraph-image`), and an optional "Chat on WhatsApp" button
  (`NEXT_PUBLIC_WHATSAPP_NUMBER`; hidden when empty).
- Services (ADR 0014): Zelqune Interior Design (homes, offices, restaurants and cafés, hotels,
  shops) and Zelqune Construction (ground up to finished interiors). Requests are RFQs of kind
  `DESIGN` / `CONSTRUCTION` with a brief (space/building type, area, district, budget, floors),
  tracked by code + phone, listed for admins by kind, owner alerted by SMS; never priced as
  product quotes.
- Product range in a dev-only demo catalog (`pnpm seed:demo`): Diamond Shelf, Wave Shelf,
  Half-Moon Planter Light, Fluted Niche Panel, Capsule Vase Light; categories Wall panels,
  Shelves, Lighting.

### Changed

- Premium redesign pass: refined type scale, buttons and hover details, condensing header,
  editorial footer, cinematic home hero, RH-catalog listings, design-studio and
  architecture-firm service pages, shared help layout. Bangla display headings use Tiro Bangla
  (OFL, self-hosted), registered after page load so it never delays the first paint.
- Storefront redesign (references: RH, Ferm Living): brand v2 from the owner's logo (vector
  arch mark, ink on cream, walnut and amber glow), Cormorant Garamond + Manrope (Hind
  Siliguri for Bangla, self-hosted and preloaded on /bn only), editorial landing page (hero, values, featured product,
  day/night, craft and pre-order steps, rooms, business band, FAQ), redesigned product,
  collection, checkout, tracking, bulk and text pages, new "Our story" page (ADR 0013).
- Storefront architecture: feature folders, Redux Toolkit with RTK Query generated from the
  gateway OpenAPI spec, listener-based analytics, zod-validated env (ADR 0013).
- Sample photography (Unsplash License) until real product photos exist.

### Added

- Step 1.4: storefront (Next.js 16) in English (default, `/en`) and Bangla (`/bn`): home,
  shop/category, product page (gallery, finish picker, sale-mode badge with lead time,
  delivery fee estimate, Product JSON-LD), cart drawer, guest checkout (phone only,
  district/area, zone fee, COD or bKash/Nagad ৳300 advance with trxId, Turnstile,
  Idempotency-Key), order placed + tracking, Bulk & Corporate RFQ + quote tracking,
  terms/returns/privacy/FAQ, sitemap, robots, OG image (ADR 0012).
- Price experiment `?p=a|b` sticky for 90 days; anonymous session id and first-touch UTM
  sent with VIEW / ADD_TO_CART events and checkout; Meta Pixel behind `NEXT_PUBLIC_META_PIXEL_ID`.
- Copy from `docs/copy-en.md` / `docs/copy-bn.md` (plus interface strings for review);
  `[[...]]` placeholders stay visible; `pnpm --filter @zelqune/frontend copy:check` lists them.
- `GET /v1/shipping/estimate` (delivery fee for one variant before a cart exists).
- Playwright checkout and RFQ paths against the real backend, `storefront-e2e` CI job,
  `pnpm screenshots`.
- Step 1.3: analytics-service (funnel from beacons + order events, revenue by BD day, channels,
  per-experiment conversion, **GO counter** = B2C, not isFriend, active status, verified advance;
  audit log), notification-service (SmsProvider with console fake, Bangla templates per order
  stage, owner alert for bulk requests).
- Gateway admin API (OWNER/STAFF): orders list/filter/detail/CSV, notes, transitions,
  shipments, payment verify/reject/confirm-COD, customer isFriend, catalog CRUD (categories,
  products, variants, prices, experiments, media), stock, dashboard; audit log OWNER only.
- Audit trail: every admin change writes `audit.recorded` in the same transaction (ADR 0010).
- B2B (section 5ক, M1): public RFQ, quotes with pricing, 20% discount guard (OWNER override),
  7-day validity and auto-expiry, conversion to B2B orders at quoted prices (ADR 0011);
  `Order.channel`, `Order.organizationId`, `Price.priceListId` (RETAIL).
- Analytics beacon `POST /v1/events`; `CUSTOMER_KEY_SECRET` (HMAC customer key for analytics).
- Step 1.2: inventory-service (stock, 15-min reservations held for 48 h after ordering,
  movements, no overselling under concurrency), shipping-service (64 districts, DHAKA ৳70 /
  SUBURB ৳110 / OUTSIDE ৳130 + ৳20 per extra kg on chargeable weight = max(actual,
  volumetric)), payment-service (COD, manual bKash/Nagad with globally unique trxId, payment
  state machine, PaymentProvider), order-service (guest carts, orchestrated checkout saga with
  compensations and recovery, order state machine, random order codes, tracking by code +
  phone, unpaid-order cancellation) (ADR 0008).
- Fixed ৳300 advance for pre-order and made-to-order (configurable; percent mode optional).
- Gateway: districts, guest cart, quote, checkout (Turnstile, cart-scoped Idempotency-Key,
  rate limits), order tracking.
- Events `order.placed`, `order.confirmed`, `order.cancelled`, `stock.reserved`,
  `stock.released`, `payment.submitted`, `payment.verified`.
- Event consumers retry through delay queues before the DLQ (ADR 0009, #2).
- Variant packaged dimensions/weight for shipping.
- Step 1.1: identity-service with E.164 phone users (+8801…, Bangla digits accepted), roles
  OWNER/STAFF/CUSTOMER, argon2id admin passwords, ES256 access tokens and rotating refresh
  tokens with reuse detection (ADR 0006).
- Gateway admin auth: `POST /v1/admin/auth/login|refresh|logout`, `GET /v1/admin/auth/me`;
  refresh token in an `HttpOnly; Secure; SameSite=Strict` cookie; default-deny JWT guard and
  role guard; per-IP rate limits in Redis and a per-phone lock that counts failed logins only.
- catalog-service: category tree, bilingual products with sale modes and SEO, variants, media,
  price history and price experiments (`?p=a|b`); media via `StorageProvider` (R2 presigned PUT,
  local fake) (ADR 0007); admin use-cases over TCP (HTTP routes in step 1.3).
- Public catalog API: `GET /v1/catalog/categories`, `/v1/catalog/products`,
  `/v1/catalog/products/{slug}`; only ACTIVE products, active variants and READY media.
- Events `product.published`, `product.updated`, `price.changed` through the outbox.
- `pnpm keys:dev`, idempotent `pnpm seed` (OWNER admin + Alo-Arch Panel pre-order catalog),
  `backend/scripts/new-migration.sh`, gateway end-to-end suite on real infrastructure in CI.

### Fixed

- Idempotency-Key is scoped to the caller (user or guest cart) and replays the original status
  code and Location header (#3).
- Service errors sent over TCP reached the gateway as 503: the exception filter was not applied
  to the hybrid microservice transport (present since step 1.0).
- Monorepo with pnpm workspaces and Turborepo: `backend/`, `frontend/`, `dashboard/`,
  `packages/api-client`, `packages/ui-tokens`, `infra/`, `docs/`.
- Backend skeleton (build plan step 1.0): NestJS gateway (REST `/v1`, Swagger `/docs`, aggregated
  `/health`) and 8 private services over TCP, each with its own Prisma schema and migrations.
- `libs/common`: typed env config, pino logging with `x-request-id`, global error filter, health
  module, `Idempotency-Key` interceptor, transactional outbox and RabbitMQ publisher/consumer with
  processed-event tracking. `libs/contracts`: versioned event envelope and RPC contracts.
- Dev docker-compose: Postgres (one schema and role per service), RabbitMQ, Redis, all apps.
- CI workflows per area, PR and issue templates, CODEOWNERS, Dependabot.
- Architecture overview and ADRs 0001–0005.
