# TrailLink: next ideas (2026-12-26)

For Claude Code on Jason's laptop: Jason will paste this in. Nothing here is approved to build yet unless Jason says so. Follow CLAUDE.md (build and test locally; push only when Jason says "publish").

## First: settle the setup

1. Two live addresses: GitHub Pages (jasoncowart.github.io/TrailLink, old Supabase project yxcyqbxzggpejldkmdqe, which is back with all data) and a Cloudflare Pages copy published on 2026-12-24, possibly pointing at the NEW empty Supabase project under Jason's second Supabase login. Check which database each uses and report. Default plan: keep the old Supabase project (it has all the data), pick one host, retire the other.
2. (Done 2026-12-26: Cloudflare worker, Mon + Thu) Add a weekly keep-awake ping so the free Supabase project never pauses again (it paused in Dec and locked us out).
3. (Done 2026-12-26) Remove `.github/workflows/tools.yml` (Jason disabled it on GitHub). "Trail data" workflow is disabled too; re-enable only with Jason.
4. (Done 2026-12-26: 024-security-tidy.sql and 025-lock-map-table.sql applied; the old spatial_ref_sys revoke had not taken effect, a trigger blocks changes now) Tidy the Supabase Security Advisor warnings in one migration: set search_path on functions (rider_items_stamp, count_confirmations, group_of_path, pin_of_path, ...), revoke public EXECUTE on SECURITY DEFINER functions that riders don't call directly (apply_hazard_vote, clear_position_..., count_confirmations, ...). Leave trail_speed_stats as is (intentional). spatial_ref_sys already had insert/update/delete revoked.
5. (Done 2026-12-26: matches NWS for all hours at 3 places; also fixed "0.0 in snow" and offline use after a single visit) Build locally and check the Weather Underground-style hourly charts in the weather sheet with real NWS data.

## Feature ideas (⭐ = Claude's top picks)

- (Done 2026-12-27; 027-back-by.sql and the push function applied; an overdue alert to a second person not tried yet) ⭐ Overdue alert: a rider sets a back-by time; reminder then, alert 30 minutes later by app notification (Jason's choice, no texts or email). People can follow a group from home: they see riders and chat, chat notifications only if they turn them on, overdue and SOS always.
- (Done 2026-12-27) "Stopped?" button on the map for rider status, and a Scenic stop option.
- (Done 2026-12-27; 028-quiet-chat.sql and the push function applied) Chat notifications off by default for everyone; SOS, Broke down, "Are you back?" and overdue always come through.
- ⭐ Real group test ride with 3-5 rigs.
- ⭐ App Store version (Capacitor): background GPS, auto-save to Photos, crash detection, Bluetooth for Meshtastic radios.
- Trail speeds phase 2: fastest Get me out by time, color trails by speed (crawl to cruise).
- (Done 2026-12-27) Daylight warning at the group's pace.
- (Done 2026-12-27) Rider status: one tap for Fuel stop / Lunch stop / Broke down on the group map.
- 3D maps and terrain (Jason, 2026-12-27): tilt the map to see hills and canyons, for looking and planning; flat map stays the default while riding. Needs a free height-tile source the app may load from the browser (the AWS terrain tiles refused it); try on a real iPhone for speed and battery. The same tiles could give offline climb charts for saved parks (never the whole country: Jason, 2026-12-27).
- (Done 2026-12-27) Ride planning: draw a route at home, see miles/time/climbing, share with the group.
- More states (AZ, NV, NM, ID...) with the Texas private-land rule where needed.
- Finish the Texas parks: Creekside Edge (Splendora), Escondido Draw, Rosita Flats, Trees Ranch, River Run, 281 Country Club.
- (Done 2026-12-27) One-tap offline download for a whole park or trail system.

## Menus (agreed with Jason 2026-12-27, tried out with web/sample/menus.html; nobody uses the app yet, so restructure freely)

- Each menu answers one question: Ride = what am I doing (record, Get me out, back-by, get ready: plan and offline maps, past rides); Group = who is with me; Trails = where can I go (search, parks, colors); Me = my things (Settings, pins, stats, badges, garage, account).
- Settings is one page. Things done on a ride stay on the map, in Ride or in Group. No pages inside pages.
- What the test showed: getting ready for a ride is looked for under Ride (also under Map); pins under Me; stop buttons in the chat too; what the colors mean under Trails.
- Order: (All published 2026-12-27) Settings, Me, Ride, Trails, Map sheet, map screen. Map screen: named buttons (Map, Center, Record), no Riders button, one Mark button for places and trail problems. Group page: riders first, rest under More; ready checklist moved to Ride, admin to Me > Account. Wording and flow pass over the whole app (built). Next: try it on real phones, the two-phone alert tests and a real ride.
- Looks (published 2026-12-27; Me > Settings > Look; first tried in web/sample/looks.html). Jason: keep all four, new riders start with Simple. The same buttons doing the same jobs, only the look changes. **Original = the layout published 2026-12-27 (commit 14294358). Jason: do not lose it; it must always stay a choice.** Others: Simple (clean map), Full (compass, radar, one strip), Big (gloves and sun). SOS and Mark keep their corners; alerts show in every look.
- Calling a rider (published 2026-12-28; `supabase/029-call-riders.sql` is applied): optional number in Me > Account, "Let my group call me" off until turned on, Call and Text on the rider card, Call on SOS and overdue alerts and beside someone in trouble. Only the current group sees it. 
- First-time welcome (published 2026-12-28): after the first sign-in on a phone, six short steps (name and phone number, location and the iPhone compass, safety alerts, group, look, what SOS and Mark do); all but the name can be skipped. iPhone and iPad in Safari are asked to add the Home Screen icon before signing in, because that app is a separate copy. Test it with `?pretend&welcome`; again from the bottom of Settings. "Compass off" shows on the map when the phone hasn't given it (one tap turns it on; also in the GPS sheet and Ready to ride?). Next: 3D maps.
- 3D terrain (sample 2026-12-28: `web/sample/3d.html`; Jason to judge). Heights: **Mapterhorn** `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` (terrarium, 512 px, US 10 m and finer; free also for commercial use, offline storage allowed, no rate limit, sources need attribution: link mapterhorn.com/attribution). Backup: AWS Terrain Tiles (same encoding, 256 px PNG). Measured: a 10-mile-around area to z12 adds about 3 to 7 MB; within about 10 ft of USGS. Use separate raster-dem sources for terrain and hillshade; set `elevation` in jumpTo when flying. The same tiles could replace the USGS lookup for climb charts (works offline). Only save what a rider asks for, never the whole country. **Decided (Jason, 2026-12-28): every offline save includes the hills, without asking;** areas saved before get an "Add 3D" button. Flat stays the normal map; nothing 3D loads until someone opens it. Smooth on his iPhone. **Published 2026-12-28:** 3D in the Map sheet (flat again when a ride gets going), "Fly it in 3D" on trails, plans and past rides, hills in every offline save, "Add 3D" for older areas, climb charts from the same tiles (also with no signal).

## UI/UX ideas (Jason asked for more map space in Nov)

- (Done 2026-12-26) ⭐ Clean ride screen: while moving, side buttons, status pill and strips fade after a few seconds; tap the map to bring them back.
- (Done 2026-12-26; shows route arrow and miles left, not separate turns) ⭐ Mounted-phone dashboard (sideways): big speed, heading, elevation, nearest rider, next Get me out turn.
- Fewer side buttons: merge Map / Center / Group into one floating button with a quick menu.
- Smaller controls in planning mode (stopped).
- Glove- and bump-friendly riding mode: fewer, bigger targets near the bottom edge.
- Sun mode: extra-high contrast and bold lines for direct sunlight.
- Choose your strips: pick which ride-screen strips show (elevation, group line, weather, speed) and their order.
- Favorites row: customizable row of most-used actions (record, regroup point, chat).
- Guided first run for new riders (sign in, Home Screen, GPS, offline map, join a group).
