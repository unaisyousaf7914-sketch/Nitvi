// The Nitvi Course: lessons from first steps to professional techniques.
// Each lesson: id, title, minutes, page (the editor page it is about), goal, body (paragraph/list blocks), practice, tips.
// Blocks: string = paragraph, { steps: [...] } = numbered steps, { list: [...] } = bullet list, { h: '...' } = sub-heading.

export const MODULES = [
  {
    id: 'm1', title: 'Module 1 · Getting started', lessons: [
      {
        id: 'welcome', title: 'Welcome to Nitvi', minutes: 4, page: 'edit',
        goal: 'Know what every part of the screen is for.',
        body: [
          'Nitvi is your own video editor. It can do simple edits in a few clicks, and it also has the professional tools that film editors use: color grading, visual effects, green screen, motion tracking and audio mixing.',
          'Nitvi is organized into pages, like the chapters of a film workflow. You move left to right along the page bar at the bottom of the window.',
          { list: [
            'Media: bring in your files, preview them and check their details.',
            'Edit: the timeline. This is where you build the story by placing, cutting and arranging clips.',
            'Fusion: visual effects as a chain of nodes.',
            'Color: give every shot the right look, from fixing mistakes to creating a cinematic style.',
            'Audio: balance voices, music and sound effects.',
            'Deliver: turn your timeline into a finished video file.'
          ] },
          'On the Edit page you will see four areas. Top left is the Media Pool with your files. Top middle is the Viewer, which shows the frame under the playhead. Top right is the Inspector, where you change whatever is selected. The bottom half is the Timeline, where time runs from left to right and tracks are stacked from bottom to top.',
          'Do not worry about learning everything at once. Every professional started with the same three moves: put a clip on the timeline, cut it, and move it. The next lessons teach exactly that.'
        ],
        practice: 'Click each page on the page bar once and say out loud what it is for. Then come back to the Edit page.',
        tips: ['Press Shift+1 to Shift+6 to jump between pages.', 'If you ever feel lost, press F1 to open the Guide.']
      },
      {
        id: 'projects', title: 'Projects, resolution and frame rate', minutes: 5, page: 'edit',
        goal: 'Create a project with the right settings for where the video will be watched.',
        body: [
          'A project holds one edit: your timeline, the list of media it uses, and all your changes. Nitvi saves projects in C:\\Nitvi\\media so you always know where they are.',
          'Two settings matter most. Resolution is the size of the picture in pixels. Frame rate is how many pictures per second the video shows.',
          { h: 'Choosing a resolution' },
          { list: [
            'YouTube and TV: 16:9 landscape, such as 1920×1080 (Full HD), 3840×2160 (4K) or 7680×4320 (8K). Nitvi starts new projects in 8K, the highest quality.',
            'TikTok, Reels and Shorts: 9:16 vertical, 1080×1920.',
            'Instagram feed: 1:1 square (1080×1080) or 4:5 portrait (1080×1350).'
          ] },
          { h: 'Choosing a frame rate' },
          { list: [
            '24 fps gives the classic cinema feel.',
            '25 fps is common in Europe and much of Asia.',
            '30 fps is the usual choice for online video.',
            '50 or 60 fps gives very smooth motion for sports and gaming.'
          ] },
          'The golden rule: match the frame rate of your camera footage. If your phone records at 30 fps, use a 30 fps project. Mixing frame rates can make motion look jerky.',
          'You can change both settings later in Settings at the top right. Higher resolutions look sharper but render more slowly, so if exports feel slow you can always export a smaller size on the Deliver page.'
        ],
        practice: 'Use a Quick start tile on the Home screen to create a TikTok project, then open Settings and look at the values it chose.',
        tips: ['Name your projects clearly, for example "2026-12 Wedding highlights", so they are easy to find later.']
      },
      {
        id: 'import', title: 'Importing and organizing media', minutes: 4, page: 'media',
        goal: 'Get all your footage, music and pictures into the Media Pool.',
        body: [
          'Everything you edit must first be imported into the Media Pool. Nitvi never moves or changes your original files; it only remembers where they are.',
          { steps: [
            'Click Import (or press Ctrl+I) and choose your files, or click the folder button to import a whole folder and all its subfolders.',
            'You can also drag files from Windows Explorer straight onto the Nitvi window.',
            'Wait for the thumbnails to appear. Files that Windows cannot play directly, such as ProRes or HEVC, get an optimized copy automatically.'
          ] },
          'Move the mouse across a video thumbnail to skim through it without playing. Use the slider at the bottom of the Media Pool to make thumbnails bigger or smaller, and the search box to find a clip by name.',
          'On the Media page, click a clip to watch it in the viewer and see its details: resolution, frame rate, length and codec. Checking the frame rate here tells you which project frame rate to use.',
          'Important: if you move or rename your original files later, Nitvi shows them with a red outline as offline. Keep your footage in one folder per project to avoid this.'
        ],
        practice: 'Import a folder of your own clips and find the longest one using the duration labels.',
        tips: ['Right-click a clip for more options: append to the timeline, insert at the playhead, reveal in folder.']
      },
      {
        id: 'first-edit', title: 'Your first edit', minutes: 7, page: 'edit',
        goal: 'Place clips, trim them and remove the parts you do not want.',
        body: [
          'Editing is mostly about removing. Good videos keep the best moments and cut everything else.',
          { steps: [
            'Drag a clip from the Media Pool onto track V1 at the start of the timeline. If the video has sound, a linked audio clip appears on A1.',
            'Press Space to play. Press Space again to stop.',
            'Trim the start: move the mouse to the left edge of the clip until the cursor changes, then drag right. Trim the end the same way from the right edge.',
            'Cut in the middle: move the playhead to the point and press Ctrl+B (Split). The clip becomes two clips.',
            'Select the part you do not want and press Delete. Press Shift+Delete instead to delete and close the gap at the same time (ripple delete).',
            'Drag the next clip so it starts exactly where the first one ends. Snapping makes it click into place.'
          ] },
          'Tip for clean cuts: cut on action. If someone sits down, cut while they are moving. The movement hides the cut and makes your edit feel smooth.',
          'Made a mistake? Press Ctrl+Z to undo. Nitvi remembers 200 steps, so you can experiment freely.'
        ],
        practice: 'Take one long clip and cut it into three short highlights of about 3 seconds each, with no gaps between them.',
        tips: ['B switches to the Blade tool: click anywhere on a clip to cut there. A switches back to the Select tool.', 'Hold Alt while clicking a clip to select only the video or only the audio.']
      },
      {
        id: 'smooth-playback', title: 'Smooth playback with proxies', minutes: 4, page: 'edit',
        goal: 'Edit 4K and 8K footage smoothly, even on a laptop.',
        body: [
          'Large video files (4K, 8K, high bit-rate camera files) can stutter during playback. Professionals edit with proxies: small copies that play smoothly, while the final export still uses the original full-quality files.',
          { steps: [
            'Click Proxy at the top of the viewer. Nitvi makes small 960-pixel copies of your large videos in the background (a P appears on their thumbnails).',
            'Keep editing while they are made. Each clip switches to its proxy as soon as it is ready.',
            'When you export, Nitvi automatically uses the original files, so the result is full quality.'
          ] },
          'Also try Playback quality next to the Proxy button: Half or Quarter renders effects and color at a lower resolution while you edit, which makes heavy effects play smoothly. It does not change your export.'
        ],
        practice: 'Import a 4K clip, turn on Proxy mode, and compare how smoothly it scrubs before and after.',
        tips: ['Proxies are stored in C:\\Nitvi\\media\\Proxy Media. You can delete that folder at any time; Nitvi recreates proxies when needed.']
      },
      {
        id: 'navigation', title: 'Moving around like a pro', minutes: 4, page: 'edit',
        goal: 'Work fast with the keyboard instead of the mouse.',
        body: [
          'Professional editors keep one hand on the keyboard. These shortcuts will double your speed.',
          { list: [
            'Space: play or pause.',
            'J, K, L: play backward, stop, play forward. Press L twice to play at double speed. This is called shuttling.',
            'Left and Right arrows: move one frame. Add Shift to move one second.',
            'Up and Down arrows: jump to the previous or next cut.',
            'Home and End: go to the start or end of the timeline.',
            'I and O: mark an in point and an out point, for example to loop a section or export only part of the timeline.',
            'Plus and Minus, or Ctrl+mouse wheel: zoom the timeline in and out. Shift+Z fits the whole timeline on screen.'
          ] },
          'Hover over the timeline to see the exact time under the mouse. Drag in the ruler at the top of the timeline to scrub through your video quickly.'
        ],
        practice: 'Watch your edit using only J, K and L. Then use the Up and Down arrows to jump to every cut.',
        tips: ['M adds a marker at the playhead. Use markers to note places to fix later; double-click one to give it a name.']
      }
    ]
  },
  {
    id: 'm2', title: 'Module 2 · The craft of editing', lessons: [
      {
        id: 'jl-cuts', title: 'Pro cuts: J-cuts and L-cuts', minutes: 6, page: 'edit',
        goal: 'Make conversations and scene changes feel natural.',
        body: [
          'In real life we often hear something before we see it. Editors copy this with split edits.',
          { list: [
            'L-cut: the picture changes to the next shot, but the sound from the first shot keeps playing for a moment. The audio clip makes an L shape on the timeline.',
            'J-cut: you hear the next shot before you see it. The audio starts early, making a J shape.'
          ] },
          { steps: [
            'Select the video and audio of a clip and press Ctrl+L to unlink them.',
            'Hold Alt and drag the edge of only the audio clip to make it longer or shorter than the video.',
            'Play across the cut and listen. It should feel smoother than a straight cut.'
          ] },
          'Use J-cuts to lead into a new scene with its sound (waves before we see the beach). Use L-cuts in interviews so a speaker’s voice continues while we see the person listening.'
        ],
        practice: 'Make one J-cut and one L-cut between two clips with sound.',
        tips: ['Ctrl+L again re-links the clips so they move together.']
      },
      {
        id: 'rhythm', title: 'Pacing and rhythm', minutes: 5, page: 'edit',
        goal: 'Decide how long each shot should stay on screen.',
        body: [
          'Pacing is how fast your edit feels. Short shots feel energetic, long shots feel calm and thoughtful.',
          { list: [
            'Fast content (TikTok, sport, trailers): shots of 1 to 2 seconds.',
            'Vlogs and tutorials: 3 to 6 seconds, and cut out pauses and "umm"s.',
            'Emotional or cinematic scenes: let shots breathe for 5 seconds or more.'
          ] },
          'Cutting to music makes edits feel professional. Play your music, press M on every strong beat to drop markers, then make your cuts land on the markers. With snapping on, clips stick to markers.',
          'Ripple mode (the Ripple button in the toolbar) is useful here. When you trim a clip, everything after it moves along, so you never leave gaps.'
        ],
        practice: 'Put a music track on A2, mark 8 beats, and cut 8 clips so each change happens on a beat.',
        tips: ['Watch your edit once without sound. If it is still interesting, the picture edit is strong.']
      },
      {
        id: 'transitions', title: 'Transitions done right', minutes: 4, page: 'edit',
        goal: 'Use transitions only where they help the story.',
        body: [
          'Most professional films use plain cuts 95 percent of the time. Transitions are special moments, so use them on purpose.',
          { list: [
            'Cross dissolve: time passing or a soft change of mood.',
            'Dip to black or color: the end of a chapter or a big time jump.',
            'Wipe and slide: playful, energetic content.',
            'Zoom: fast, modern social media style.'
          ] },
          { steps: [
            'Select a clip and open Video Transitions in the Inspector.',
            'Set the In or Out duration (0.5 to 1 second is typical) and choose the type.',
            'For a true cross dissolve between two clips, overlap them on V1 and V2 and fade in the top clip.'
          ] },
          'Fade the very first clip in from black and the last clip out to black. It instantly makes a video feel finished.'
        ],
        practice: 'Add a 1-second fade from black at the start and to black at the end of your edit.',
        tips: ['Audio clips have their own fade in and fade out in the Inspector. Always fade music out at the end.']
      },
      {
        id: 'titles', title: 'Titles and subtitles', minutes: 6, page: 'edit',
        goal: 'Add clean, readable text and full subtitles.',
        body: [
          'Press Ctrl+T (or the Title button) to add a title at the playhead. Type your text in the Inspector, then choose font, size, color, outline, shadow and an optional background box.',
          'Readable titles follow three rules: high contrast (white on dark, or a background box), short lines, and enough time on screen (read it twice out loud; that is the minimum duration).',
          { h: 'Subtitles' },
          { steps: [
            'Click the Subtitles button on the timeline toolbar, or press Shift+T, to add a subtitle at the playhead. Subtitles go on their own Subtitles track and are styled for easy reading.',
            'Already have a subtitle file? Choose Import subtitles to load an .srt or .vtt file.',
            'When you export, Nitvi burns the subtitles into the picture and can also save a separate .srt file next to the video for YouTube.'
          ] },
          'Keep subtitles to two lines of about 40 characters each, and never shorter than one second on screen.'
        ],
        practice: 'Add a title "My first Nitvi video" with a fade, and three subtitles for the first sentences spoken in your clip.',
        tips: ['Drag a title directly in the viewer to move it. Hold Alt and scroll over the viewer to resize it.']
      },
      {
        id: 'trim-tools', title: 'Pro trimming: roll, slip and slide', minutes: 6, page: 'edit',
        goal: 'Fine-tune cuts without leaving gaps or moving other clips.',
        body: [
          'Press T for the Trim tool. Where you grab a clip decides what happens:',
          { list: [
            'Roll (grab the line between two clips): moves the cut point. One clip gets longer and the other shorter, so the total length never changes. Perfect for nudging a cut a few frames earlier or later.',
            'Slip (grab the middle of a clip): keeps the clip in the same place and length, but shows an earlier or later part of the source. Use it when the timing is right but you want a different moment inside the shot.',
            'Slide (grab the name bar at the top of a clip): moves the clip between its neighbors. The clip before it and the clip after it shorten or lengthen to fit.',
            'Ripple (grab an outer edge with no neighbor): trims and moves everything after it, so no gap appears.'
          ] },
          'A slip only works if the clip has unused footage before or after the part you see. If a clip already shows all of its source, there is nothing to slip to.',
          'Press A to go back to the normal Select tool.'
        ],
        practice: 'Put three clips back to back. Roll the first cut 10 frames later, slip the middle clip, then slide it half a second.',
        tips: ['Hold Alt while trimming to change only the video or only the audio of a linked clip, which is great for J-cuts and L-cuts.']
      },
      {
        id: 'timelines', title: 'Timelines and compound clips', minutes: 5, page: 'edit',
        goal: 'Organize big projects with several timelines and nested clips.',
        body: [
          'One project can hold many timelines, for example a long version, a 60-second cut and a vertical version. Use the timeline menu at the far left of the timeline toolbar (the ⋯ button) to create, duplicate, rename or delete timelines, and the drop-down to switch between them.',
          { h: 'Compound clips' },
          'A compound clip packs several clips into one, like a folder. Select the clips and press Alt+C (or right-click → Create compound clip). They become a single clip that you can move, trim, color grade and add effects to as one piece.',
          { list: [
            'Double-click a compound clip to open it and edit what is inside.',
            'Use the drop-down to go back to the main timeline.',
            'Right-click → Decompose puts the clips back on the timeline.'
          ] },
          'Example: build a 5-clip intro, make it a compound clip called "Intro", then copy it to the start of every episode.'
        ],
        practice: 'Turn your title and the first two clips into a compound clip, give it a Quick look, then open it and change the title text.',
        tips: ['Duplicate a timeline before trying big changes. It is a free safety copy.']
      },
      {
        id: 'multicam', title: 'Multicam editing', minutes: 6, page: 'edit',
        goal: 'Edit a shoot recorded with several cameras by switching angles live.',
        body: [
          'When an event is filmed with 2 to 4 cameras at the same time, multicam editing lets you cut between them like a TV director.',
          { steps: [
            'Import the video from every camera.',
            'Open the timeline menu (⋯) and choose Create multicam from camera angles.',
            'Tick the angles, keep Sync: By sound, and press Create. Nitvi lines the cameras up by their sound, even if they started recording at different times.',
            'The new multicam timeline opens with the Multicam grid in the viewer: every angle plays at once, and the angle being used is framed in red.',
            'Press Play, and while it plays press 1, 2, 3 or 4 to cut to that camera. Every key press makes a cut.',
            'Stop, turn the Multicam grid off to watch the result, and fix any cut with the Trim tool or by pressing a number again at that spot.'
          ] },
          'Only camera 1’s sound is kept, so the sound stays continuous while the picture changes. Use the best microphone as camera 1.'
        ],
        practice: 'Film the same thing with two phones, then make a multicam edit with at least six angle changes.',
        tips: ['Clap your hands once at the start of filming. A sharp sound makes automatic sync very reliable.']
      },
      {
        id: 'keyframes', title: 'Keyframes and animation', minutes: 6, page: 'edit',
        goal: 'Make things move: zooms, slides and fades over time.',
        body: [
          'A keyframe stores a value at a moment in time. Nitvi smoothly changes the value between keyframes. Two keyframes are enough for any animation.',
          { steps: [
            'Select a clip and move the playhead to where the movement should start.',
            'In the Inspector, click the small diamond next to Zoom. It turns orange: a keyframe is set.',
            'Move the playhead later and change the Zoom value. Nitvi adds the second keyframe automatically.',
            'Play it back: the picture zooms slowly. This is the famous Ken Burns effect for photos.'
          ] },
          'You can keyframe Zoom, Position, Rotation, Opacity and Volume. Yellow diamonds on the clip show where keyframes are. Click a diamond in the Inspector while on a keyframe to delete it.',
          'Subtle is professional: a zoom from 100 to 110 percent over five seconds feels cinematic; 100 to 200 percent in one second feels like an accident.'
        ],
        practice: 'Give a photo a slow zoom from 100 to 115 percent over its whole duration.',
        tips: ['Volume keyframes let you lower music only while someone speaks (this is called ducking).']
      }
    ]
  },
  {
    id: 'm3', title: 'Module 3 · Color', lessons: [
      {
        id: 'color-basics', title: 'Color correction basics', minutes: 7, page: 'color',
        goal: 'Fix exposure and white balance so footage looks natural.',
        body: [
          'Colorists work in two steps. First correction: make the footage look natural and consistent. Then grading: create a style. Always correct before you grade.',
          { steps: [
            'Open the Color page and select a clip from the strip at the bottom.',
            'Exposure: if the image is too dark or too bright, adjust Exposure. Check the Waveform scope: the brightest parts should sit near the top line without being flattened against it, and the darkest parts near the bottom.',
            'White balance: white things should look white. If the picture is too orange, lower Temperature; too blue, raise it. If skin looks green or purple, adjust Tint.',
            'Contrast: raise it a little for punch, lower it for a soft look.',
            'Saturation: add a small amount if colors look dull. Watch skin tones; they should not turn orange.'
          ] },
          'Scopes do not lie, but your eyes get tired. The RGB Parade shows red, green and blue side by side; when something white or gray has three equal columns, the white balance is correct. On the Vectorscope, skin tones of every color should sit on the skin-tone line.'
        ],
        practice: 'Correct one clip so that a white wall or shirt has equal red, green and blue columns in the RGB Parade.',
        tips: ['Press Bypass to compare before and after.', 'Double-click any slider label to reset it.']
      },
      {
        id: 'grading', title: 'Creative grading with wheels and curves', minutes: 8, page: 'color',
        goal: 'Create a look: warm, cool, cinematic or moody.',
        body: [
          'The four color wheels control different brightness ranges. Lift changes the shadows, Gamma the midtones, Gain the highlights and Offset everything at once. Drag the dot toward a color to tint that range; the slider under each wheel makes it brighter or darker.',
          { h: 'The classic cinematic look (teal and orange)' },
          { steps: [
            'Drag the Lift dot a little toward teal (blue-green) to cool the shadows.',
            'Drag the Gain dot slightly toward orange to warm the highlights and skin.',
            'Lower the Lift slider a touch for deeper blacks, and add a little Contrast.',
            'Add a gentle Vignette to pull the eye to the center.'
          ] },
          { h: 'Curves' },
          'Curves give precise control. A gentle S shape (lower the shadows a little, raise the highlights a little) adds contrast in a film-like way. Use the R, G and B tabs to tint only one color channel.',
          { h: 'LUTs' },
          'A LUT is a ready-made look stored in a .cube file. Load one with Load .cube LUT and reduce LUT mix if it is too strong.',
          'Finally, make every shot match. When one clip looks right, press Copy Grade, select the other clips and press Paste Grade. Then fine-tune each one.'
        ],
        practice: 'Create a teal-and-orange look on one clip and paste it to two others.',
        tips: ['Put an Adjustment clip over your whole timeline and grade that clip to apply one look to everything at once.']
      }
    ]
  },
  {
    id: 'm4', title: 'Module 4 · Visual effects', lessons: [
      {
        id: 'greenscreen', title: 'Green screen keying', minutes: 8, page: 'edit',
        goal: 'Replace a green background with any picture or video.',
        body: [
          'Green screen (chroma key) removes one color and lets the clip underneath show through.',
          { steps: [
            'Put the new background on V1 and the green-screen clip on V2 above it.',
            'Open the Effects tab and drag Chroma Key (Green Screen) onto the V2 clip.',
            'In the Inspector, click Pick next to Key color and click the green in the viewer.',
            'Raise Similarity until the green disappears but your subject stays solid.',
            'Turn on Show matte: white is kept, black is removed. Gray patches on the subject mean holes; lower Similarity or use Matte choke. Turn Show matte off again.',
            'Raise Edge softness for natural hair edges, and Spill removal to clean green reflections on the subject.',
            'Lights or stands at the edges? Add a Garbage Mask and shrink it around your subject.'
          ] },
          'Lighting is everything. An evenly lit, wrinkle-free green screen with the subject standing a few steps in front of it keys almost by itself.',
          'To make the composite believable, add a Drop Shadow and match the color of the subject to the background on the Color page.'
        ],
        practice: 'Key the green-screen clip and place the subject over a photo of a city.',
        tips: ['Blue screens work the same way: just pick the blue as the key color.']
      },
      {
        id: 'fusion', title: 'Thinking in nodes with Fusion', minutes: 6, page: 'fusion',
        goal: 'Build an effect as a chain of nodes.',
        body: [
          'The Fusion page shows the selected clip as a node tree: MediaIn (the source), Transform, your effects, ColorCorrector and MediaOut (back to the timeline). Each node changes the picture and passes it on to the next one.',
          { steps: [
            'Select a clip and open the Fusion page (Shift+3).',
            'Press Shift+Space and type "glow", then press Enter to add a Glow node.',
            'Click the node and adjust its controls in the Node Inspector.',
            'Double-click a node to bypass it, which is the fastest way to compare with and without the effect.',
            'Drag nodes to arrange them, drag the background to pan and scroll to zoom.'
          ] },
          'Recipe: dreamy look. Add Gaussian Blur (small radius), Glow, and a soft Vignette in the ColorCorrector. Recipe: retro VHS. Add Chromatic Aberration, Retro TV and Film Grain.'
        ],
        practice: 'Build the retro VHS recipe and bypass each node one at a time to see what it does.',
        tips: ['Right-click the node area to search all tools.']
      },
      {
        id: 'tracking', title: 'Motion tracking', minutes: 7, page: 'edit',
        goal: 'Make text, images or blur follow a moving object.',
        body: [
          'The tracker follows a small area of the picture from frame to frame.',
          { steps: [
            'Select the clip and put the playhead where the object is clearly visible.',
            'In the Inspector, open Tracking & Stabilization and click Track an object.',
            'Drag a box around something with clear detail, such as a face, a logo or a sign. Avoid plain areas like a blue sky.',
            'Wait while Nitvi tracks to the end of the clip. A blue path in the viewer shows the result.'
          ] },
          { h: 'Using the track' },
          { list: [
            'Make follow: choose a title or image and click Attach. It now moves with the object, for example a name label that follows a person.',
            'Blur tracked area or Pixelate: hides a face or a license plate automatically, even while it moves.'
          ] },
          'If the tracker loses the object (for example something passes in front of it), track again from the frame after.'
        ],
        practice: 'Track a moving object and attach a title to it.',
        tips: ['A bigger box with strong detail tracks better than a tiny box.']
      },
      {
        id: 'stabilize', title: 'Stabilizing shaky footage', minutes: 4, page: 'edit',
        goal: 'Turn handheld shots into smooth shots.',
        body: [
          'Nitvi analyzes how the camera shook, then moves each frame the opposite way and zooms slightly to hide the edges.',
          { steps: [
            'Select the shaky clip and open Tracking & Stabilization in the Inspector.',
            'Choose Smoothness: around 15 removes small jitters and keeps natural movement; 40 or more looks like a gimbal.',
            'Click Stabilize clip and wait. The steady version replaces the clip on your timeline; the original stays in the Media Pool.'
          ] },
          'Stabilize before you add effects or tracking. If the result zooms in too much, use a lower Smoothness.'
        ],
        practice: 'Stabilize a walking shot from your phone with smoothness 30.',
        tips: ['Ctrl+Z brings the original back on the timeline.']
      },
      {
        id: 'masks', title: 'Drawn masks and rotoscoping', minutes: 7, page: 'edit',
        goal: 'Isolate any shape, even a moving one.',
        body: [
          'A mask decides which part of a clip is visible. Unlike the Garbage Mask (a rectangle or ellipse), a drawn mask can be any shape and can change over time. Animating a mask frame by frame to follow a moving object is called rotoscoping.',
          { steps: [
            'Select the clip, open Masks (rotoscoping) in the Inspector and click + Draw mask.',
            'Click around the object in the viewer to place points. Click the first point (or press Enter) to close the shape.',
            'Choose Keep inside or Cut out, and raise Feather for a soft edge.',
            'Move the playhead to where the object has moved, click Edit shape and drag the points to the new position. A shape keyframe is added automatically.',
            'Repeat every few frames. Nitvi smoothly animates the shape between keyframes.'
          ] },
          'Double-click a mask edge while editing to add a point. Use several masks together: Keep inside for the subject, Cut out for a hole.',
          'Classic uses: color only a person (duplicate the clip, mask the person on the top copy and grade it differently), hide an object, or create a spotlight.'
        ],
        practice: 'Mask a moving person over 3 seconds with keyframes every half second.',
        tips: ['Fewer points animate more smoothly than many. Start with 6 to 10.']
      },
      {
        id: 'planar', title: 'Planar tracking and screen replacement', minutes: 6, page: 'edit',
        goal: 'Put your own picture onto a moving screen, sign or wall.',
        body: [
          'A planar tracker follows a flat surface (a phone screen, a TV, a poster, a wall), including its perspective, as the camera moves.',
          { steps: [
            'Put the playhead on a frame where the whole surface is visible and select the clip.',
            'In Tracking & Stabilization, click Track a surface and click its 4 corners in order: top-left, top-right, bottom-right, bottom-left.',
            'Nitvi tracks points inside the surface and works out its perspective on every frame. A purple outline shows the result.',
            'Put the picture or video you want to show on a higher track, then choose it under Pin onto it and click Pin. It now sits exactly on the surface, in perspective.'
          ] },
          'Surfaces with visible detail (text, a picture, a pattern) track best. A plain black screen is hard to track; track the frame around it instead.'
        ],
        practice: 'Film a poster while walking past it and replace it with your own photo.',
        tips: ['Add Film Grain and a slight Blur to the pinned image so it blends into the footage.']
      },
      {
        id: 'generators', title: 'Particles, 3D text and Merge', minutes: 5, page: 'fusion',
        goal: 'Add motion-graphics polish.',
        body: [
          { h: 'Particles' },
          'Click Particles under the Media Pool and choose Snow, Rain, Sparks, Confetti, Dust, Bokeh or Fireflies. It appears as a clip on the top track. In the Inspector you can change the amount, size, speed, wind, colors and variation. Particles always look identical on every playback and export.',
          { h: '3D text' },
          'Select a title, open 3D text in the Inspector and click Make it 3D for an instant extruded gold look, then adjust the depth, angle and colors. Turn it in space with 3D tilt X and Y in Transform. Keyframe the tilt for a rotating logo reveal.',
          { h: 'Merge node' },
          'On the Fusion page, add a Merge node to bring a second image or video into a clip, either over it (foreground, like a logo or overlay) or under it (background, like a new sky behind a keyed shot). Choose the input in the Node Inspector.'
        ],
        practice: 'Make a title card: Bokeh particles, gold 3D text that tilts in over 2 seconds, and a logo merged in the corner.',
        tips: ['Particles with Add blend look great over dark footage.']
      },
      {
        id: 'effects-recipes', title: 'Effects recipes', minutes: 5, page: 'edit',
        goal: 'Use effects to support the story, not distract from it.',
        body: [
          'A few ready-to-use recipes:',
          { list: [
            'Flashback: Black & White or Sepia, plus Film Grain and a Vignette.',
            'Dream: Glow (threshold 0.5), Gaussian Blur radius 3, slightly lower contrast.',
            'Action impact: Camera Shake for 6 frames on the hit, plus a quick Zoom transition.',
            'Censor: track the face, then Pixelate tracked area.',
            'Glitch transition: put Digital Glitch on the last 10 frames of one clip and the first 10 of the next.',
            'Focus on the subject: Garbage Mask (ellipse, inverted) on a blurred copy of the clip above the sharp one.'
          ] },
          'Effects should be invisible unless the story asks for them. Ask yourself: what does the viewer feel because of this effect?'
        ],
        practice: 'Make a 5-second flashback using the recipe above.',
        tips: ['Put effects on an Adjustment clip to apply them to everything underneath.']
      },
      {
        id: '3d-lab', title: '3D Modeling Lab', minutes: 7, page: '3d',
        goal: 'Build a small 3D scene and use it as a clip in your video.',
        body: [
          'A 3D Scene is a clip on your timeline, like a title. Open it from Home → 3D Modeling Lab, or the 3D page in the bottom bar, and click New 3D Scene.',
          { h: 'Building the scene' },
          { list: [
            'Add ▸ gives you cubes, spheres, cylinders, cones, donuts, pyramids, capsules, gems, domes, rings, knots, hearts, stars, planes and 3D text.',
            'Click an object to select it. Move, Rotate and Scale (keys G, R, S) switch the colored handles. Drag a handle to change the object.',
            'Left-drag empty space to orbit, right-drag to pan, wheel to zoom. F frames the selected object.',
            'Properties on the right: exact location/rotation/scale, material (color, metallic, roughness, glow, presets like Gold or Chrome), and lights.'
          ] },
          { h: 'Models from Blender and the internet' },
          'Add ▸ Import model loads .glb, .gltf and .obj files (in Blender use File ▸ Export ▸ glTF 2.0). Add ▸ Get free 3D models online opens a library of free CC0 models from Poly Haven; one click downloads a model into C:\\Nitvi\\media\\Assets and adds it.',
          { h: 'Camera and animation' },
          'Orbit to a nice angle and click Set camera; press 0 to look through the render camera. To animate, move the playhead, change an object and press I (Insert keyframe). Once a channel has keyframes, every change at another time is recorded automatically. Key the camera at two times for a camera move.',
          'With See-through background on (the default), the 3D scene sits on top of the video tracks below it.'
        ],
        practice: 'Make a 4-second logo reveal: 3D text that turns 90° while the camera pushes in, on top of a video clip.',
        tips: ['Metallic 1 with Roughness 0.2 looks like polished metal; Studio reflections must be on for it to shine.']
      },
      {
        id: 'picture-lab', title: 'Picture Lab (Paint 3D tools)', minutes: 6, page: 'edit',
        goal: 'Paint and build pictures with 2D and 3D tools.',
        body: [
          'Open Home → Picture Lab (or Workspace ▸ Picture Lab, Ctrl+Shift+P). Everything is a layer: see them on the right with thumbnails, drag to reorder, eye to hide, lock to protect, and the History tab to scrub back through every step.',
          { list: [
            'Brushes (B): marker, ink pen, calligraphy, oil, watercolor, pencil, crayon, spray can, pixel pen, highlighter and neon glow. [ and ] change the size; tablet pressure works.',
            'Eraser (E), Fill bucket (G) and color Picker (I).',
            '2D shapes (U): over 50 shapes in a library with search. Each shape has settings (points, depth, sides, thickness, arrow head), fill types (solid, gradient, radial, 3-color, photo inside), gradient outlines and effects: 3D bevel, glass, inner shadow, neon, long shadow and sticker edge. One click on a Shape style applies a full look.',
            '3D shapes (3) and 3D doodle (D): drop real 3D objects into the picture, or draw an outline and it becomes a 3D object. Drag the purple 3D handle (or Alt+drag) to turn it.',
            'Stickers, Effects (whole-picture looks, glow, vignette and colored lighting that also lights 3D objects) and Crop (C).',
            'Photos: Photo, Camera (take a picture with your webcam) or Online (free photos). On a photo, Magic select cuts the subject out automatically; Remove a color handles green screens.'
          ] },
          'Export ▸ PNG keeps see-through areas; JPG and WebP make smaller files. Export PNG + add to Media Pool puts the picture straight into your video project.'
        ],
        practice: 'Make a thumbnail: photo of yourself with Magic select, a glass speech bubble, 3D text and a Sunset effect.',
        tips: ['Pictures are saved in C:\\Nitvi\\media\\Pictures. Save keeps an editable .nitvipic design file.']
      },
      {
        id: 'design-lab', title: 'Design Lab (graphic design)', minutes: 5, page: 'edit',
        goal: 'Make posters, cards, thumbnails and slides quickly.',
        body: [
          'Home → Design Lab opens with Templates: YouTube thumbnail, Instagram post, Story/Status, Quote card, Poster, Business card, Logo, Presentation slide, Certificate and Facebook cover. Pick one and replace the text and photos.',
          { list: [
            'Elements: photo frames in many shapes (drop a photo onto a frame; Ctrl+drag moves the photo inside), all shapes, lines and background gradients.',
            'Styles: ready text styles (heading, subheading, body, neon, handwritten, gradient, outline and more).',
            'Brand kit: save your colors and fonts. They appear as swatches next to every color picker, and Apply brand restyles a whole design. Work/Brand profiles (Unais, Veezol) keep their own kit.',
            'Smart guides: while dragging, layers snap to the canvas center and edges and to other layers (hold Alt to move freely).',
            'Canvas: any size up to 16K, with presets for every platform.'
          ] }
        ],
        practice: 'Make a business card for yourself using your brand kit colors.',
        tips: ['Use two fonts at most: one for headings and one for body text.']
      },
      {
        id: 'animation-lab', title: 'Animation Lab', minutes: 5, page: 'edit',
        goal: 'Animate text, shapes, photos and 3D objects.',
        body: [
          'Home → Animation Lab has the same tools as the Picture Lab plus a timeline at the bottom.',
          { list: [
            'Select a layer and click ✦ Presets: fade, fly in, drop in with a bounce, pop in, spin, pulse, shake, swing, or a 3D turntable for 3D objects.',
            'Or animate by hand: press K (◆ Keyframe), move the time, change the layer. Every change is recorded automatically once a layer has keyframes.',
            'Drag diamonds on the timeline to retime them. Space plays, comma and period step one frame.',
            'Export ▸ MP4 video, see-through WebM (for overlays on other videos) or animated GIF. If a project is open, the file goes straight into the Media Pool.'
          ] }
        ],
        practice: 'Make a 3-second lower third: a rounded bar flies in from the left, then your name fades in on top.',
        tips: ['See-through WebM keeps transparency, so it works like a title on the Edit timeline.']
      },
      {
        id: 'cartoon-lab', title: 'Cartoon Lab', minutes: 6, page: 'edit',
        goal: 'Make a short cartoon with characters that talk.',
        body: [
          'Home → Cartoon Lab opens a ready scene: two characters in a park with a speech bubble. Press Space to play it.',
          { list: [
            'Characters: pick Boy, Girl, Grandpa, Kid, Queen, Alien, Teacher, Party or Random. Select one to change head, skin, eyes, hair, clothes, hat, glasses, beard and blush, and choose an expression and a pose (each pose shows a live preview).',
            'Acting: characters blink and breathe on their own. Turn on Talking for a speaking mouth and Walking for a walk cycle; combine Walking with the Fly in preset to walk across the screen. Face other way flips the character.',
            'Backgrounds: sunny park, city at sunset, starry night, beach, cozy room, outer space, snowy hills and classroom. Clouds drift, stars twinkle and waves move unless you tick Still.',
            'Speech bubbles, thought bubbles, comic text and comic words (POW!, BOOM!, WOW!, ZAP!…).',
            'Frame-by-frame: New flip-book layer, draw a frame, click + Frame, draw the next. Onion skin shows the previous frame in red and the next one in blue. 12 fps is the classic cartoon speed.',
            'Cartoon effect: select any photo and tick Turn this photo into a cartoon for flat colors and ink lines.'
          ] },
          'Export ▸ MP4 (or see-through WebM / GIF). With a project open the cartoon goes straight into the Media Pool.'
        ],
        practice: 'Make a 5-second cartoon: two characters in the classroom, one talking with a speech bubble that pops in, and a WOW! at the end.',
        tips: ['Keep each line of dialogue short and give the bubble 1–2 seconds per line so viewers can read it.']
      },
      {
id: 'project-maker', title: 'Project Maker and social formats', minutes: 4, page: 'edit',
        goal: 'Get a finished first cut in one minute, in the right format.',
        body: [
          'Home → Project Maker asks three things: what you are making (YouTube, Shorts/Reels/TikTok, Facebook video or feed, X, WhatsApp Status, slideshow or cinematic film), your photos/videos and music, and a style. It creates the project at the right size and builds the edit: opening title, clips with fades and slow zooms on photos, a color look, music that fades out, and an end card.',
          'Then fine-tune it on the Edit page like any project.',
          { h: 'Exporting for each platform' },
          'The Deliver page has presets for YouTube (1080p, 4K, 8K), TikTok, Instagram, Facebook (1080p, 4K, feed/Reels), X (16:9 and vertical/square) and WhatsApp (video and Status, kept small so they send quickly), plus a 16K master.',
          '16K (15360×8640) projects work everywhere. For export, Nitvi renders at half size on the graphics card and upscales to the full 16K with Lanczos, using H.265.'
        ],
        practice: 'Make a WhatsApp Status from five phone photos and a song with the Project Maker.',
        tips: ['WhatsApp Status is limited to about 90 seconds; X to 2 minutes 20 seconds. The Project Maker keeps within those.']
      }
    ]
  },
  {
    id: 'm5', title: 'Module 5 · Sound', lessons: [
      {
        id: 'audio-levels', title: 'Getting levels right', minutes: 5, page: 'audio',
        goal: 'Make voices clear and music balanced.',
        body: [
          'Viewers forgive a soft picture, but not bad sound. Good levels are the quickest way to sound professional.',
          { list: [
            'Voice and dialogue: the meters should peak around -6 dB.',
            'Music under a voice: around -20 to -24 dB, so the voice is easy to understand.',
            'Music with no voice: around -10 dB.',
            'Never reach 0 dB (the red zone): it distorts. Nitvi adds a safety limiter on export.'
          ] },
          'The Audio page has a fader per track. Put voices on A1, music on A2 and sound effects on A3 so you can balance them with three faders. Use Mute (M) and Solo (S) to listen to one track at a time.'
        ],
        practice: 'Balance a voice clip and a music clip so the voice is always clearly louder.',
        tips: ['Double-click a fader to reset it to 0 dB.']
      },
      {
        id: 'voice', title: 'Cleaning up voice recordings', minutes: 5, page: 'edit',
        goal: 'Make a phone or laptop recording sound like a studio.',
        body: [
          { steps: [
            'Select the audio clip and open Audio Effects in the Inspector.',
            'Choose the Voice Enhance or Podcast preset as a starting point.',
            'Low cut removes rumble from wind, traffic and air conditioning (80 to 100 Hz for voices).',
            'Noise reduction removes steady hiss and hum. Too much makes the voice sound underwater, so stay below 60 percent.',
            'Compressor makes quiet and loud words more even.',
            'Click Normalize so the loudest moment reaches -1 dB.'
          ] },
          'EQ shapes the tone: a little more EQ high (3 to 6 kHz) adds clarity; less EQ low removes boominess.',
          'Note: noise reduction is applied when you export, so the preview plays without it.'
        ],
        practice: 'Record yourself on your phone in a normal room and clean it up with the steps above.',
        tips: ['Reverb is great for music or special moments, but keep spoken voices dry.']
      },
      {
        id: 'music', title: 'Music and fades', minutes: 4, page: 'edit',
        goal: 'Fit music to your video and end it cleanly.',
        body: [
          'Place music on its own track. Trim it so it ends on a musical phrase, not in the middle of a note. Then add a 2 to 4 second fade out.',
          'To lower music while someone speaks, keyframe its volume: set a keyframe before the speech at the normal level, one just after the speech starts at 15 dB lower, and the reverse when the speech ends.',
          'Speed changes on audio keep the pitch natural, so a 105 percent music speed-up to fit your video will not sound like chipmunks.'
        ],
        practice: 'Add music under a 30-second edit, duck it under speech, and fade it out at the end.',
        tips: ['Cut music on the beat for invisible edits.']
      }
    ]
  },
  {
    id: 'm6', title: 'Module 6 · Finishing', lessons: [
      {
        id: 'deliver', title: 'Exporting for every platform', minutes: 5, page: 'deliver',
        goal: 'Choose the right export settings every time.',
        body: [
          'Open the Deliver page (Ctrl+E) and pick a preset. Each preset has the right size and format for its platform.',
          { list: [
            'YouTube 1080p, 4K or 8K: highest quality for YouTube. 8K uses H.265 for smaller files.',
            'TikTok and Instagram: 1080 pixels wide; use a vertical or square project.',
            'H.264 Master: a high-quality copy to keep.',
            'ProRes 422 HQ: for sending to another editor or colorist.',
            'Audio only: MP3 or WAV of your soundtrack.'
          ] },
          'Encoder: the GPU option uses your graphics card (for example Intel Quick Sync) and is fast. The CPU option takes longer but makes slightly smaller files.',
          'Range: choose In to Out marks to export only part of the timeline. This is handy for sending a quick preview.',
          'If your timeline has subtitles, Nitvi also saves a matching .srt file. Upload it to YouTube as captions.'
        ],
        practice: 'Export the same 10 seconds as YouTube 1080p and as TikTok, and compare the files.',
        tips: ['For quick drafts, export at a smaller resolution; your project stays 8K.']
      },
      {
        id: 'workflow', title: 'A professional workflow', minutes: 6, page: 'edit',
        goal: 'Put everything together from start to finish.',
        body: [
          'Professionals follow the same order on every project. It saves time because each step builds on the last.',
          { steps: [
            'Organize: import everything, watch it all, and drop markers on the best moments.',
            'Rough cut: put the story in order, too long at first.',
            'Fine cut: tighten the pacing, add J-cuts and L-cuts, and cut to the music.',
            'Effects and titles: stabilize, key, track, add titles and subtitles.',
            'Color: correct every shot, then apply one look.',
            'Sound: clean up voices, balance levels, fade music.',
            'Review: watch it once full screen as a viewer would, and fix what bothers you.',
            'Deliver: export and keep a master copy.'
          ] },
          'Save often (Ctrl+S). Nitvi also autosaves a recovery copy every 30 seconds.',
          { h: 'Final project' },
          'Make a 60-second video about your day: at least 12 shots, music cut on the beat, one title, three subtitles, a color look, clean voice audio and a fade to black. Export it for YouTube and as a TikTok version. When you can do this comfortably, you are editing like a professional.'
        ],
        practice: 'Complete the final project.',
        tips: ['Take a break before the final review. Fresh eyes catch more.']
      }
    ]
  }
];

export const ALL_LESSONS = MODULES.flatMap((m) => m.lessons.map((l) => ({ ...l, module: m.title })));
