# Brand asset generation script

`generate-brand-assets.js` writes every Wasal / وصل store/app image into
`mobile/assets/` from a hand-written SVG mark defined inline in the script —
no external image files, no design tool exports.

## What it generates

| File | Size | Alpha channel | Used for |
|---|---|---|---|
| `icon.png` | 1024×1024 | none (flattened) | `app.json` → `expo.icon` |
| `android-icon-foreground.png` | 1024×1024 | yes | `expo.android.adaptiveIcon.foregroundImage` |
| `android-icon-background.png` | 1024×1024 | none (flattened) | `expo.android.adaptiveIcon.backgroundImage` |
| `android-icon-monochrome.png` | 1024×1024 | yes | `expo.android.adaptiveIcon.monochromeImage` (Android 13+ themed icons) |
| `splash-icon.png` | 1024×1024 | yes | splash screen logo (overlaid on a background color configured elsewhere) |
| `favicon.png` | 48×48 | none (flattened) | `expo.web.favicon` |

The app icon and the adaptive-icon background are explicitly flattened onto
the cream color and re-encoded without an alpha channel — Apple rejects an
`icon.png` that carries an alpha channel even when every pixel in it is fully
opaque. The script verifies this itself (see "Verification" below).

## The mark

Two interlocking pill-shaped rings — dark ink (`#16160F`) and gold
(`#C98A2B`) — on a cream (`#F7F4EE`) background, reading as a link/connection
glyph. It matches the literal meaning of "Wasal / وصل" (to connect / to
arrive): a courier reaching a customer. Colors come from
`/home/jwan/delivery-workspace/SPEC_PALESTINE.md`'s required brand palette;
nothing else in the file is configurable at runtime.

All geometry is authored once in a 1024×1024 reference space (`REF`,
`CENTER`, `RING` constants at the top of the script). Every output file
renders from that same vector source at its target resolution — nothing is
upscaled from a small bitmap — so changing the mark means editing those
constants once.

## Running it

```bash
cd mobile
npm run generate:assets
```

Requires the `sharp` devDependency (already added to `mobile/package.json`).
Re-run this command any time the mark, colors, or sizes change instead of
hand-editing the PNGs in `mobile/assets/`.

## Verification

The script re-reads every file it writes with `sharp(...).metadata()` and
checks width, height, and whether the alpha channel is present/absent as
expected, printing `OK`/`FAIL` per file and exiting non-zero if any check
fails. This was run as part of JWA-41; see `TEAM_LOG.md` for the output.

## Not covered by this script

- It does not touch `app.json` — wiring the generated filenames into Expo's
  icon/adaptive-icon/splash config is out of scope here (tracked separately
  under the Wasal branding work).
- It does not validate the output against Apple/Google's automated asset
  checkers (App Store Connect, Play Console) — only against the
  width/height/alpha-channel rules described above.
