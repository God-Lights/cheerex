const toast = document.getElementById('toast');
let timer;

function say(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), 5000);
}

// 탭: 새로고침 없이 바꿔서 쓰던 글이 남게 한다. 스크립트가 없으면 링크로 동작한다.
function selectTab(tab) {
  for (const other of tab.parentElement.querySelectorAll('[role="tab"]')) {
    const on = other === tab;
    other.setAttribute('aria-selected', String(on));
    document.getElementById(other.getAttribute('aria-controls')).hidden = !on;
  }
  history.replaceState(null, '', tab.getAttribute('href'));
}

document.addEventListener('click', (event) => {
  const tab = event.target.closest('[role="tab"]');
  if (!tab || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  selectTab(tab);
});

document.addEventListener('input', (event) => {
  const { count } = event.target.dataset;
  if (count) document.getElementById(count).textContent = event.target.value.length;
});

document.addEventListener('change', (event) => {
  const input = event.target;
  if (!input.matches('input[data-preview]')) return;
  const image = input.parentElement.querySelector('img');
  const file = input.files[0];
  if (image.src) URL.revokeObjectURL(image.src);
  image.hidden = !file;
  if (!file) return image.removeAttribute('src');
  image.src = URL.createObjectURL(file);
  if (file.size > 5 * 1024 * 1024) say('사진이 5MB를 넘어요. 더 작은 사진을 골라 주세요.');
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.matches('form[data-api]')) return;
  event.preventDefault();
  if (form.dataset.confirm && !confirm(form.dataset.confirm)) return;
  const body = new FormData(form);
  const button = form.querySelector('button');
  // 오류 자리가 있는 폼은 버튼 옆에 보여준다. 모바일 키보드가 아래쪽 알림을 가리기 때문.
  const inline = form.querySelector('.form-error');
  const fail = (message) => {
    button.disabled = false;
    if (!inline) return say(message);
    document.activeElement?.blur();
    inline.textContent = message;
    inline.scrollIntoView({ block: 'nearest' });
  };
  if (inline) inline.textContent = '';
  button.disabled = true;
  try {
    const res = await fetch(form.getAttribute('action'), { method: 'POST', body });
    const data = await res.json().catch(() => ({}));
    // 401 이어도 로그인 페이지로 자동 이동하지 않고 안내만 한다.
    if (!res.ok) return fail(data.error || '처리하지 못했어요. 다시 시도해 주세요.');
    if (data.redirect) return location.assign(data.redirect);
    if (form.dataset.done) {
      form.reset();
      form.closest('details')?.removeAttribute('open');
      button.disabled = false;
      return say(form.dataset.done);
    }
    location.reload();
  } catch {
    fail('연결에 실패했어요. 잠시 후 다시 눌러 주세요.');
  }
});

// 선수 화면: 휴대폰에서는 스크롤하면 사진이 작아지며 이적 정보가 펼쳐진다. 스크립트가 없으면 모두 보인다.
const hero = document.querySelector('[data-hero]');
if (hero) {
  const board = document.getElementById('board');
  const pin = hero.querySelector('.pin');
  const frame = hero.querySelector('.frame');
  const image = frame.querySelector('img');
  const bye = hero.querySelector('.bye');
  const name = hero.querySelector('h1');
  const cta = hero.querySelector('.cta');
  const facts = hero.querySelector('.facts');
  const narrow = matchMedia('(max-width: 719px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let size = null;
  let queued = false;

  // 크기는 여기서만 잰다. 스크롤 중에는 배치를 건드리지 않고 transform 과 opacity 만 바꿔야 휴대폰에서 끊기지 않는다.
  const measure = () => {
    size = null;
    for (const element of [frame, bye, name, cta, facts]) element.removeAttribute('style');
    hero.classList.toggle('animate', narrow.matches && !still.matches);
    if (!hero.classList.contains('animate')) return;
    const factsHeight = facts.offsetHeight;
    // 다 내렸을 때 사진에 남는 높이. 너무 낮은 화면(가로 모드 등)에서는 움직이지 않는다.
    const space = pin.offsetHeight - factsHeight - name.offsetHeight - 14;
    if (space < 170) return hero.classList.remove('animate');
    if (!image.naturalWidth) return;
    const widthFor = (height) => (height * image.naturalWidth) / image.naturalHeight;
    // 낮은 화면이나 세로로 긴 사진은 처음부터 줄여서, 사진 아래 이름과 응원 버튼(70px 이상)이 첫 화면에 보이게 한다.
    const titleRow = Math.max(70, name.parentElement.offsetHeight);
    const start = Math.min(pin.clientWidth, widthFor(pin.offsetHeight - hero.offsetTop - titleRow));
    frame.style.width = `${start}px`;
    const scale = Math.min(start, widthFor(space)) / start;
    const photoEnd = frame.offsetHeight * scale;
    size = {
      room: hero.offsetHeight - pin.offsetHeight,
      scale,
      shrink: frame.offsetHeight - photoEnd,
      nameX: pin.clientWidth / 2 - (name.offsetLeft + name.offsetWidth / 2),
      nameY: photoEnd + 4 - name.offsetTop,
      factsY: photoEnd + 6 + name.offsetHeight - facts.offsetTop,
    };
  };

  const draw = () => {
    queued = false;
    if (!size) return;
    const p = Math.min(1, Math.max(0, scrollY / size.room));
    const fade = Math.max(0, 1 - p * 5);
    const up = `translate3d(0, ${-size.shrink * p}px, 0)`;
    frame.style.transform = `scale(${1 - (1 - size.scale) * p})`;
    bye.style.transform = up;
    bye.style.opacity = fade;
    cta.style.transform = up;
    cta.style.opacity = fade;
    cta.style.visibility = fade ? 'visible' : 'hidden';
    name.style.transform = `translate3d(${size.nameX * p}px, ${size.nameY * p}px, 0)`;
    facts.style.transform = `translate3d(0, ${size.factsY * p}px, 0)`;
    facts.style.opacity = Math.min(1, Math.max(0, p * 1.6 - 0.3));
  };
  const later = () => {
    if (!queued) requestAnimationFrame(draw);
    queued = true;
  };
  const reset = () => {
    measure();
    draw();
  };
  addEventListener('scroll', later, { passive: true });
  addEventListener('resize', reset);
  image.addEventListener('load', reset);
  reset();
  hero.querySelector('[data-open-tab]').addEventListener('click', (event) => {
    event.preventDefault();
    const tab = document.getElementById(`tab-${event.currentTarget.dataset.openTab}`);
    if (tab) selectTab(tab);
    board.scrollIntoView({ behavior: 'smooth' });
  });
  // 글을 올린 직후나 쓰기 링크로 들어오면 첫 화면을 건너뛴다.
  const query = new URLSearchParams(location.search);
  if (query.get('tab') === 'write') board.scrollIntoView();
  else if (query.has('new')) (document.getElementById(location.hash.slice(1)) ?? board).scrollIntoView();
}
