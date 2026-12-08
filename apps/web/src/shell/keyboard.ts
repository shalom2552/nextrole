const keyboardGap = 150;

export function watchKeyboard(win: Window, root: HTMLElement): () => void {
  let width = win.innerWidth;
  let tallest = win.innerHeight;
  const check = () => {
    if (win.innerWidth !== width) {
      width = win.innerWidth;
      tallest = win.innerHeight;
    }
    tallest = Math.max(tallest, win.innerHeight);
    const view = win.visualViewport;
    const seen = Math.min(win.innerHeight, view ? view.height * view.scale : win.innerHeight);
    root.toggleAttribute("data-keyboard", tallest - seen > keyboardGap);
  };
  const off = new AbortController();
  win.addEventListener("resize", check, off);
  win.visualViewport?.addEventListener("resize", check, off);
  check();
  return () => {
    off.abort();
    root.removeAttribute("data-keyboard");
  };
}
