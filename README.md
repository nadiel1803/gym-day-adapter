<div align="center">

<img src="logo.svg" alt="Gym-Day Adapter logo" width="112" height="112" />

# Gym-Day Adapter

### Your Hevy routine, adapted for the day you actually have.

Less time. Busy gym. Low energy. Traveling.  
Gym-Day Adapter reshapes an existing Hevy routine around **today's time, energy, location and available equipment** — then shows exactly what changed and why before anything is saved.

<br />

[![Live demo](https://img.shields.io/badge/Live%20demo-Open%20app-1e7bff?style=for-the-badge&logo=vercel&logoColor=white)](https://gym-day-adapter.vercel.app/)
[![Hevy Labs](https://img.shields.io/badge/Hevy%20Labs-Utility-111827?style=for-the-badge)](https://www.hevyapp.com/labs/)
[![Tests](https://img.shields.io/badge/Tests-Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)](#-run-it-locally)
[![Privacy](https://img.shields.io/badge/Privacy-No%20workout%20database-16a34a?style=for-the-badge&logo=shield&logoColor=white)](https://gym-day-adapter.vercel.app/privacy.html)

<br />

<img src="docs/screenshots/01-home.png" alt="Gym-Day Adapter home screen" width="330" />

<br />
<br />

**[▶ Try the live app](https://gym-day-adapter.vercel.app/)** · **[Read the privacy policy](https://gym-day-adapter.vercel.app/privacy.html)** · **[Read the terms](https://gym-day-adapter.vercel.app/terms.html)**

<sub>Built for the Hevy Labs competition, Utility category. Independent project — not an official Hevy product.</sub>

</div>

---

## ✨ Why Gym-Day Adapter?

A planned workout rarely survives contact with a real day. The cable station is taken, the session has to fit into 45 minutes, or energy is lower than expected. Most people either improvise randomly or skip the workout.

Gym-Day Adapter keeps the intent of the original routine:

- 🛡️ **Protects the important work** — compound lifts and the only exercise for a muscle group are preserved first.
- 🔁 **Replaces before removing** — unavailable exercises get same-muscle alternatives ranked by movement pattern, equipment and recent history.
- ✂️ **Trims intelligently** — accessories lose sets or are removed before priority movements are touched.
- 🔍 **Explains every decision** — kept, replaced, reduced and removed exercises appear in a transparent before/after diff.
- ✅ **Requires approval** — a new routine is created in Hevy only after the user reviews and explicitly confirms.
- 🧾 **Never edits the original** — the adapted version is saved as a separate routine.

> The promise is simple: **the same training intent, adapted to the workout you can actually do today.**

---

## 📱 Screens

| Home | Today's context | Adaptation diff |
| :---: | :---: | :---: |
| <img src="docs/screenshots/01-home.png" alt="Home screen with routine choices and quick presets" width="260" /> | <img src="docs/screenshots/02-context.png" alt="Context screen with time, energy, location and unavailable equipment" width="260" /> | <img src="docs/screenshots/03-diff.png" alt="Adaptation diff showing kept, replaced and removed exercises with reasons" width="260" /> |
| Choose a routine or start from a quick preset. | Describe the time, energy, place and equipment available today. | Review every change, swap suggestions manually and confirm. |

<sub>Screenshots use the built-in fictional demo data. No real user workout data is shown.</sub>

---

## 🧭 How it works

```text
Connect Hevy or open the demo
            ↓
Choose an existing routine
            ↓
Set time · energy · location · unavailable equipment
            ↓
Review the explained adaptation diff
            ↓
Swap anything manually if needed
            ↓
Confirm → a new adapted routine is created in Hevy
```

### 1. 🏠 Home

See the day at a glance, open quick presets such as **30 minutes**, **busy gym**, **travel** and **low energy**, and reuse recent adaptations stored in the browser.

### 2. 🏋️ Workout

A guided three-step flow:

1. **Choose a routine** from Hevy or the fictional demo.
2. **Describe today** — available minutes, energy, gym/home/travel and equipment that cannot be used.
3. **Review the plan** — duration estimate, exercise-by-exercise diff, reasons, priority markers and manual replacements.

### 3. 👤 Profile

Manage the Hevy connection, switch between real routines and demo data, review permissions and privacy information, or disconnect.

---

## 🧠 Adaptation engine

The adaptation logic lives in [`adapter-core.js`](adapter-core.js) as a pure, testable module shared by the browser interface and the automated tests.

It considers:

| Signal | How it is used |
| --- | --- |
| ⏱️ Available time | Estimates session duration and reduces lower-priority work until the plan fits. |
| 🔋 Energy | Low energy trims accessories first while protecting priority movements. |
| 📍 Location | Gym, home and travel contexts influence suitable equipment and substitutions. |
| 🚧 Unavailable equipment | Infers equipment from exercise templates and names, then searches for alternatives. |
| 💪 Muscle groups | Replacements prioritize the same primary muscle and compatible secondary muscles. |
| 🧩 Movement pattern | Similar movement patterns rank above unrelated exercises for the same muscle. |
| 📈 Recent history | Frequently and recently performed exercises receive higher priority. |
| 🛡️ Exercise role | Compounds and unique-muscle exercises are protected; finishers are trimmed earlier. |

If the requested constraints cannot produce a safe fit, the interface says so and presents the closest protected plan instead of silently deleting the core of the workout.

---

## 🔐 Hevy connection and OAuth scopes

Gym-Day Adapter uses Hevy OAuth. The client secret stays on the server and is never sent to the browser.

| Scope | Why it is requested |
| --- | --- |
| `read-workout` | Read recent workout history to rank exercise priorities. |
| `modify-routine` | Read routines and create the approved adapted copy. |
| `read-exercise` | Read exercise templates and muscle groups for substitutions. |
| `read-profile` | Show the connected Hevy account. |

No scopes are requested for body measurements, editing workout history or creating custom exercises.

### Privacy by design

- 🔒 OAuth tokens are handled server-side in an encrypted, `HttpOnly`, `Secure`, `SameSite=Lax` session cookie.
- 🗄️ There is no database of user workouts or routines.
- 🚫 No cross-user rankings, benchmarks or analytics are built from Hevy data.
- 🤖 Hevy data is not used to train AI models.
- 🧹 Recent adaptation summaries are stored only in the user's browser and can be cleared.
- 📄 Full details: [Privacy Policy](https://gym-day-adapter.vercel.app/privacy.html) · [Terms](https://gym-day-adapter.vercel.app/terms.html)

---

## 🛠️ Tech stack

| Layer | Technology |
| --- | --- |
| Interface | HTML, CSS and vanilla JavaScript |
| Adaptation engine | Pure JavaScript module in `adapter-core.js` |
| Backend | Vercel serverless functions |
| Authentication | Hevy OAuth 2.0 with rotating refresh tokens |
| Session | Encrypted server-side session cookie |
| Tests | Node.js built-in test runner |
| Hosting | Vercel |

The interface follows a dark, mobile-first visual language inspired by modern training apps: black surfaces, strong white typography, blue actions and a bottom navigation bar on phones.

---

## 🚀 Run it locally

### Run the tests

```bash
npm test
```

The test suite covers the adaptation engine, routine payload validation, successful routine creation with mocks, free-plan routine-limit errors and other API failure states.

### Run the full app

Use the Vercel CLI so the serverless API routes run alongside the static interface:

```bash
vercel dev
```

Create a Hevy OAuth app in the Hevy developer portal and register this redirect URI for local development:

```text
http://localhost:3000/oauth/callback
```

Then create an uncommitted local environment file based on [`.env.example`](.env.example):

```bash
HEVY_CLIENT_ID=
HEVY_CLIENT_SECRET=
SESSION_SECRET=
HEVY_REDIRECT_URI=http://localhost:3000/oauth/callback
```

> ⚠️ Never commit real client secrets, session secrets or user tokens.

The production redirect URI is:

```text
https://gym-day-adapter.vercel.app/oauth/callback
```

---

## 🗂️ Project structure

```text
.
├── api/
│   ├── auth/
│   │   ├── login.js              # Starts Hevy OAuth
│   │   └── logout.js             # Clears the session
│   ├── hevy/
│   │   ├── create-routine.js     # Creates the approved adapted routine
│   │   └── data.js               # Loads profile, routines, exercises and history
│   ├── oauth/
│   │   └── callback.js           # Exchanges the OAuth code server-side
│   ├── _lib.js                   # Session, OAuth and Hevy API helpers
│   ├── _routine.js               # Payload validation and error mapping
│   └── session.js                # Session/configuration status
├── docs/
│   └── screenshots/
│       ├── 01-home.png
│       ├── 02-context.png
│       └── 03-diff.png
├── tests/
│   ├── adapter.test.mjs
│   └── create-routine.test.mjs
├── adapter-core.js               # Pure adaptation engine
├── index.html                    # Home, Workout and Profile screens
├── logo.svg
├── manifest.webmanifest
├── privacy.html
├── terms.html
└── vercel.json
```

---

## 🏆 Hevy Labs

Gym-Day Adapter was created for **Hevy Labs** in the **Utility** category: a practical tool for a problem Hevy users face before almost every session.

- 🌐 **Live app:** https://gym-day-adapter.vercel.app/
- 🎮 **Judge demo:** available without connecting an account, with clearly fictional data
- 📱 **Mobile-first:** designed to be used quickly inside the gym
- 🔎 **Explainable:** every adaptation includes a reason, not just a generated list
- 🙋 **User-controlled:** nothing is written to Hevy before explicit confirmation

---

## ⚠️ Honest limitations

- Gym-Day Adapter does not control a live workout inside the Hevy app; it adapts a routine before the session and creates a new routine after approval.
- Equipment inference depends on Hevy exercise templates and exercise names, so unusual custom exercises may need a manual swap.
- Creating a routine can be rejected if the user's Hevy plan has reached its routine limit. In that case, the app explains the limit, keeps the adapted plan on screen and leaves the original routine untouched.
- The demo uses fictional routines and history so judges and new users can test the complete flow without connecting an account.
- This is an independent competition project and is not affiliated with or endorsed by Hevy.

---

<div align="center">

<img src="logo.svg" alt="" width="54" height="54" />

### Train the plan you have. Adapt it to the day you got.

**[Open Gym-Day Adapter](https://gym-day-adapter.vercel.app/)**

</div>
