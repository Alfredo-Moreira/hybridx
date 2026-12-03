# 0013. Android first: Samsung Galaxy phones, Chrome and Samsung Internet

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

The owner uses only Android, specifically Samsung Galaxy phones and watches. The MVP had been written for "a phone" and mentioned iPhone and Apple Health in places. Which platform does the app design, test and document for, and what does that change?

## Decision drivers

- The only user is on Samsung Android, so that is where the MVP must work well on day one.
- Gym use: the screen locks between sets, the signal is poor, and hands are busy.
- Android browsers can do things iOS Safari can't (screen wake lock, vibration, an install prompt), and they also have gaps: they cannot decode HEIC photos.
- Keep the app a PWA ([ADR-0008](0008-pwa-offline-first-logging.md)): no native app or app store in the MVP.

## Considered options

1. **Android first** (Samsung Galaxy, Chrome and Samsung Internet), still a standards-based PWA that works elsewhere.
2. Platform-neutral: design for the common subset of Android and iOS.
3. A native Android app.

## Decision outcome

Chosen option: **1. Android first**, because it serves the only user and lets the app use what Android browsers offer.

What it means:

| Area        | Rule                                                                                                                                                                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browsers    | Chrome for Android and Samsung Internet (both Chromium). Others aren't tested.                                                                                                                                                                              |
| Tests       | Playwright runs as a **Galaxy S24** (Chromium, 360 × 780 CSS px), the narrowest current Galaxy width. Layouts must fit 360 px.                                                                                                                              |
| Install     | Chrome and Samsung Internet fire `beforeinstallprompt`: Today shows a dismissible "Install" card and Settings has an "Install the app" card. Where there's no prompt, Settings shows the menu path for the browser in use.                                  |
| Screen on   | A workout in progress holds a **screen wake lock**, so the rest timer keeps counting and can vibrate at zero (Android pauses both when the screen is off). It is released when the workout ends, and taken again when the app comes back to the foreground. |
| Vibration   | The rest timer vibrates at zero (supported on Android).                                                                                                                                                                                                     |
| Dark mode   | The app is dark only and declares `color-scheme: dark` (meta tag and CSS), so Samsung Internet's dark mode leaves its colours alone. How well Samsung Internet respects the declaration varies by version; the phone test checks it.                        |
| Photos      | Samsung Camera can save HEIC ("High efficiency pictures"), which Android browsers can't decode. The app detects HEIC by its file header and explains how to switch the camera to JPEG; nothing is uploaded. No HEIC decoder is bundled.                     |
| Health data | Phase 2 targets **Samsung Health through Health Connect**, not Apple Health. A PWA can't read Health Connect, so that needs a small companion (an Android app or an automation app) or Samsung Health's data export. Decided in its own ADR.                |
| Watch       | Galaxy Watch values (VO2max, resting HR) are typed in for the MVP: the comparison card's watch field and the check-in's resting HR.                                                                                                                         |

### Consequences

- **Good:** the workout screen stays usable between sets; installing takes one tap; photo failures explain themselves.
- **Good:** tests run at the width and engine of the real phone.
- **Bad:** iPhone users get no special care. The app still works there as a standard PWA, but it isn't tested.
- **Bad:** a held wake lock uses some battery during a workout. It only applies while a workout is open.

## Pros and cons of the options

### Android first

- Good, because it matches the only user's devices and gym routine.
- Bad, because iOS-specific gaps (no install prompt, no vibration) are no longer tracked.

### Platform-neutral

- Good, because it keeps options open for a future second user.
- Bad, because it leaves Android features unused for a user who will never need iOS.

### Native Android app

- Good, because it could read Health Connect directly and run timers in the background.
- Bad, because it adds a second codebase, signing and updates for one user; the PWA covers the MVP. Revisit for Health Connect in phase 2.

## More information

- Supersedes nothing. [ADR-0005](0005-single-user-password-auth.md) mentions iOS and Android installs; that still holds, with Android now the tested platform.
- Samsung Internet dark mode and `color-scheme`: [Samsung developer blog](https://developer.samsung.com/internet/blog/en/2020/12/15/dark-mode-in-samsung-internet). HEIC support in browsers: [caniuse](https://caniuse.com/heic).
- Revisit if a second user on iOS appears, or when phase 2 needs Health Connect.
