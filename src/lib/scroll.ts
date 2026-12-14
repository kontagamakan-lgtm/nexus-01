/** Garde le texte en flux visible en bas du cadre. */
export function scrollToEnd(node: HTMLElement | null) {
  if (node) node.scrollTop = node.scrollHeight;
}
