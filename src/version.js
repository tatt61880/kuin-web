(function () {
  'use strict';

  const label = document.querySelector('header .version-info');
  if (!label) return;

  const header = label.closest('header');
  const tooltip = document.createElement('span');
  tooltip.className = 'version-tooltip';
  tooltip.setAttribute('aria-hidden', 'true');
  tooltip.textContent = label.getAttribute('aria-description');
  let timer;

  function hide() {
    clearTimeout(timer);
    tooltip.remove();
  }

  function show() {
    clearTimeout(timer);
    header.append(tooltip);
    // タイトルの折り返しで日付が左右どちらの端に来ても、吹き出しをヘッダーの幅に収める。
    const rect = label.getBoundingClientRect();
    const center = rect.left + rect.width / 2 - header.getBoundingClientRect().left - header.clientLeft;
    const left = Math.max(4, Math.min(center - tooltip.offsetWidth / 2, header.clientWidth - tooltip.offsetWidth - 4));
    tooltip.style.left = `${left}px`;
    tooltip.style.setProperty('--arrow-left', `${center - left}px`);
  }

  label.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') show();
  });
  label.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') hide();
  });
  // WebKitではタップでもclickのpointerTypeがmouseになることがある。
  let pressedWithMouse = false;
  label.addEventListener('pointerdown', (event) => {
    pressedWithMouse = event.pointerType === 'mouse';
  });
  label.addEventListener('click', () => {
    if (pressedWithMouse) {
      if (!tooltip.isConnected) show();
      return;
    }
    if (tooltip.isConnected) hide();
    else {
      show();
      timer = setTimeout(hide, 3000);
    }
  });
  label.addEventListener('focus', () => {
    if (label.matches(':focus-visible')) show();
  });
  label.addEventListener('blur', hide);
  document.addEventListener('pointerdown', (event) => {
    if (!label.contains(event.target)) hide();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide();
  });
  window.addEventListener('resize', hide);
  window.addEventListener('pagehide', hide);
})();
