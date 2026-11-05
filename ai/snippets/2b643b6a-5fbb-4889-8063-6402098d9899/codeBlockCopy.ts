type CopyButton = HTMLButtonElement;

export const extractCodeTextFromRenderedBlock = (wrapper: Element): string => {
  const pre = wrapper.querySelector('pre');
  if (!pre) return '';

  // Prism rendering here uses one <div> per line inside <pre>.
  // `textContent` of <pre> will concatenate without separators, so join lines explicitly.
  const lineNodes = Array.from(pre.querySelectorAll(':scope > div'));
  if (lineNodes.length > 0) {
    return lineNodes.map((n) => n.textContent ?? '').join('\n');
  }

  return pre.textContent ?? '';
};

export const tryHandleCodeBlockCopyClick = (container: HTMLElement, event: Event): boolean => {
  const target = event.target as HTMLElement | null;
  if (!target) return false;

  const button = target.closest('.code-copy-btn') as CopyButton | null;
  if (!button || !container.contains(button)) return false;

  event.preventDefault();
  event.stopPropagation();

  const wrapper = button.closest('.static-code-block');
  if (!wrapper) return true;

  const codeText = extractCodeTextFromRenderedBlock(wrapper);
  if (!codeText || !navigator?.clipboard) return true;

  navigator.clipboard
    .writeText(codeText)
    .then(() => {
      const originalTitle = button.getAttribute('title') || 'コードをコピー';
      const originalAria = button.getAttribute('aria-label') || originalTitle;
      button.setAttribute('title', 'コピーしました');
      button.setAttribute('aria-label', 'コピーしました');
      button.classList.add('bg-emerald-600', 'text-white');
      setTimeout(() => {
        button.setAttribute('title', originalTitle);
        button.setAttribute('aria-label', originalAria);
        button.classList.remove('bg-emerald-600', 'text-white');
      }, 1200);
    })
    .catch((err) => {
      // Keep existing behavior: just log.
      // eslint-disable-next-line no-console
      console.error('コードのコピーに失敗しました:', err);
    });

  return true;
};
