// Is the user typing somewhere, or holding a modifier? Then single-key shortcuts stay out of the way.
export const isTyping = (e) =>
  Boolean(e.target.closest?.('input, textarea, select, [contenteditable="true"]')) || e.metaKey || e.ctrlKey || e.altKey;
