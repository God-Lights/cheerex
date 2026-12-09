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

// 선수 화면: 휴대폰에서는 조금 내리면 사진이 작아지며 이적 정보가 펼쳐진다. 스크립트가 없으면 모두 보인다.
// 손가락 스크롤 중에는 iPhone 이 스크립트 움직임을 드문드문 그려서, 스크롤을 따라가지 않고 CSS 전환을 한 번 재생한다.
const hero = document.querySelector('[data-hero]');
if (hero) {
  const board = document.getElementById('board');
  const pin = hero.querySelector('.pin');
  const frame = hero.querySelector('.frame');
  const image = frame.querySelector('img');
  const name = hero.querySelector('h1');
  const facts = hero.querySelector('.facts');
  const narrow = matchMedia('(max-width: 719px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let measured = false;
  let start = 0; // 이 위치를 지나 내리면 펼친다

  // 머리글이 거의 올라가 화면이 고정되기 직전에 펼친다. 더 일찍 펼치면 마감일 줄이 하단 메뉴에 걸린다.
  const toggle = () => hero.classList.toggle('compact', measured && scrollY > start);

  const stop = () => {
    measured = false;
    hero.classList.remove('animate', 'compact', 'ready');
    frame.style.removeProperty('width');
  };

  // 펼친 모습의 위치는 처음, 화면 크기 변경, 사진 로드 때 계산해 CSS 변수로 넘긴다.
  // offset 값은 transform 의 영향을 받지 않아서, 펼친 상태에서 다시 재도 전환이 끊기지 않는다.
  const measure = () => {
    if (!narrow.matches || still.matches) return stop();
    hero.classList.add('animate');
    const factsHeight = facts.offsetHeight;
    // 펼쳤을 때 사진에 남는 높이. 너무 낮은 화면(가로 모드 등)에서는 움직이지 않는다.
    const space = pin.offsetHeight - factsHeight - name.offsetHeight - 14;
    if (space < 170) return stop();
    if (!image.naturalWidth) return;
    const widthFor = (height) => (height * image.naturalWidth) / image.naturalHeight;
    // 낮은 화면이나 세로로 긴 사진은 처음부터 줄여서, 사진 아래 이름과 응원 버튼(70px 이상)이 첫 화면에 보이게 한다.
    const titleRow = Math.max(70, name.parentElement.offsetHeight);
    const width = Math.min(pin.clientWidth, widthFor(pin.offsetHeight - hero.offsetTop - titleRow));
    frame.style.width = `${width}px`;
    const scale = Math.min(width, widthFor(space)) / width;
    const photoEnd = frame.offsetHeight * scale;
    const set = (key, value) => hero.style.setProperty(key, value);
    set('--scale', scale);
    set('--up', `${photoEnd - frame.offsetHeight}px`);
    set('--name-x', `${pin.clientWidth / 2 - (name.offsetLeft + name.offsetWidth / 2)}px`);
    set('--name-y', `${photoEnd + 4 - name.offsetTop}px`);
    set('--facts-y', `${photoEnd + 6 + name.offsetHeight - facts.offsetTop}px`);
    start = hero.offsetTop - 8;
    measured = true;
    toggle();
    // 처음 상태는 바로 보여주고, 그 뒤의 변화부터 전환을 재생한다.
    requestAnimationFrame(() => requestAnimationFrame(() => measured && hero.classList.add('ready')));
  };

  addEventListener('scroll', toggle, { passive: true });
  addEventListener('resize', measure);
  image.addEventListener('load', measure);
  measure();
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
