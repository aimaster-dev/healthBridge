# Testing HealthBridge

Use Node.js 22.19.0 and the committed lockfile. Run commands from the directory containing package.json.

```sh
npm ci
npm run check
```

The first command downloads the dependencies. The second runs TypeScript checks, Vitest with jsdom, and the Vite production build. The second command works offline. It requires no Supabase account, API keys, webcam, or real patient records.

| Command | Scope |
| --- | --- |
| `npm run typecheck` | Strict TypeScript checks for the app, tests and Vite configurations |
| `npm test` | All automated tests, in one worker |
| `npm test -- spec/screens.test.tsx` | React interactions through the actual screen components |
| `npm test -- spec/baseline.test.ts` | Store operations, filters and date boundaries |
| `npm run build` | Production bundle in dist |

## Docker

Build the Linux amd64 image once. It includes Node and all locked dependencies. The CI workflow runs the second command with networking disabled.

```sh
docker build --platform linux/amd64 -t healthbridge-check .
docker run --rm --platform linux/amd64 --network none healthbridge-check
```

The image runs as the unprivileged node user. The Docker build excludes local environment files and credentials. On Apple Silicon, Docker Desktop can run the pinned amd64 image through emulation.

## Test boundaries

Tests render real React components and use the real Zustand stores. The test setup replaces Supabase with an in-memory client. The video room is stubbed at the component boundary. The suite checks login and logout navigation, profile joins, bookings, message history, public searches, and video-room entry. These checks do not validate production database permissions, real media devices, or external providers.

Use synthetic values such as `u1@example.invalid`. A test can set the current account with `fake.setUser`, dispatch events with `fake.emit`, and inspect query filters through `fake.queries`. Use `deferred<Result>()` from the fake to control response order. Reinitialize any store modified by a test before the next case. Never put production credentials in fixtures.

## Where requests originate

| Area | Files |
| --- | --- |
| Application and session setup | src/main.tsx, src/App.tsx, src/lib/store.ts, src/lib/supabase.ts |
| Sign-in and registration | Navbar.tsx, Login.tsx, Signup.tsx, DoctorRegistration.tsx |
| Visits and role-specific records | AppointmentBooking.tsx, Profile.tsx, AdminPanel.tsx, BestDoctors.tsx |
| Other consumers | Messaging.tsx, VideoCallPage.tsx, NewsSlider.tsx, MedicineSearch.tsx |

The component files in this table live under src/components. AdminPanel is tested directly because the current router does not expose an admin route.
