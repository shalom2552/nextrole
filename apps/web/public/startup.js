(() => {
  const show = (text) => {
    const root = document.getElementById("root");
    if (!root || root.hasChildNodes() || document.getElementById("startup-failed")) return;
    const screen = document.createElement("div");
    screen.id = "startup-failed";
    screen.setAttribute("role", "alert");
    const title = document.createElement("h1");
    title.textContent = "NextRole couldn't start";
    const detail = document.createElement("p");
    detail.textContent = text;
    const reload = document.createElement("button");
    reload.type = "button";
    reload.textContent = "Reload";
    reload.addEventListener("click", () => window.location.reload());
    screen.append(title, detail, reload);
    document.body.append(screen);
    new MutationObserver((_, observer) => {
      if (!root.hasChildNodes()) return;
      screen.remove();
      observer.disconnect();
    }).observe(root, { childList: true });
  };
  const messageOf = (error, fallback) => (error instanceof Error && error.message) || fallback || String(error);
  window.addEventListener(
    "error",
    (event) => {
      if (event.target instanceof HTMLScriptElement) show("Couldn't load the app files.");
      else if (!(event.target instanceof Element)) show(messageOf(event.error, event.message));
    },
    true,
  );
  window.addEventListener("unhandledrejection", (event) => show(messageOf(event.reason)));
})();
