// FFmpeg helpers: probing, proxy generation and export encoding.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

let ffmpegPath = require('ffmpeg-static');
// Inside a packaged app the binary lives in app.asar.unpacked
if (ffmpegPath && ffmpegPath.includes('app.asar') && !ffmpegPath.includes('app.asar.unpacked')) {
  ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
}

function run(args, onStderr, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, args, { windowsHide: true, cwd: opts.cwd });
    if (opts.onSpawn) opts.onSpawn(p);
    let err = '';
    p.stderr.on('data', (d) => {
      const s = d.toString();
      err += s;
      if (err.length > 200000) err = err.slice(-100000);
      if (onStderr) onStderr(s);
    });
    p.on('error', reject);
    p.on('close', (code) => resolve({ code, stderr: err }));
  });
}

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.bmp', '.gif', '.webp', '.tif', '.tiff'];
const AUDIO_EXT = ['.mp3', '.wav', '.aac', '.m4a', '.flac', '.ogg', '.opus', '.aif', '.aiff', '.wma'];

async function probe(file) {
  const ext = path.extname(file).toLowerCase();
  const { stderr } = await run(['-hide_banner', '-i', file]);
  const info = {
    path: file,
    name: path.basename(file),
    duration: 0,
    width: 0,
    height: 0,
    fps: 0,
    hasVideo: false,
    hasAudio: false,
    vcodec: '',
    acodec: '',
    type: 'video'
  };
  const dm = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (dm) info.duration = (+dm[1]) * 3600 + (+dm[2]) * 60 + parseFloat(dm[3]);
  const vm = stderr.match(/Stream #[^\n]*Video:\s*([^\s,]+)[^\n]*?(\d{2,5})x(\d{2,5})/);
  if (vm && !/attached pic/.test(vm[0])) {
    info.hasVideo = true;
    info.vcodec = vm[1];
    info.width = +vm[2];
    info.height = +vm[3];
    const fm = vm[0].match(/([\d.]+)\s*fps/) || vm[0].match(/([\d.]+)\s*tbr/);
    if (fm) info.fps = parseFloat(fm[1]);
  }
  const am = stderr.match(/Stream #[^\n]*Audio:\s*([^\s,]+)/);
  if (am) {
    info.hasAudio = true;
    info.acodec = am[1];
  }
  if (IMAGE_EXT.includes(ext)) {
    info.type = 'image';
    info.hasAudio = false;
    info.duration = 5;
  } else if (!info.hasVideo && (info.hasAudio || AUDIO_EXT.includes(ext))) {
    info.type = 'audio';
  }
  return info;
}

// Codecs Chromium can decode natively inside Electron.
const PLAYABLE_V = ['h264', 'vp8', 'vp9', 'av1', 'theora', 'mjpeg'];
const PLAYABLE_A = ['aac', 'mp3', 'opus', 'vorbis', 'flac', 'pcm_s16le', 'pcm_s24le', 'pcm_f32le', 'pcm_u8', 'pcm_s32le'];
const PLAYABLE_CONT = ['.mp4', '.m4v', '.mov', '.webm', '.mkv', '.ogg', '.ogv', '.mp3', '.wav', '.m4a', '.aac', '.flac', '.opus'];

function needsProxy(info) {
  if (info.type === 'image') return false;
  const ext = path.extname(info.path).toLowerCase();
  if (!PLAYABLE_CONT.includes(ext)) return true;
  if (info.hasVideo && !PLAYABLE_V.includes(info.vcodec)) return true;
  if (info.hasAudio && !PLAYABLE_A.some((a) => info.acodec.startsWith(a))) return true;
  return false;
}

function parseTime(s) {
  const m = s.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]);
}

async function makeProxy(info, outDir, onProgress) {
  fs.mkdirSync(outDir, { recursive: true });
  const base = path.basename(info.path).replace(/[^\w.-]+/g, '_');
  const out = path.join(outDir, `${base}.${Date.now()}.proxy.mp4`);
  const args = ['-hide_banner', '-y', '-i', info.path];
  if (info.hasVideo) {
    args.push('-map', '0:v:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-g', '12',
      '-vf', "scale='min(3840,iw)':-2");
  }
  if (info.hasAudio) args.push('-map', '0:a:0?', '-c:a', 'aac', '-b:a', '256k');
  args.push('-movflags', '+faststart', out);
  const { code, stderr } = await run(args, (s) => {
    const t = parseTime(s);
    if (t != null && info.duration && onProgress) onProgress(Math.min(1, t / info.duration));
  });
  if (code !== 0) throw new Error('Proxy failed: ' + stderr.slice(-500));
  return out;
}

// Lightweight editing proxy: small, video only, a keyframe every 6 frames so scrubbing is instant.
async function makeEditProxy(info, outDir, width, onProgress) {
  fs.mkdirSync(outDir, { recursive: true });
  const base = path.basename(info.path).replace(/[^\w.-]+/g, '_');
  const out = path.join(outDir, `${base}.${width}p.${Date.now()}.edit.mp4`);
  const args = ['-hide_banner', '-y', '-i', info.path, '-map', '0:v:0', '-an',
    '-vf', `scale='min(${width},iw)':-2`, '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'fastdecode', '-crf', '23',
    '-g', '6', '-bf', '0', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out];
  const { code, stderr } = await run(args, (s) => {
    const t = parseTime(s);
    if (t != null && info.duration && onProgress) onProgress(Math.min(1, t / info.duration));
  });
  if (code !== 0) throw new Error('Proxy failed: ' + stderr.slice(-400));
  return out;
}

// ---------- Stabilizer (libvidstab, two passes) ----------
// smoothing: frames used to smooth the camera path (higher = steadier). Returns the stabilized file path.
let stabProc = null;
async function stabilize(info, outDir, smoothing, onProgress) {
  fs.mkdirSync(outDir, { recursive: true });
  const base = path.basename(info.path).replace(/[^\w.-]+/g, '_');
  const stamp = Date.now();
  const trf = `stab_${stamp}.trf`; // relative name: vidstab's option parser can't take "C:\" paths
  const out = path.join(outDir, `${base}.${stamp}.stabilized.mp4`);
  const prog = (offset) => (s) => {
    const t = parseTime(s);
    if (t != null && info.duration && onProgress) onProgress(Math.min(1, offset + (t / info.duration) * 0.5));
  };
  const keep = { cwd: outDir, onSpawn: (p) => (stabProc = p) };
  let r = await run(['-hide_banner', '-y', '-i', info.path, '-vf', `vidstabdetect=shakiness=8:accuracy=15:stepsize=6:result=${trf}`, '-f', 'null', '-'], prog(0), keep);
  if (r.code !== 0) throw new Error('Motion analysis failed: ' + r.stderr.slice(-400));
  const args = ['-hide_banner', '-y', '-i', info.path,
    '-vf', `vidstabtransform=input=${trf}:smoothing=${Math.round(smoothing)}:optzoom=1:zoomspeed=0.25:interpol=bicubic,unsharp=5:5:0.6:3:3:0.3`,
    '-map', '0:v:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-g', '12'];
  if (info.hasAudio) args.push('-map', '0:a:0?', '-c:a', 'aac', '-b:a', '256k');
  args.push('-movflags', '+faststart', out);
  r = await run(args, prog(0.5), keep);
  stabProc = null;
  try { fs.unlinkSync(path.join(outDir, trf)); } catch (e) {}
  if (r.code !== 0) throw new Error('Stabilizing failed: ' + r.stderr.slice(-400));
  return out;
}
function cancelStabilize() { if (stabProc) try { stabProc.kill('SIGKILL'); } catch (e) {} }

// ---------- GPU encoder detection ----------
// Tries each hardware encoder with a tiny test encode; result is cached for the session.
let encoderCache = null;
async function detectEncoders() {
  if (encoderCache) return encoderCache;
  const candidates = [
    ['nvenc', 'h264_nvenc', 'hevc_nvenc', 'NVIDIA NVENC'],
    ['qsv', 'h264_qsv', 'hevc_qsv', 'Intel Quick Sync'],
    ['amf', 'h264_amf', 'hevc_amf', 'AMD AMF'],
    ['vt', 'h264_videotoolbox', 'hevc_videotoolbox', 'Apple VideoToolbox']
  ];
  const ok = async (enc) => (await run(['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=1280x720:d=0.2', '-pix_fmt', 'yuv420p', '-c:v', enc, '-f', 'null', '-'])).code === 0;
  const found = [];
  for (const [id, h264, hevc, label] of candidates) {
    if (process.platform !== 'darwin' && id === 'vt') continue;
    if (process.platform === 'darwin' && id !== 'vt') continue;
    if (await ok(h264)) found.push({ id, h264, hevc: (await ok(hevc)) ? hevc : null, label });
  }
  encoderCache = found;
  return found;
}

// video codec arguments for hardware encoders (quality ~ crf-like scale)
function hwArgs(enc, codec, q) {
  const name = codec === 'hevc' ? enc.hevc : enc.h264;
  switch (enc.id) {
    case 'nvenc': return ['-c:v', name, '-preset', 'p5', '-rc', 'vbr', '-cq', String(q), '-b:v', '0', '-pix_fmt', 'yuv420p'];
    case 'qsv': return ['-c:v', name, '-preset', 'medium', '-global_quality', String(q), '-look_ahead', '0', '-pix_fmt', 'nv12'];
    case 'amf': return ['-c:v', name, '-quality', 'balanced', '-rc', 'cqp', '-qp_i', String(q), '-qp_p', String(q + 2), '-pix_fmt', 'nv12'];
    case 'vt': return ['-c:v', name, '-q:v', String(Math.max(30, 100 - q * 2)), '-pix_fmt', 'yuv420p'];
    default: return null;
  }
}

// ---------- Export ----------
class ExportJob {
  constructor(opts, onProgress) {
    this.opts = opts;
    this.onProgress = onProgress;
    this.proc = null;
    this.stderr = '';
  }

  start() {
    const o = this.opts;
    const args = ['-hide_banner', '-y'];
    const video = !o.audioOnly;
    const yuv = o.pixfmt === 'yuv420p';
    if (video) args.push('-f', 'rawvideo', '-pix_fmt', yuv ? 'yuv420p' : 'rgba', ...(yuv ? ['-color_range', 'tv', '-colorspace', 'bt709'] : []), '-s', `${o.width}x${o.height}`, '-r', String(o.fps), '-i', 'pipe:0');
    const useAudio = o.format !== 'gif';
    const filters = [];
    const labels = [];
    let inputIdx = video ? 1 : 0;
    if (useAudio) {
      o.audio.forEach((a, i) => {
        args.push('-i', a.path);
        const idx = inputIdx++;
        const l = `a${i}`;
        const sp = a.speed || 1;
        let f = `[${idx}:a]atrim=start=${a.in.toFixed(4)}:end=${(a.in + a.duration * sp).toFixed(4)},asetpts=PTS-STARTPTS`;
        f += ',aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';
        if (sp !== 1) {
          let s = sp;
          const chain = [];
          while (s > 2) { chain.push(2); s /= 2; }
          while (s < 0.5) { chain.push(0.5); s /= 0.5; }
          chain.push(s);
          f += chain.map((x) => `,atempo=${x.toFixed(5)}`).join('');
        }
        const fx = a.afx || {};
        if (fx.denoise > 0) f += `,afftdn=nr=${(6 + fx.denoise * 30).toFixed(1)}:nf=-${(30 + fx.denoise * 20).toFixed(0)}`;
        if (fx.lowcut > 10) f += `,highpass=f=${fx.lowcut.toFixed(0)}`;
        if (fx.eqLow) f += `,bass=g=${fx.eqLow.toFixed(2)}:f=120`;
        if (fx.eqMid) f += `,equalizer=f=1000:t=q:w=0.9:g=${fx.eqMid.toFixed(2)}`;
        if (fx.eqHigh) f += `,treble=g=${fx.eqHigh.toFixed(2)}:f=6000`;
        if (fx.comp > 0) f += `,acompressor=threshold=${(-10 - fx.comp * 25).toFixed(1)}dB:ratio=${(1 + fx.comp * 7).toFixed(2)}:attack=5:release=120:makeup=${(1 + fx.comp * 0.8).toFixed(2)}`;
        if (fx.reverb > 0) {
          const r = fx.reverb;
          f += `,aecho=0.8:${(0.5 + r * 0.4).toFixed(2)}:43|61|89|127|181:${[0.5, 0.42, 0.35, 0.28, 0.2].map((x) => (x * r).toFixed(3)).join('|')}`;
        }
        if (a.volExpr) f += `,volume='${a.volExpr}':eval=frame`;
        else f += `,volume=${a.volume.toFixed(4)}`;
        if (a.pan) f += `,pan=stereo|c0=${(1 - Math.max(0, a.pan)).toFixed(3)}*c0|c1=${(1 + Math.min(0, a.pan)).toFixed(3)}*c1`;
        if (a.fadeIn > 0) f += `,afade=t=in:st=0:d=${a.fadeIn.toFixed(3)}`;
        if (a.fadeOut > 0) f += `,afade=t=out:st=${Math.max(0, a.duration - a.fadeOut).toFixed(3)}:d=${a.fadeOut.toFixed(3)}`;
        const ms = Math.max(0, Math.round(a.start * 1000));
        f += `,adelay=${ms}|${ms}[${l}]`;
        filters.push(f);
        labels.push(`[${l}]`);
      });
    }
    if (!labels.length && o.audioOnly) {
      args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
      filters.push(`[${inputIdx}:a]atrim=0:${o.duration.toFixed(4)}[aout]`);
    } else if (labels.length) {
      filters.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:dropout_transition=0,volume=${o.masterVolume.toFixed(3)},alimiter=limit=0.97:level=false,apad,atrim=0:${o.duration.toFixed(4)}[aout]`);
    }
    const hasAudio = filters.length > 0;
    if (hasAudio) args.push('-filter_complex', filters.join(';'));

    const fmt = o.format;
    if (video) args.push('-map', '0:v');
    if (hasAudio) args.push('-map', '[aout]');

    if (fmt === 'gif') {
      args.push('-vf', (yuv ? '' : 'vflip,') + 'split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer', '-loop', '0');
    } else if (fmt === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', '320k');
    } else if (fmt === 'wav') {
      args.push('-c:a', 'pcm_s24le');
    } else {
      // 16K: frames are rendered at half size on the GPU and upscaled here with Lanczos
      const vf = [!yuv ? 'vflip' : null, o.upscale ? `scale=${o.upscale.w}:${o.upscale.h}:flags=lanczos` : null].filter(Boolean).join(',');
      if (vf) args.push('-vf', vf);
      if (fmt === 'webm') {
        args.push('-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(o.crf + 12), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-pix_fmt', 'yuv420p');
        if (hasAudio) args.push('-c:a', 'libopus', '-b:a', '192k');
      } else if (fmt === 'mov-prores') {
        args.push('-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le', '-vendor', 'apl0');
        if (hasAudio) args.push('-c:a', 'pcm_s16le');
      } else if ((fmt === 'mp4-h264' || fmt === 'mp4-h265') && o.hw && (fmt === 'mp4-h264' || o.hw.hevc)) {
        // GPU encoder
        args.push(...hwArgs(o.hw, fmt === 'mp4-h265' ? 'hevc' : 'h264', o.crf + (fmt === 'mp4-h265' ? 4 : 2)));
        if (fmt === 'mp4-h265') args.push('-tag:v', 'hvc1');
        if (hasAudio) args.push('-c:a', 'aac', '-b:a', '320k');
        args.push('-movflags', '+faststart');
      } else if (fmt === 'mp4-h265') {
        args.push('-c:v', 'libx265', '-preset', o.preset, '-crf', String(o.crf + 4), '-pix_fmt', 'yuv420p', '-tag:v', 'hvc1');
        if (hasAudio) args.push('-c:a', 'aac', '-b:a', '320k');
        args.push('-movflags', '+faststart');
      } else {
        args.push('-c:v', 'libx264', '-preset', o.preset, '-crf', String(o.crf), '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709');
        if (hasAudio) args.push('-c:a', 'aac', '-b:a', '320k');
        args.push('-movflags', '+faststart');
      }
    }
    if (video && !hasAudio) args.push('-an');
    // label the picture as standard HD color (BT.709, TV range) so every player shows the right colors
    if (video && fmt !== 'gif' && fmt !== 'mov-prores') args.push('-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv');
    args.push('-t', o.duration.toFixed(4), o.output);

    this.proc = spawn(ffmpegPath, args, { windowsHide: true });
    this.proc.stderr.on('data', (d) => {
      this.stderr += d.toString();
      if (this.stderr.length > 100000) this.stderr = this.stderr.slice(-50000);
    });
    this.done = new Promise((resolve) => this.proc.on('close', (code) => resolve(code)));
    this.proc.stdin.on('error', () => {});
    if (!video) this.proc.stdin.end();
  }

  writeFrame(buf) {
    return new Promise((resolve, reject) => {
      if (!this.proc || this.proc.exitCode !== null) return reject(new Error('Encoder stopped: ' + this.stderr.slice(-600)));
      const ok = this.proc.stdin.write(buf);
      if (ok) resolve();
      else this.proc.stdin.once('drain', resolve);
    });
  }

  async finish() {
    this.proc.stdin.end();
    const code = await this.done;
    if (code !== 0) throw new Error('Export failed: ' + this.stderr.slice(-800));
    return this.opts.output;
  }

  cancel() {
    try { this.proc.stdin.destroy(); } catch (e) {}
    try { this.proc.kill('SIGKILL'); } catch (e) {}
    setTimeout(() => { try { fs.unlinkSync(this.opts.output); } catch (e) {} }, 500);
  }
}

// Extract a still frame (used for media pool thumbnails of non-playable media)
async function grabFrame(file, t, out) {
  const { code } = await run(['-hide_banner', '-y', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=320:-2', out]);
  return code === 0 ? out : null;
}

module.exports = { probe, needsProxy, makeProxy, ExportJob, grabFrame, ffmpegPath, stabilize, cancelStabilize, detectEncoders, makeEditProxy };
