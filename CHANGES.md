## Chat: robust formatting + redesign
- youyou-chat.js: new reply renderer (renderReply). Handles **bold**, *italic*, ***both***, "** spaced **", unclosed/odd stars, nested styles, - and 1. lists, headings, [links](/menu). Raw stars never show. Prices become chips; phone, email, @handles and /menu /track... become safe links. Never uses innerHTML.
- youyou-chat.css: calmer window, white bubbles, sparkle bullets, numbered chips, price chips.

## AI assistant: better knowledge
- api/_youyou-knowledge.js rewritten (structured, exact prices incl. all cookies, brownies, bowls, mini boxes and build-your-own boxes, delivery/payment/account rules, what we do NOT offer, ready answers). Old file kept as _youyou-knowledge.old.js.
- api/youyou.js: clearer HARD RULES + STYLE, bold allowed, temperature 0.2, reasoning_effort medium.
- Redeploy for the AI to use it.

## Chat: formatting
- youyou-chat.js: the assistant's **bold**, *italic* and bullet lines now display as real formatting (safe, no HTML parsing). Raw stars never show.

## Calm redesign (less busy, still cute and premium)
- Christmas theme retired: christmas.css / christmas.js are no longer loaded on any page (files kept in assets/ - re-add the two tags to bring it back).
- New assets/css/refined.css (loaded after clean.css on every public page): logo palette (blush / cocoa / rose), no dashed frames, sentence-case titles, soft white cards, light blush page banners with scalloped edge, calm footer, quieter chat bubble.
- assets/css/home.css rewritten: light split hero with one arch photo (the 3-photo carousel still works), calmer About / Popular cookies / CTA sections. Previous version kept as assets/css/home.old.css.
- Menu cards: assets/css/menu-premium.css (see earlier notes).

# v8.9.9 - FIX: menu photos with a transparent background (cut-out cookies) no longer turn black when uploaded from the dashboard Menu tab: transparent pictures are saved as WebP/PNG instead of JPEG. Re-upload the photo of any item that already has a black background (Menu tab > Edit > choose photo > Save item).

# v8.9.8 - Christmas theme: now starts exactly 12 Nov 2026 at 00:30 (Morocco time) and runs to 31 Dec (23:59); pages already open switch on live at 00:30. Header logo becomes the Christmas badge (assets/images/logo-christmas.webp) while the theme is on; the default logos return afterwards. sw.js VERSION yy-v22.

# v8.9.7 - Menu: optional French/Arabic name + description per item (Menu tab > Translations); 'Sold out' label in 3 languages; homepage product prices now follow the database; smaller photo uploads. Publish firestore.rules again.

# v8.9.6 - Quiz: the result link no longer reloads the page (the quiz is on the menu page, the old link went to menu.html and reloaded it): it scrolls smoothly to the card. The flavour you got glows (pulsing rose glow) until you retake the quiz; OreoKinder lights up both cookies.

# v8.9.5 - FIX: every menu item has an address again (menu.html#cookie-lotus, or menu.html#<item id> for new items): the page scrolls to the card and flashes it. The flavour quiz now links to the right item and shows its live name and price from the database.

# v8.9.4 - ADMIN: simpler, cooler loading screen (no logo): soft drifting colour glow, one thin sliding line and the word LOADING; reduced-motion friendly.

# v8.9.2 - ADMIN: Refresh button (reloads orders, users, reviews, menu, blacklist without reloading the page; shows the time of the last update); loading screen that hides the whole dashboard until it is ready (non-admins are redirected before they ever see it); login page remembers your "Remember me" choice (ticked = stay signed in on this device until you log out).

# v8.9.1 - ADMIN: new "Privacy Policy" tab (edit EN/FR/AR, preview, Save & publish; optional "ask everyone to accept again"); the policy text is stored in the database (site_content/privacy, public read, admin-only write) and privacy.html shows it. Redesigned dashboard tab bar (rounded pills that wrap, no scrollbar). Publish firestore.rules again.

# v8.9.0 - MENU IN THE DATABASE: new collection `menu_items` (public read, admin-only write). The menu page, the cart and the prices customers pay now come from it; admin dashboard > Menu tab adds / edits / removes items, marks them sold out, reorders them and uploads photos. Price lock (`settings/menu_lock`, on/off in the Menu tab): when ON, firestore.rules refuse any order whose lines are not real, available menu items at the exact database price, or whose subtotal is wrong (max 5 different items per order). FIRST TIME: publish firestore.rules, open admin > Menu > "Import current menu".

# v8.8.1 - SECURITY: /api/telegram and /api/send-receipt now require the tracking code of a real, recent order (checked in Firestore) so nobody can use them to spam you or send emails from your Gmail; telegram: one alert per order; strict single-address email check; admin newsletter requires a VERIFIED admin email; email links use SITE_URL instead of the Host header; internal error details no longer returned; CSP/HSTS headers (CSP full policy is Report-Only, check the browser console, then enforce it); Firestore order rule checks userEmail. Publish firestore.rules again. Optional env: SITE_URL.

# v8.8.0 - Based on v8.7.0 (the Simple email style of 8.7.1 is NOT included). Admin revenue now excludes delivery fees (top box, daily summary, CSV, user directory).

# v8.7.0 - Privacy Policy & Terms page (EN/FR/AR), required accept box at sign-up (newsletter tick removed), policy screen for existing users at login, newsletter to all accounts (opt-out via link/profile).

# v8.6.0 - Blacklist system (phone / email / account) enforced by Firestore rules + new "Returned" order status, Block buttons and warnings in the admin. Publish the new firestore.rules!

# v8.5.0 - Newsletter system: opt-in at sign-up + profile, unsubscribe page/link, admin Newsletter tab (EN/FR/AR, coupon box, test send, batch sending, history), api/send-campaign.js. Publish the new firestore.rules!

# v8.4.2 - Lemon Cookie removed from the menu and the cart price list.

# v8.4.1 - price fix: Classic Brownie now 10 DH everywhere (the Add button and cart charged 15 DH while the card showed 10). Console warning if a menu button price ever differs from the cart price table.

# v8.4.0 - Order tracking page + codes, admin daily summary / baking list / print slips / CSV export, Brevo removed (Gmail only). Publish the new firestore.rules!

