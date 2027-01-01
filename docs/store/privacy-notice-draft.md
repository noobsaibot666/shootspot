# Privacy notice: draft of the next version

**Draft, not published (2027-01-01).** The live text is `docs-site/src/content/docs/legal/privacy.md`, version `2026-10-21`. Written from the code as it is on `main`; it is not legal advice, and the lawyer review (HANDWORK 4.1) should cover it.

## What changed, and why

| Change                                                        | Where it comes from                                  |
| ------------------------------------------------------------- | ---------------------------------------------------- |
| Password added; email codes are only for a forgotten password | D-43, `services/api/src/auth.ts`                     |
| Automatic face blurring and house-number removal              | D-45, `services/worker/src/faces.ts`                 |
| Weather and terrain data from Open-Meteo                      | `services/api/src/weather/routes.ts`                 |
| Place search by Apple and Google; links to map apps           | `capture/pin.tsx`, `filters.tsx`, `records/[id].tsx` |
| Shoot dates, project notes, accuracy checks, blocked members  | migrations 010, 015, 016                             |
| IP address and browser type stored with a sign-in session     | `auth_sessions` table                                |
| Member website cookies and access tokens                      | D-44, `services/api/src/integrations/routes.ts`      |
| Viewfinder shots stay on the phone                            | D-46, D-48                                           |

## To settle before publishing

1. **Open-Meteo licence.** Owner, 2027-01-01: free services only, no paid plans. The free API is for non-commercial use; free apps without ads or subscriptions are among their examples for private or non-profit operators, and a business runs ShootSpot. Ask info@open-meteo.com whether that is fine. If not, move to a weather source that is free for businesses or remove the forecast.
2. **Open-Meteo credit.** Done in the code on 2027-01-01 (weather strip, terrain note, credits screen, website). Members see it with the next app build.
3. **Data export.** Completed in the code on 2027-01-01 (shoot dates, project notes, location notes and tags, accuracy checks, sessions, tokens). Live after the next worker deploy.
4. **For the lawyer:** the legal bases for face blurring, accuracy checks and blocks; the Swiss transfer wording; and whether all members must accept the notice again or only be informed. Privacy notices usually need information, not consent.
5. **Data-processing agreements.** The live notice says all providers work under one. The draft drops that claim, because it was not checked. Put it back for the providers where an agreement is signed.
6. **How long** technical logs and expired sign-in sessions are kept is not stated. Check it on the server and add it.

## To publish, once approved

1. Replace `[DATE]` and copy the text into `docs-site/src/content/docs/legal/privacy.md`; update `legal-drafts.md` and `privacy-declarations.md`.
2. Set the privacy version in `services/api/src/legal.ts`. Only new members are asked to accept it: the app shows the documents during onboarding only, and `onboarded` stays true afterwards (`services/api/src/me/routes.ts`). The comment in `legal.ts` and the note in `legal-drafts.md` say otherwise.
3. Publish the docs site first, then deploy the API (`tools/nas-deploy.sh api`), so the new text is online when new members see it.
4. Tell existing members, for example by email or with a notice in the app. Neither exists yet.

---

# Draft text

Version [DATE] · last updated [DATE]

ShootSpot is a location-scouting app for photographers and filmmakers. Our principle is that we publish **places, not people**. Nobody should be able to learn where a specific person goes.

## Who is responsible

Alan Alves, trading as expose.u (sole proprietorship)
Dudenstraße 24, 10965 Berlin, Germany
Email: [hello@expose-u.com](mailto:hello@expose-u.com)
Legal notice (Impressum): [expose-u.com/impressum](https://expose-u.com/impressum)

## What we process, and why

| Data                                                                     | Purpose                                                                                                                                                         | Legal basis (GDPR)                                                        |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Email address                                                            | Your account, and the 6-digit code we email you if you forget your password                                                                                     | Contract, Art. 6(1)(b)                                                    |
| Password                                                                 | Signing in. We store only a one-way hash, never the password itself                                                                                             | Contract, Art. 6(1)(b)                                                    |
| Name; optional display name, bio, portfolio link, social handle          | Your profile. Shown publicly only on locations where you turn on "show my name"                                                                                 | Contract, Art. 6(1)(b); consent for showing your name, Art. 6(1)(a)       |
| Photos, location pin, capture time, direction, scouting notes            | The location records you publish for other members                                                                                                              | Contract, Art. 6(1)(b)                                                    |
| Your device location while using the app                                 | Pinning a photo and showing locations near you. Not stored for browsing                                                                                         | Contract, Art. 6(1)(b). Optional: you can place the pin by hand           |
| Projects, saved and liked locations, shoot dates and project notes       | Your private lists, with the shoot dates and notes you add. Nobody else sees them, and there are no public like counts                                          | Contract, Art. 6(1)(b)                                                    |
| Faces in photos you publish                                              | Found automatically on our own server and blurred before the photo is published. We do not identify anyone or store face data, only how many faces were blurred | Legitimate interest in protecting the people in the picture, Art. 6(1)(f) |
| Your confirmation that a location is still accurate, or what changed     | Keeping locations up to date. Other members see the result, not who sent it                                                                                     | Legitimate interest in correct information, Art. 6(1)(f)                  |
| Members you block                                                        | Hiding their locations from you, and moderation                                                                                                                 | Legitimate interest in a safe service, Art. 6(1)(f)                       |
| Reports you file                                                         | Moderation                                                                                                                                                      | Legitimate interest in a safe service, Art. 6(1)(f)                       |
| Crash reports (no email, no user ID; coordinates removed)                | Fixing errors                                                                                                                                                   | Legitimate interest, Art. 6(1)(f)                                         |
| Technical logs and sign-in sessions (IP address, device or browser type) | Keeping you signed in, rate limits and abuse protection                                                                                                         | Legitimate interest, Art. 6(1)(f)                                         |
| Your acceptance of these documents (version and time)                    | Proof of consent                                                                                                                                                | Legal obligation, Art. 6(1)(c)                                            |

## Anonymous by default

Published locations are anonymous. The app and its servers never show who created a location unless you turn on "show my name" for that location. Showing your name links you to that place and the time you were there, and you can turn it off at any time. All photo metadata (such as GPS tags, camera serial numbers and owner names) is removed from published images. Moderators can see who created a location when they handle a report, and every such view is logged.

Published photos get a gentle automatic brightness and contrast balance. The original upload is deleted from our photo storage once the published versions are made.

**Faces are blurred** in published photos. Detection is automatic and can miss a face. If you see one, report the location and we will blur it or hide the photo. House numbers are removed from location names.

## What stays on your phone

Viewfinder shots, their notes, your camera and lens kits and the looks you import are never sent to us. They leave the app only when you export them, or as copies in your phone's photo library if _Save to camera roll_ is on. If that library syncs to a cloud service, the copies sync too.

## Member website

If you sign in at shootspot.expose-u.com, we set only the cookies needed to keep you signed in. There are no analytics or advertising cookies. Exact positions are not shown there.

## Connecting another application

On the member website you can create an access token for another application, such as the expose.u Portal. Whoever holds the token can read your email address, your projects with their dates and notes, and published locations. It cannot change anything. Nothing is shared this way unless you create a token, and you can revoke it there at any time.

## Who else receives data

We do not sell data, show ads, or track you across apps or websites. We use these service providers:

- **Brevo** (EU): sends the codes and service emails we send you.
- **Sentry** (EU region): crash reports, without your email or user ID.
- **Backblaze** (EU region): encrypted backups.
- **Cloudflare**: the secure connection to our server. It passes traffic through, including your IP address.
- **Google Maps** (Android) and **Apple Maps** (iOS): show the map. The map provider receives map requests from your device.
- **Apple** (iOS) and **Google** (Android) place search: when you search for a place or set a pin, your phone's own service turns the name into a position, or the position into a street and district.

Map and place-search providers act under their own privacy terms.

**Weather and terrain:** when you open a location, our server asks **Open-Meteo** (OpenMeteo GmbH, Switzerland) for the forecast and the height of the surrounding land. It sends the position of that location rounded to about 1 km. It does not send your name, account, IP address or your own position. The European Commission recognises Switzerland as providing adequate data protection.

If you tap a link to Apple Maps, Google Maps, Waze or the OpenAIP drone map, that service receives the position of the location you opened.

Our database, photos and backups are stored in the EU.

## How long we keep data

- **Your account, password hash, profile, projects, notes, likes, blocks and access tokens:** until you delete your account. Deletion takes effect after 7 days, and signing in during that time cancels it.
- **Copies of your data you request:** the download is available for 7 days.
- **Published locations:** they stay in ShootSpot anonymously after you delete your account. The link between you and them is deleted, and your name is removed from them.
- **Backups:** kept for up to 35 days, then they expire.
- **Records of consent:** kept as minimal evidence, without your profile.

## Your rights

You can access, correct, export, restrict or delete your data, object to processing based on legitimate interest, and withdraw consent at any time. In the app, use _Settings → Request my data_ and _Settings → Delete account_, or write to [hello@expose-u.com](mailto:hello@expose-u.com). You also have the right to complain to a data-protection supervisory authority.

## Age

ShootSpot is for people aged 18 and over.
