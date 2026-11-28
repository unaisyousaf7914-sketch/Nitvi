# Nitvi

<img src="build/icon.png" width="96" align="right" alt="Nitvi logo" />

**Nitvi** is a free, open-source video editor for **Windows** and **macOS**. It handles editing, VFX, color grading, audio mixing and export in one app.

## Features

| Page | What you can do |
|---|---|
| **Profiles** | "Who's editing?" picker at startup (Unais, Barera). Each person has their own greeting and project list. |
| **Home** | Create projects (8K by default; also 4K, 1080p, vertical 9:16, square…) with one-click quick starts. Reopen recent projects with thumbnails. |
| **Media** | Import files or whole folders, or drag and drop them. Preview clips and see codec info. Files Chromium can't play (ProRes, HEVC, AVI, MXF…) are converted to optimized media automatically. Hover a clip to skim through it. |
| **Edit** | Multi-track timeline with linked audio/video, trim, move, blade, split, ripple delete, snapping, markers, in/out marks, copy/paste, speed changes (10–400%), and undo/redo up to 200 steps. Titles, solid colors, adjustment clips and transitions (dissolve, dip, wipe, slide, zoom). Keyframes for zoom, position, rotation, opacity and volume. Move, scale and rotate clips directly in the viewer. |
| **Effects (VFX)** | GPU effects: chroma key (green screen) with eyedropper, matte choke, edge softness and matte view; garbage mask; drop shadow; Gaussian, motion and zoom blur; glow; color tint; digital glitch; luma key, pixelate, film grain, chromatic aberration, lens distortion, mirror, black & white, sepia, invert, posterize, retro TV scanlines, camera shake, edge detect. |
| **Color** | Lift / gamma / gain / offset wheels, curves (Y, R, G, B), exposure, contrast, saturation, hue, temperature, tint, shadows, highlights, vignette, sharpen, `.cube` 3D LUTs, copy/paste grades, bypass. Scopes: RGB parade, waveform, histogram, vectorscope. |
| **Audio** | Mixer with faders, pan, mute/solo and live meters. Per-clip low cut, 3-band EQ, compressor, noise reduction, reverb, normalize, and presets (Voice Enhance, Podcast…). |
| **Deliver** | Frame-accurate export to MP4 (H.264/H.265), ProRes 422 HQ, WebM, GIF, MP3 and WAV. Presets for YouTube 1080p/4K and social media. |

Also included: a built-in **Guide** (press `F1`), keyboard shortcuts, and autosave with crash recovery. Projects and exports are saved in `C:\Nitvi\media` (or `~/Nitvi/media` on Mac), which Nitvi creates for you.

## Run from source

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm start
```

## Build installers

```bash
npm run dist:win   # Windows installer (.exe) -> dist/
npm run dist:mac   # macOS disk image (.dmg) -> dist/  (must run on a Mac)
```

Pushing a tag such as `v0.1.0` to GitHub builds both installers automatically with GitHub Actions and attaches them to a release.

## Tech

Electron, WebGL2 (compositing, color and effects shaders), Web Audio (live mixing and effects), and FFmpeg (probing, optimized media, export) through `ffmpeg-static`.

## License

MIT. FFmpeg is bundled under the LGPL/GPL; see the ffmpeg-static package for details.
