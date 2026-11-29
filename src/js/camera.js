// Take a photo with the computer's camera. Resolves to the saved file path (in C:\Nitvi\media\Pictures) or null.
import { el, toast } from './util.js';

export async function captureFromCamera() {
  let stream = null, devices = [], mirror = true, timer = 0;
  const video = el('video', { autoplay: true, playsinline: true, muted: true, class: 'cam-video' });
  const flash = el('div', { class: 'cam-flash' });
  const count = el('div', { class: 'cam-count' });
  const sel = el('select', {});
  const status = el('div', { class: 'muted small' }, 'Starting camera…');
  const start = async (id) => {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false });
      video.srcObject = stream;
      await video.play().catch(() => {});
      const s = stream.getVideoTracks()[0].getSettings();
      status.textContent = `${s.width || video.videoWidth}×${s.height || video.videoHeight}`;
      if (!devices.length) {
        devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        sel.innerHTML = '';
        devices.forEach((d, i) => sel.appendChild(el('option', { value: d.deviceId }, d.label || 'Camera ' + (i + 1))));
        sel.value = s.deviceId || '';
      }
    } catch (e) {
      status.textContent = 'No camera found, or access was blocked (' + (e.name || e.message) + ').';
    }
  };
  sel.addEventListener('change', () => start(sel.value));
  const mirrorCb = el('input', { type: 'checkbox' }); mirrorCb.checked = true;
  mirrorCb.addEventListener('change', () => { mirror = mirrorCb.checked; video.style.transform = mirror ? 'scaleX(-1)' : ''; });
  video.style.transform = 'scaleX(-1)';
  const timerSel = el('select', {}, el('option', { value: 0 }, 'No timer'), el('option', { value: 3 }, '3 s timer'), el('option', { value: 10 }, '10 s timer'));
  timerSel.addEventListener('change', () => { timer = +timerSel.value; });

  return new Promise((resolve) => {
    const back = el('div', { class: 'modal-back' });
    const close = (v) => { if (stream) stream.getTracks().forEach((t) => t.stop()); back.remove(); resolve(v); };
    const shoot = async () => {
      if (!video.videoWidth) { toast('Camera is not ready yet'); return; }
      for (let i = timer; i > 0; i--) { count.textContent = i; count.style.display = 'grid'; await new Promise((r) => setTimeout(r, 1000)); }
      count.style.display = 'none';
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      const x = c.getContext('2d');
      if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
      x.drawImage(video, 0, 0);
      flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const p = await window.nitvi.labExport(c.toDataURL('image/png'), 'Camera ' + stamp, 'png');
      toast('Photo saved');
      close(p);
    };
    const box = el('div', { class: 'modal cam-modal' },
      el('h3', {}, 'Take a photo'),
      el('div', { class: 'cam-view' }, video, count, flash),
      el('div', { class: 'cam-controls' }, sel, timerSel, el('label', { class: 'lab-check' }, mirrorCb, 'Mirror'), status),
      el('div', { class: 'mfoot' }, el('button', { onclick: () => close(null) }, 'Cancel'), el('button', { class: 'primary cam-shoot', onclick: shoot }, '● Capture')));
    back.appendChild(box);
    back.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(null); if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shoot(); } });
    document.getElementById('modalRoot').appendChild(back);
    box.tabIndex = -1; box.focus();
    start();
  });
}
