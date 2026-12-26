(() => {
  // Never execute browser DOM logic in a non-browser / Node.js environment
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const FRAME_COUNT = 72;
  const FRAME_PREFIX = 'ezgif-frame-';
  const FRAME_EXT = '.jpg';

  function startScrollAnimation() {
    const canvas = document.getElementById('frame-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
  const scrollTrack = document.getElementById('scroll-track');
  const loader = document.getElementById('loader');
  const loaderBar = document.getElementById('loader-bar');
  const loaderText = document.getElementById('loader-text');
  const progressBar = document.getElementById('progress-bar');
  const frameBadge = document.getElementById('frame-badge');
  const captions = Array.from(document.querySelectorAll('.caption'));
  const replayBtn = document.getElementById('replay-btn');
  const footerReplayBtn = document.getElementById('footer-replay-btn');
  const brandLink = document.getElementById('brand-link');

  const frames = new Array(FRAME_COUNT);
  let loadedCount = 0;
  let lastDrawnIndex = -1;
  let targetProgress = 0;
  let currentProgress = 0;
  let isAnimating = false;
  let rafId = null;

  function padFrame(num) {
    return String(num).padStart(3, '0');
  }

  function frameSrc(index) {
    return `${FRAME_PREFIX}${padFrame(index + 1)}${FRAME_EXT}`;
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const width = window.innerWidth;
    const height = window.innerHeight;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Force redraw at current frame after resize
    const idx = clampFrameIndex(Math.round(currentProgress * (FRAME_COUNT - 1)));
    drawFrame(idx, true);
  }

  function clampFrameIndex(idx) {
    return Math.max(0, Math.min(FRAME_COUNT - 1, idx));
  }

  function findNearestLoaded(index) {
    if (frames[index] && frames[index].complete && frames[index].naturalWidth > 0) {
      return frames[index];
    }
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const prev = index - offset;
      if (prev >= 0 && frames[prev] && frames[prev].complete && frames[prev].naturalWidth > 0) {
        return frames[prev];
      }
      const next = index + offset;
      if (next < FRAME_COUNT && frames[next] && frames[next].complete && frames[next].naturalWidth > 0) {
        return frames[next];
      }
    }
    return null;
  }

  function drawFrame(index, force = false) {
    if (!force && index === lastDrawnIndex) return;

    const img = findNearestLoaded(index);
    if (!img) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, vw, vh);

    // Fit the entire frame inside the viewport with no top/bottom/side clipping.
    const scale = Math.min(vw / iw, vh / ih);

    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (vw - dw) / 2;
    const dy = (vh - dh) / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, dw, dh);

    lastDrawnIndex = index;
  }

  function computeScrollProgress() {
    const rect = scrollTrack.getBoundingClientRect();
    const scrollable = scrollTrack.offsetHeight - window.innerHeight;
    if (scrollable <= 0) return 0;
    const scrolled = -rect.top;
    return Math.max(0, Math.min(1, scrolled / scrollable));
  }

  function updateCaptions(progress) {
    captions.forEach((el) => {
      const start = parseFloat(el.dataset.start);
      const peak = parseFloat(el.dataset.peak);
      const end = parseFloat(el.dataset.end);

      let opacity = 0;
      if (progress >= start && progress <= end) {
        if (progress <= peak) {
          opacity = (progress - start) / Math.max(0.0001, peak - start);
        } else {
          opacity = 1 - (progress - peak) / Math.max(0.0001, end - peak);
        }
      }

      // Smooth cubic easing on caption fade
      opacity = Math.max(0, Math.min(1, opacity));
      const eased = opacity * opacity * (3 - 2 * opacity);

      el.style.opacity = eased.toFixed(3);
      if (el.classList.contains('caption-hero')) {
        const yOffset = (1 - eased) * 18;
        el.style.transform = `translate3d(-50%, calc(-50% + ${yOffset.toFixed(1)}px), 0)`;
      } else {
        const yOffset = (1 - eased) * 24;
        el.style.transform = `translate3d(0, ${yOffset.toFixed(1)}px, 0)`;
      }

      el.classList.toggle('is-interactive', eased > 0.25);
    });
  }

  function updateChrome(progress, frameIndex) {
    progressBar.style.width = `${(progress * 100).toFixed(2)}%`;
    if (frameBadge) {
      frameBadge.textContent = `${padFrame(frameIndex + 1)} / ${FRAME_COUNT}`;
    }
  }

  function tick() {
    const diff = targetProgress - currentProgress;

    if (Math.abs(diff) < 0.0003) {
      currentProgress = targetProgress;
    } else {
      // Smooth damping for silky trackpad & mouse-wheel scrubbing
      currentProgress += diff * 0.14;
    }

    const frameIndex = clampFrameIndex(Math.round(currentProgress * (FRAME_COUNT - 1)));
    drawFrame(frameIndex);
    updateCaptions(currentProgress);
    updateChrome(currentProgress, frameIndex);

    if (Math.abs(targetProgress - currentProgress) >= 0.0003) {
      rafId = requestAnimationFrame(tick);
    } else {
      isAnimating = false;
      rafId = null;
    }
  }

  function scheduleTick() {
    if (!isAnimating) {
      isAnimating = true;
      rafId = requestAnimationFrame(tick);
    }
  }

  function onScroll() {
    targetProgress = computeScrollProgress();
    scheduleTick();
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function preloadFrames() {
    return new Promise((resolve) => {
      let finished = 0;

      const onAssetSettled = (index, ok) => {
        finished += 1;
        if (ok) loadedCount += 1;

        const pct = Math.round((finished / FRAME_COUNT) * 100);
        loaderBar.style.width = `${pct}%`;
        loaderText.textContent = `Loading frames ${loadedCount} / ${FRAME_COUNT}`;

        // Render frame 1 immediately as soon as it arrives
        if (index === 0 && ok) {
          drawFrame(0, true);
        }

        if (finished === FRAME_COUNT) {
          resolve();
        }
      };

      for (let i = 0; i < FRAME_COUNT; i++) {
        const img = new Image();
        img.decoding = 'async';
        img.src = frameSrc(i);
        frames[i] = img;

        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {}).finally(() => onAssetSettled(i, true));
          } else {
            onAssetSettled(i, true);
          }
        };
        img.onerror = () => onAssetSettled(i, false);
      }
    });
  }

  async function init() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    if (replayBtn) replayBtn.addEventListener('click', scrollToTop);
    if (footerReplayBtn) footerReplayBtn.addEventListener('click', scrollToTop);
    if (brandLink) {
      brandLink.addEventListener('click', (e) => {
        e.preventDefault();
        scrollToTop();
      });
    }

    targetProgress = computeScrollProgress();
    currentProgress = targetProgress;

    await preloadFrames();

    const initialIdx = clampFrameIndex(Math.round(currentProgress * (FRAME_COUNT - 1)));
    drawFrame(initialIdx, true);
    updateCaptions(currentProgress);
    updateChrome(currentProgress, initialIdx);

    loader.classList.add('is-hidden');
  }

    init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startScrollAnimation, { once: true });
  } else {
    startScrollAnimation();
  }
})();
