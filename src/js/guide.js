// Built-in user guide.
import { $, el } from './util.js';
import { ICON } from './icons.js';

const k = (s) => `<kbd>${s}</kbd>`;

const SECTIONS = [
  {
    id: 'start', title: 'Getting started', icon: 'home', html: `
<p>Nitvi is a video editor for Windows and Mac. You can edit, color grade, mix audio and export videos, all in one app.</p>
<h3>Your first video in 5 steps</h3>
<ol>
  <li><b>Create a project</b> on the Home screen. Pick a name, a resolution (for example 1080p, or 9:16 vertical for TikTok/Reels/Shorts) and a frame rate.</li>
  <li><b>Import media</b> with the <b>Import</b> button (${k('Ctrl+I')}), or drag files from your computer onto the window.</li>
  <li><b>Build your edit</b>: drag clips from the Media Pool onto the timeline, or double-click a clip to add it to the end.</li>
  <li><b>Polish it</b>: trim clips, add titles and transitions, grade colors on the <b>Color</b> page, and balance sound on the <b>Audio</b> page.</li>
  <li><b>Export</b> on the <b>Deliver</b> page: pick a preset such as <i>YouTube 1080p</i> and press <b>Render</b>.</li>
</ol>
<h3>The five pages</h3>
<p>Switch pages with the bar at the bottom of the window, or with ${k('Shift+1')} to ${k('Shift+6')}.</p>
<ul>
  <li><b>Media</b>: browse, preview and organize your files.</li>
  <li><b>Edit</b>: the timeline, where you cut and arrange your video.</li>
  <li><b>Color</b>: color wheels, curves, LUTs and video scopes.</li>
  <li><b>Audio</b>: mixer with faders, pan, mute/solo and level meters.</li>
  <li><b>Deliver</b>: export to MP4, H.265, ProRes, WebM, GIF, MP3 or WAV.</li>
</ul>
<h3>Where your files are saved</h3>
<p>Projects and exports are saved in <code>C:\\Nitvi\\media</code> on Windows (or <code>~/Nitvi/media</code> on Mac). Nitvi creates this folder for you. Optimized copies of hard-to-play files go in its <code>Optimized Media</code> subfolder.</p>
<p>Nitvi also saves a recovery copy of your work every 30 seconds. If the app closes unexpectedly, it offers to restore it the next time you start it.</p>`
  },
  {
    id: 'media', title: 'Importing media', icon: 'media', html: `
<p>Nitvi accepts most video, audio and image files: MP4, MOV, MKV, WebM, AVI, MXF, MTS, MP3, WAV, AAC, FLAC, PNG, JPG and more.</p>
<ul>
  <li>Click <b>Import</b> or drag files onto the window.</li>
  <li>New projects are 8K (7680×4320) by default. Change it any time in <b>Settings</b>; smaller clips are scaled to fit.</li>
  <li><b>Import Folder</b> (the folder button, or ${k('Ctrl+Shift+I')}) brings in every media file inside a folder and its subfolders.</li>
  <li>Use the slider under the Media Pool to make thumbnails bigger or smaller. Hover a video thumbnail to skim through it.</li>
  <li>Files the player cannot decode directly (for example ProRes, HEVC, AVI or MXF) are converted to an <b>optimized</b> copy automatically. Your export still uses the original file's audio.</li>
  <li>Right-click a clip for: <i>Append to timeline</i>, <i>Insert at playhead</i>, <i>Generate optimized media</i>, <i>Reveal in folder</i>, <i>Remove</i>.</li>
  <li>On the <b>Media</b> page, click a clip to preview it and see its details (codec, resolution, frame rate).</li>
</ul>`
  },
  {
    id: 'edit', title: 'Editing on the timeline', icon: 'edit', html: `
<h3>Adding clips</h3>
<ul>
  <li>Drag a clip from the Media Pool onto a track. Videos with sound create a <b>linked</b> video and audio clip.</li>
  <li>Dropping a clip on top of other clips <b>overwrites</b> that part of the timeline.</li>
</ul>
<h3>Tools</h3>
<ul>
  <li><b>Select</b> (${k('A')}): click to select, drag to move, drag the clip edges to trim. Drag on an empty area to select several clips. Hold ${k('Shift')} or ${k('Ctrl')} to add to the selection.</li>
  <li><b>Blade</b> (${k('B')}): click a clip to cut it at that point.</li>
  <li><b>Split</b> (${k('Ctrl+B')}): cuts the selected clips (or every clip) at the playhead.</li>
</ul>
<h3>Useful buttons</h3>
<ul>
  <li><b>Delete</b> (${k('Del')}) removes clips. <b>Ripple Delete</b> (${k('Shift+Del')}) also closes the gap.</li>
  <li><b>Link</b> (${k('Ctrl+L')}) links or unlinks video and audio. ${k('Alt')}+click selects one half only.</li>
  <li><b>Snap</b> (${k('N')}) makes clips stick to edges, markers and the playhead.</li>
  <li><b>Ripple</b> mode: trimming a clip moves the clips after it.</li>
  <li><b>Marker</b> (${k('M')}): double-click a marker to name it, right-click to change its color.</li>
  <li><b>+V / +A</b> add tracks. Right-click a track header to delete it. Track buttons hide, lock, mute or solo tracks.</li>
</ul>
<h3>Navigating</h3>
<ul>
  <li>${k('Space')} play/pause, ${k('J')} ${k('K')} ${k('L')} to shuttle backward, stop and forward (press again to go faster).</li>
  <li>${k('←')} ${k('→')} move one frame (with ${k('Shift')}: one second). ${k('↑')} ${k('↓')} jump between edit points.</li>
  <li>${k('Ctrl')}+mouse wheel or ${k('+')} ${k('-')} to zoom the timeline, ${k('Shift+Z')} to fit everything.</li>
  <li>${k('I')} and ${k('O')} set in and out marks (used by loop playback and by "Render In to Out").</li>
</ul>`
  },
  {
    id: 'inspector', title: 'Inspector, speed & keyframes', icon: 'settings', html: `
<p>Select a clip to edit it in the <b>Inspector</b> on the right of the Edit page.</p>
<ul>
  <li><b>Transform</b>: zoom, position, rotation, flip. You can also drag the clip directly in the viewer, or hold ${k('Alt')} and scroll over the viewer to zoom it.</li>
  <li><b>Cropping</b>: crop each side of the picture.</li>
  <li><b>Composite</b>: opacity and blend mode (Normal, Add, Screen, Multiply).</li>
  <li><b>Speed</b>: 10% to 400%. Right-click a clip for quick speed presets.</li>
  <li><b>Audio</b>: volume in dB, pan, fade in and fade out.</li>
</ul>
<h3>Animating with keyframes</h3>
<ol>
  <li>Move the playhead to where the animation should start.</li>
  <li>Click the small diamond next to a value (Zoom, Position, Rotation, Opacity or Volume). It turns orange.</li>
  <li>Move the playhead and change the value. Nitvi adds a new keyframe automatically.</li>
</ol>
<p>Keyframes show as small yellow diamonds on the clip. Click the diamond again to delete the keyframe at the playhead.</p>`
  },
  {
    id: 'titles', title: 'Titles, transitions & effects', icon: 'title', html: `
<h3>Titles</h3>
<p>Click <b>Title</b> under the Media Pool (${k('Ctrl+T')}). Nitvi adds a title at the playhead on the top video track. In the Inspector you can change the text, font, size, color, outline, shadow and background box.</p>
<h3>Transitions</h3>
<p>In the Inspector under <b>Video Transitions</b>, set an <i>In</i> and <i>Out</i> duration and pick a type: Cross dissolve, Dip, Wipe, Slide or Zoom. For a cross dissolve between two clips, put them on different tracks so they overlap, then fade in the top clip.</p>
<h3>Generators</h3>
<ul>
  <li><b>Solid</b>: a full-screen color, handy for backgrounds or a fade to color.</li>
  <li><b>Adjustment</b>: an empty clip that applies its color grade to everything below it. Grade it on the Color page.</li>
</ul>`
  },
  {
    id: 'pro-edit', title: 'Pro editing tools', icon: 'trim', html: `
<h3>Trim tool (${k('T')})</h3>
<ul>
  <li><b>Roll</b>: drag the line between two clips to move the cut point. The total length stays the same.</li>
  <li><b>Slip</b>: drag the middle of a clip to show a different part of its source without moving it.</li>
  <li><b>Slide</b>: drag a clip's name bar to move it between its neighbors, which adjust to fit.</li>
  <li><b>Ripple</b>: drag an outer edge to trim it; everything after it moves along.</li>
</ul>
<h3>Timelines and compound clips</h3>
<ul>
  <li>The drop-down at the left of the timeline toolbar switches timelines. Its <b>⋯</b> menu creates, duplicates, renames and deletes them.</li>
  <li>Select clips and press ${k('Alt+C')} to make a <b>compound clip</b>. Double-click it to edit inside; right-click → <i>Decompose</i> to break it apart.</li>
</ul>
<h3>Multicam</h3>
<ul>
  <li>Use ⋯ → <i>Create multicam from camera angles</i>. Nitvi syncs 2–4 cameras by their sound.</li>
  <li>With the <b>Multicam</b> grid on, press Play and then ${k('1')}–${k('4')} to cut between angles live.</li>
</ul>
<h3>Smooth playback</h3>
<ul>
  <li><b>Proxy</b> (top of the viewer) plays small copies of large videos. Exports always use the originals.</li>
  <li><b>Playback quality</b> Half or Quarter speeds up heavy effects while editing.</li>
</ul>`
  },
  {
    id: 'vfx-pro', title: 'Masks, planar tracking & 3D', icon: 'adjust', html: `
<ul>
  <li><b>Drawn masks</b>: Inspector → <i>Masks (rotoscoping)</i> → <b>+ Draw mask</b>. Click points in the viewer and click the first point to close. <i>Edit shape</i> at another time adds a shape keyframe, so the mask can follow moving things.</li>
  <li><b>Planar tracker</b>: Inspector → <i>Tracking &amp; Stabilization</i> → <b>Track a surface</b>, then click 4 corners. Then <b>Pin onto it</b> any image, video or title to replace a screen or sign in perspective.</li>
  <li><b>3D tilt</b>: Transform → <i>3D tilt X / Y</i> turns any clip in perspective (keyframeable).</li>
  <li><b>3D text</b>: select a title → <i>3D text</i> → <b>Make it 3D</b>.</li>
  <li><b>Particles</b>: the <b>Particles</b> button under the Media Pool adds snow, rain, sparks, confetti, dust, bokeh or fireflies.</li>
  <li><b>Merge node</b> (Fusion): layers a second image or video over or under the clip.</li>
</ul>`
  },
  {
    id: 'fusion', title: 'Fusion (node compositing)', icon: 'nodes', html: `
<p>The <b>Fusion</b> page (${k('Shift+3')}) shows the selected clip as a <b>node tree</b>: <i>MediaIn → Transform → effects → ColorCorrector → MediaOut</i>. The viewer shows the result.</p>
<ul>
  <li><b>Add a tool</b>: click a tool in the toolbar, right-click the node area, or press ${k('Shift+Space')} and type to search, then ${k('Enter')}.</li>
  <li><b>Edit a node</b>: click it; its controls appear in the Node Inspector on the right.</li>
  <li><b>Bypass a node</b>: double-click it (its wire turns gray). <b>Delete a node</b>: select it and press ${k('Delete')}.</li>
  <li><b>Move around</b>: drag nodes to arrange them, drag the background to pan, and use the mouse wheel to zoom.</li>
</ul>
<p>Nodes run one after another in a chain. A <b>Merge</b> node brings in a second image or video over or under the clip; for more layers, use separate video tracks.</p>`
  },
  {
    id: '3d', title: '3D Modeling Lab', icon: 'cube', html: `
<p>A <b>3D Scene</b> is a clip on the timeline. Open the <b>3D</b> page (or Home → 3D Modeling Lab) and click <b>New 3D Scene</b>.</p>
<ul>
  <li><b>Add ▸</b> shapes, 3D text, lights, <b>Import model</b> (.glb, .gltf, .obj from Blender) or <b>Get free 3D models online</b>.</li>
  <li>${k('G')} move · ${k('R')} rotate · ${k('S')} scale · ${k('Shift+D')} duplicate · ${k('X')} delete · ${k('F')} frame · ${k('0')} camera view · ${k('I')} keyframe.</li>
  <li>Left-drag orbit, right-drag pan, wheel zoom. <b>Set camera</b> uses the current view for the render.</li>
  <li>Materials: color, metallic, roughness, glow and presets (Plastic, Metal, Chrome, Gold, Glass, Rubber).</li>
</ul>`
  },
  {
    id: 'labs', title: 'Picture, Design, Animation and Cartoon Labs', icon: 'image', html: `
<p>Open from <b>Home → Labs</b>. One layered canvas with four modes (switch at the top):</p>
<ul>
  <li><b>Picture</b>: 11 brushes, eraser ${k('E')}, fill ${k('G')}, 2D shapes ${k('U')} (50+ with settings, fills and effects), 3D shapes ${k('3')}, 3D doodle ${k('D')}, stickers, effects and lighting, crop ${k('C')}, picker ${k('I')}, magic background removal.</li>
  <li><b>Design</b>: templates for every format, photo frames, text styles, brand kit, smart guides.</li>
  <li><b>Cartoon</b>: build characters (face, hair, clothes, pose, expression) that blink, talk and walk; animated backgrounds; speech bubbles and comic words; frame-by-frame flip-books with onion skin; cartoon effect for photos.</li>
  <li><b>Animation</b>: keyframes ${k('K')} and presets on a timeline; export MP4, see-through WebM or GIF.</li>
  <li>Photos from file, <b>Camera</b> (webcam) or <b>Online</b> (free photos). Canvas up to 16K.</li>
  <li>${k('Ctrl+Z')}/${k('Ctrl+Y')} undo/redo, History tab, ${k('Ctrl+S')} save design, ${k('Ctrl+E')} export, ${k('Space')} pan (play in Animation).</li>
</ul>
<p>Files go to <code>C:\\Nitvi\\media\\Pictures</code> and <code>C:\\Nitvi\\media\\Animations</code>.</p>`
  },
  {
    id: 'maker', title: 'Project Maker, assets and formats', icon: 'wand', html: `
<p><b>Project Maker</b> (Home) builds a whole edit from your media and music: pick the format (YouTube, Shorts/Reels/TikTok, Facebook, X, WhatsApp Status, slideshow, film) and a style.</p>
<p><b>Free assets online</b> (Home, Labs, 3D page): photos from Openverse and CC0 3D models from Poly Haven, saved in <code>C:\\Nitvi\\media\\Assets</code> with their credits.</p>
<p><b>Camera</b>: the camera button in the Media Pool takes a photo straight into your project.</p>
<p><b>16K</b> (15360×8640) is available for projects, Labs and export (H.265; rendered at half size on the GPU and upscaled with Lanczos).</p>`
  },
  {
    id: 'tracking', title: 'Tracking & stabilization', icon: 'select', html: `
<h3>Stabilize shaky footage</h3>
<ol>
  <li>Select a video clip. In the Inspector, open <b>Tracking & Stabilization</b>.</li>
  <li>Choose <b>Smoothness</b> (higher is steadier but zooms in a little) and press <b>Stabilize clip</b>.</li>
  <li>Nitvi analyzes the camera motion, then renders a steady copy into <code>C:\\Nitvi\\media\\Stabilized Media</code> and swaps it into your timeline. The original stays in the Media Pool, and ${k('Ctrl+Z')} undoes the swap.</li>
</ol>
<h3>Track a moving object</h3>
<ol>
  <li>Put the playhead on a frame where the object is clearly visible, and select the clip.</li>
  <li>Press <b>Track an object…</b>, then drag a box around something with clear detail (a face, a logo, a sign).</li>
  <li>Nitvi follows it frame by frame to the end of the clip. The blue path in the viewer shows the track.</li>
</ol>
<h3>Use the track</h3>
<ul>
  <li><b>Make follow</b>: pick a title, image or other clip and press <b>Attach</b>. It now moves with the object.</li>
  <li><b>Blur tracked area</b> or <b>Pixelate (censor)</b>: adds a blurred copy whose mask follows the object. Great for hiding faces or license plates.</li>
  <li>Any <b>Garbage Mask</b> effect can also follow the track: turn on <i>Follow motion track</i>.</li>
</ul>`
  },
  {
    id: 'vfx', title: 'VFX & green screen', icon: 'adjust', html: `
<p>Open the <b>Effects</b> tab above the Media Pool. Drag an effect onto a clip, or select a clip and double-click the effect. Every effect shows up in the Inspector, where you can tune it, switch it off, reorder it or remove it.</p>
<h3>Green screen in 6 steps</h3>
<ol>
  <li>Put your background (video or picture) on <b>V1</b> and the green-screen clip on <b>V2</b> above it.</li>
  <li>Drag <b>Chroma Key (Green Screen)</b> onto the V2 clip.</li>
  <li>Click <b>Pick</b> next to <i>Key color</i>, then click the green in the viewer.</li>
  <li>Raise <b>Similarity</b> until the green is gone. Use <b>Smoothness</b> and <b>Edge softness</b> for natural edges.</li>
  <li>Turn on <b>Show matte</b>: white is kept, black is removed. Fix gray holes with <b>Matte choke</b>, then turn it off again.</li>
  <li>Use <b>Spill removal</b> to clean green reflections, and add a <b>Garbage Mask</b> to cut away lights or stands at the edges.</li>
</ol>
<h3>All effects</h3>
<ul>
  <li><b>Keying</b>: Chroma Key, Luma Key, Garbage Mask (rectangle or ellipse, feather, invert).</li>
  <li><b>Blur</b>: Gaussian, Motion (directional), Zoom (radial).</li>
  <li><b>Light</b>: Glow, Drop Shadow (great for titles and keyed people).</li>
  <li><b>Lens & transform</b>: Lens Distortion, Chromatic Aberration, Mirror, Camera Shake.</li>
  <li><b>Color</b>: Black & White, Sepia, Invert, Color Tint, Posterize.</li>
  <li><b>Stylize & film</b>: Pixelate, Edge Detect, Film Grain, Retro TV, Digital Glitch.</li>
</ul>
<p>Tip: put effects on an <b>Adjustment</b> clip to apply them to every track below it at once.</p>`
  },
  {
    id: 'color', title: 'Color grading', icon: 'color', html: `
<p>The <b>Color</b> page grades the clip under the playhead (or the clip you pick in the strip at the bottom).</p>
<ul>
  <li><b>Lift / Gamma / Gain / Offset wheels</b> tint the shadows, midtones, highlights or the whole image. Drag the dot (hold ${k('Shift')} for fine control), use the slider under each wheel for brightness, and double-click a wheel to reset it.</li>
  <li><b>Curves</b>: click to add points and drag them. Y is brightness; R, G and B change single colors. Double-click a point to delete it.</li>
  <li><b>Sliders</b>: exposure, contrast, pivot, saturation, hue, temperature, tint, shadows, highlights, vignette and sharpen. Double-click a label to reset it.</li>
  <li><b>LUTs</b>: load any <code>.cube</code> 3D LUT and blend it with <i>LUT mix</i>.</li>
  <li><b>Copy Grade / Paste Grade</b> applies the same look to other clips. <b>Bypass</b> shows the original for comparison.</li>
</ul>
<h3>Scopes</h3>
<p>Use the scopes to judge the image objectively: <b>RGB Parade</b> (balance of red, green and blue), <b>Waveform</b> (brightness), <b>Histogram</b> and <b>Vectorscope</b> (saturation and hue; skin tones should sit near the orange line).</p>`
  },
  {
    id: 'audio', title: 'Audio mixing', icon: 'audio', html: `
<ul>
  <li>Each audio track has a <b>fader</b> (volume), a <b>pan</b> control and <b>M</b>ute / <b>S</b>olo buttons. The <b>Master</b> fader controls the overall level.</li>
  <li>Meters show the level while playing. Keep the loudest parts below the red zone.</li>
  <li>Double-click a fader to set it back to 0 dB.</li>
  <li>Clip-level volume, pan and fades are in the Inspector on the Edit page. Volume can also be keyframed.</li>
</ul>`
  },
  {
    id: 'deliver', title: 'Exporting (Deliver)', icon: 'deliver', html: `
<ol>
  <li>Open the <b>Deliver</b> page (${k('Ctrl+E')}).</li>
  <li>Choose a preset: <i>H.264 Master</i>, <i>YouTube 1080p/4K</i>, <i>Social 720p</i>, <i>H.265</i>, <i>ProRes 422 HQ</i>, <i>WebM</i>, <i>GIF</i> or <i>Audio only</i>.</li>
  <li>Adjust the file name, resolution, quality and range (entire timeline or In to Out).</li>
  <li>Press <b>Render</b>. The save window opens in <code>C:\\Nitvi\\media</code>.</li>
</ol>
<p>Nitvi renders every frame exactly as you see it in the viewer, including color grades, titles and transitions, and mixes all audio tracks. When the render finishes, click <b>Show in folder</b>.</p>`
  },
  {
    id: 'keys', title: 'Keyboard shortcuts', icon: 'select', html: `
<table class="kt">
${[
    ['Space', 'Play / pause'], ['J / K / L', 'Shuttle reverse / stop / forward'], ['← / →', 'Previous / next frame'], ['Shift + ← / →', 'Back / forward one second'],
    ['↑ / ↓', 'Previous / next edit point'], ['Home / End', 'Start / end of timeline'], ['I / O', 'Mark in / out'], ['Alt+X', 'Clear in / out'],
    ['A / T / B', 'Select / Trim / Blade tool'], ['Alt+C', 'Create compound clip'], ['1 - 4', 'Cut to camera angle (multicam)'], ['Ctrl+B', 'Split at playhead'], ['Delete', 'Delete selected'], ['Shift+Delete', 'Ripple delete'],
    ['Ctrl+C / X / V', 'Copy / cut / paste clips'], ['Ctrl+A', 'Select all clips'], ['Ctrl+L', 'Link / unlink'], ['D', 'Enable / disable clip'],
    ['M', 'Add marker'], ['N', 'Snapping on/off'], ['+ / -', 'Zoom timeline'], ['Shift+Z', 'Zoom to fit'], ['Esc', 'Deselect'],
    ['Ctrl+T', 'Add title'], ['Shift+T', 'Add subtitle at playhead'], ['F1 / F2', 'Guide / Course'], ['Ctrl+I', 'Import media'], ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'], ['Ctrl+S', 'Save'], ['Ctrl+E', 'Deliver page'],
    ['Shift+1 … 6', 'Media / Edit / Fusion / Color / Audio / Deliver']
  ].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}
</table>
<p class="muted">On a Mac, use ${k('Cmd')} instead of ${k('Ctrl')}.</p>`
  },
  {
    id: 'tips', title: 'Tips & troubleshooting', icon: 'adjust', html: `
<ul>
  <li><b>Playback is choppy?</b> Right-click the clip in the Media Pool and choose <i>Generate optimized media</i>, or set the viewer to 50%.</li>
  <li><b>Media offline (red outline)?</b> The file was moved or deleted. Put it back in its original location and reopen the project.</li>
  <li><b>Vertical video</b>: open Settings and choose <i>Vertical 9:16</i>.</li>
  <li><b>Undo anything</b> with ${k('Ctrl+Z')}. Nitvi keeps up to 200 steps.</li>
  <li><b>Exports are slow?</b> Use the <i>Fast</i> encoder speed, or a lower resolution for drafts.</li>
</ul>`
  }
];

let current = 'start';

// Plain-text version of the guide
export function guideText(sectionId) {
  const list = sectionId ? SECTIONS.filter((s) => s.id === sectionId) : SECTIONS;
  const strip = (h) => h.replace(/<li>/g, '\n- ').replace(/<\/(p|h3|ol|ul|tr|table)>/g, '\n').replace(/<td>/g, ' | ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return list.map((s) => `## ${s.title} [${s.id}]\n${strip(s.html)}`).join('\n\n');
}
export const guideSections = () => SECTIONS.map((s) => ({ id: s.id, title: s.title }));

export function openGuide(section) {
  if (section) current = section;
  const root = $('#guide');
  root.innerHTML = '';
  const nav = el('nav', { class: 'guide-nav' },
    el('div', { class: 'guide-brand' }, el('img', { src: 'icon.png' }), el('div', {}, el('b', {}, 'Nitvi Guide'), el('div', { class: 'muted' }, 'Learn the basics in minutes'))));
  for (const s of SECTIONS) {
    const b = el('button', { class: s.id === current ? 'active' : '', onclick: () => openGuide(s.id) });
    b.innerHTML = (ICON[s.icon] || '') + `<span>${s.title}</span>`;
    nav.appendChild(b);
  }
  const sec = SECTIONS.find((s) => s.id === current) || SECTIONS[0];
  const idx = SECTIONS.indexOf(sec);
  const body = el('article', { class: 'guide-body' });
  body.innerHTML = `<h2>${sec.title}</h2>${sec.html}`;
  const navBtns = el('div', { class: 'guide-pager' },
    idx > 0 ? el('button', { onclick: () => openGuide(SECTIONS[idx - 1].id) }, '← ' + SECTIONS[idx - 1].title) : el('span'),
    idx < SECTIONS.length - 1 ? el('button', { class: 'primary', onclick: () => openGuide(SECTIONS[idx + 1].id) }, SECTIONS[idx + 1].title + ' →') : el('span'));
  body.appendChild(navBtns);
  const close = el('button', { class: 'guide-close', title: 'Close (Esc)', onclick: closeGuide }, '✕');
  root.append(nav, el('div', { class: 'guide-main' }, body), close);
  root.style.display = 'grid';
  body.scrollTop = 0;
}

export function closeGuide() { $('#guide').style.display = 'none'; }
export const guideOpen = () => $('#guide').style.display === 'grid';
