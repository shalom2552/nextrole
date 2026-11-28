(() => {
  let choice = null;
  try {
    choice = window.localStorage.getItem("theme");
  } catch {}
  const dark = choice === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : choice !== "light";
  const theme = dark ? "dark" : "light";
  document.documentElement.classList.toggle("dark", dark);
  const scheme = document.head.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.content = theme;
  const bar = document.head.querySelector('meta[name="theme-color"]');
  if (bar?.dataset[theme]) bar.content = bar.dataset[theme];
})();
