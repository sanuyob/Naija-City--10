const DEFAULT_INTRO_VIDEO = 'assets/intro/naija-city-motor-hub-intro.mp4';

export function startCityIntro({ onFinish = () => {}, videoUrl = DEFAULT_INTRO_VIDEO } = {}) {
  const overlay = document.createElement('section');
  overlay.className = 'city-intro';
  overlay.id = 'city-intro';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Naija City opening cinematic');
  overlay.innerHTML =
    '<div class="city-intro-backdrop"></div>' +
    '<video class="city-intro-film" muted playsinline preload="auto" aria-hidden="true"></video>' +
    '<div class="city-intro-vignette"></div>' +
    '<div class="city-intro-copy">' +
      '<span class="city-intro-kicker">A NEW CITY IS WAITING</span>' +
      '<div class="city-intro-mark">N</div>' +
      '<h1>NAIJA <span>CITY</span></h1>' +
      '<p>LAGOS, NIGERIA</p>' +
      '<div class="city-intro-rule"><i></i></div>' +
      '<button type="button" class="city-intro-enter">ENTER THE CITY <span>↗</span></button>' +
      '<small class="city-intro-skip">OPEN WORLD · YOUR STORY STARTS HERE</small>' +
    '</div>';
  document.body.appendChild(overlay);

  const video = overlay.querySelector('video');
  const enter = overlay.querySelector('button');
  let finished = false;
  let fallbackTimer = 0;

  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(fallbackTimer);
    video.pause();
    overlay.classList.add('city-intro-exit');
    window.setTimeout(() => overlay.remove(), 600);
    onFinish();
  };

  enter.addEventListener('click', finish, { once: true });
  video.addEventListener('ended', finish, { once: true });
  video.addEventListener('error', () => overlay.classList.add('city-intro-no-film'), { once: true });

  // Blender render is optional: the animated title remains available if it has not streamed.
  video.src = videoUrl;
  video.play().catch(() => overlay.classList.add('city-intro-no-film'));
  fallbackTimer = window.setTimeout(finish, 9000);

  return { finish, element: overlay };
}
