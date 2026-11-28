# studio-meltlight-v2

MeltLight portfolio v2 — text-main redesign of https://studio.meltlight.art

- Copy is unchanged from the current site. No temple / exploration motif.
- Design: typography and motion carry the page (Archivo Variable + Cormorant Garamond, both free / OFL).
- Motion spec: see the design notes in the MeltLight portfolio renewal goal (motion spec v2).
  - Hero: the lines begin compressed and the leading opens — the "distance" the copy
    names literally appears; `between` arrives last, naming the opened gap.
    Scrolling widens the line spacing further, so the reader travels the distance.
  - Atmos: a full-screen section whose background IS the weather — the live
    Kushiro temperature (JMA AMeDAS, station 19432, no key) drives the color
    field (violet -> indigo -> amber, after the real Atmos TEMP_STOPS) and
    appears as giant background typography; humidity and wind cycle beside it.
    Refreshes every 10 min while visible; falls back to the
    "—° / Receiving observation" state on any failure.
  - Flowgen: editor + terminal stage that auto-types code and slash commands
    (`/design` → code → `/security` → `/test` → `/debug`) in a ~7s scripted loop.
- Stack: Astro + React islands (`client:visible` only for the two work stages). No WebGL.

## Develop

```sh
npm install
npm run dev
```

## Build

```sh
npm run build   # outputs dist/
npm run preview
```
