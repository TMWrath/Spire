// Measure the active line with the same wrapping and typography as the textarea.
function textareaCaret(field: HTMLTextAreaElement, bounds: DOMRect): DOMRect {
  const style = getComputedStyle(field);
  const mirror = document.createElement('div');
  mirror.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;box-sizing:border-box;overflow:hidden;';
  for (const name of ['font','line-height','letter-spacing','word-spacing','tab-size','text-indent','text-align','direction','padding','overflow-wrap','word-break']) {
    mirror.style.setProperty(name, style.getPropertyValue(name));
  }
  mirror.style.width = `${field.clientWidth}px`;
  mirror.style.whiteSpace = field.wrap === 'off' ? 'pre' : 'pre-wrap';
  const offset = field.selectionDirection === 'backward' ? field.selectionStart : field.selectionEnd;
  mirror.textContent = field.value.slice(0, offset);
  const tail = document.createElement('span');
  tail.textContent = field.value.slice(offset) || '\u200b';
  mirror.append(tail);
  document.body.append(mirror);
  const range = document.createRange();
  range.setStart(tail.firstChild!, 0);
  range.collapse(true);
  const caret = range.getBoundingClientRect();
  mirror.remove();
  return new DOMRect(bounds.left + field.clientLeft + caret.left - field.scrollLeft,
    bounds.top + field.clientTop + caret.top - field.scrollTop, caret.width, caret.height);
}

// Some mobile browsers resize only the visual viewport when the keyboard opens.
export function installMobileKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const root = document.documentElement;
  const touch = matchMedia('(any-pointer: coarse)');
  const keyboard = (navigator as Navigator & {virtualKeyboard?: EventTarget & {boundingRect: DOMRectReadOnly}}).virtualKeyboard;
  let frame = 0;
  let layoutWidth = window.innerWidth;
  let restingHeight = window.innerHeight;
  const update = () => {
    frame = 0;
    const field = document.activeElement;
    const editable = field instanceof HTMLElement && (field.isContentEditable ||
      field.matches('textarea:not([readonly]):not([inputmode="none"]), input:is([type="text"],[type="search"],[type="email"],[type="url"],[type="tel"],[type="password"],[type="number"],:not([type])):not([readonly]):not([inputmode="none"])'));
    const height = window.innerHeight;
    if (layoutWidth !== window.innerWidth || !editable) {
      layoutWidth = window.innerWidth;
      restingHeight = height;
    } else {
      restingHeight = Math.max(restingHeight, height);
    }
    const inset = restingHeight - viewport.height;
    const keyboardBox = keyboard?.boundingRect;
    const visualBottom = viewport.offsetTop + viewport.height;
    const fieldBox = editable ? field.getBoundingClientRect() : null;
    const docked = keyboardBox && fieldBox && keyboardBox.height > 0 &&
      keyboardBox.left < fieldBox.right && keyboardBox.right > fieldBox.left &&
      keyboardBox.top > viewport.offsetTop && keyboardBox.top < visualBottom && keyboardBox.bottom >= visualBottom - 1;
    const bottomEdge = docked ? keyboardBox.top : visualBottom;
    const viewportOnlyInset = height - viewport.height;
    if (!editable || Math.abs(viewport.scale - 1) > .01 || (!docked && (touch.matches ? inset : viewportOnlyInset) < 80)) {
      root.style.removeProperty('--spire-keyboard-height');
      root.style.removeProperty('--spire-keyboard-top');
      root.removeAttribute('data-keyboard-open');
      return;
    }
    root.style.setProperty('--spire-keyboard-height', `${bottomEdge - viewport.offsetTop}px`);
    root.style.setProperty('--spire-keyboard-top', `${viewport.offsetTop}px`);
    root.setAttribute('data-keyboard-open', '');
    const bounds = field.getBoundingClientRect();
    const selection = field.isContentEditable ? getSelection() : null;
    let target = bounds;
    if (selection?.focusNode && field.contains(selection.focusNode) && selection.rangeCount) {
      const caret = document.createRange();
      caret.setStart(selection.focusNode, selection.focusOffset);
      const rect = caret.getBoundingClientRect();
      if (rect.height) target = rect;
    }
    const top = viewport.offsetTop + 8;
    const bottom = bottomEdge - 8;
    if (field instanceof HTMLTextAreaElement) {
      const caret = textareaCaret(field, bounds);
      if (caret.height) {
        const upper = Math.max(top, bounds.top + 4);
        const lower = Math.min(bottom, bounds.bottom - 4);
        if (lower > upper) {
          const before = field.scrollTop;
          field.scrollTop += caret.bottom > lower ? caret.bottom - lower : Math.min(0, caret.top - upper);
          target = new DOMRect(caret.x, caret.y - (field.scrollTop - before), caret.width, caret.height);
        }
      }
    }
    if (target === bounds) {
      if (target.bottom <= bottom && target.top >= top) return;
      field.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
      return;
    }
    // A rich editor can be taller than the screen: reveal the caret, not the whole editor.
    for (let parent = field.parentElement; parent; parent = parent.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(parent).overflowY) || parent.scrollHeight <= parent.clientHeight) continue;
      const box = parent.getBoundingClientRect();
      const upper = Math.max(top, box.top + 8), lower = Math.min(bottom, box.bottom - 8);
      if (lower <= upper) continue;
      const delta = target.bottom > lower ? target.bottom - lower : Math.min(0, target.top - upper);
      const before = parent.scrollTop;
      parent.scrollTop += delta;
      const moved = parent.scrollTop - before;
      if (moved) target = new DOMRect(target.x, target.y - moved, target.width, target.height);
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  keyboard?.addEventListener('geometrychange', schedule);
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  for (const event of ['focusin', 'focusout', 'input', 'selectionchange']) document.addEventListener(event, schedule);
}
