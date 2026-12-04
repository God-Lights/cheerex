const toast = document.getElementById('toast');
let timer;

function say(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), 5000);
}

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.matches('form[data-api]')) return;
  event.preventDefault();
  if (form.dataset.confirm && !confirm(form.dataset.confirm)) return;
  const body = new FormData(form);
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const res = await fetch(form.getAttribute('action'), { method: 'POST', body });
    const data = await res.json().catch(() => ({}));
    // 401 이어도 로그인 페이지로 자동 이동하지 않고 안내만 한다.
    if (!res.ok) return say(data.error || '처리하지 못했어요. 다시 시도해 주세요.');
    if (data.redirect) return location.assign(data.redirect);
    if (form.dataset.done) {
      form.reset();
      form.closest('details')?.removeAttribute('open');
      return say(form.dataset.done);
    }
    location.reload();
  } catch {
    say('연결에 실패했어요.');
  } finally {
    button.disabled = false;
  }
});
