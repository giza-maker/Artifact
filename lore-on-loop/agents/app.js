(() => {
  const select = document.querySelector("#universe-select");
  const image = document.querySelector("#universe-image");
  const code = document.querySelector("#receipt-code");
  const copyButton = document.querySelector("#copy-receipt");
  const copyStatus = document.querySelector("#copy-status");
  const imageByUniverse = {
    "Hauntel": "../media/sim/hauntel-480.webp",
    "Beta Baby Food Stories": "../media/sim/betababy-m4-640.webp",
    "Kitchen Kingdom": "../media/sim/kitchen-kingdom-480.webp"
  };

  select.addEventListener("change", () => {
    if (!Object.hasOwn(imageByUniverse, select.value)) return;
    image.src = imageByUniverse[select.value];
    code.querySelector("mark").textContent = select.value;
    copyStatus.textContent = "";
  });

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      copyStatus.textContent = "Sample request copied.";
    } catch {
      copyStatus.textContent = "Copy unavailable. Select the sample request and copy it manually.";
      code.parentElement.focus();
    }
  });

  function openGuide(hash, focus) {
    if (!["#setup-guide", "#setup-claude", "#setup-codex", "#setup-other"].includes(hash)) return;
    const heading = document.querySelector(hash);
    let details = heading.closest("details");
    while (details) {
      details.open = true;
      details = details.parentElement.closest("details");
    }
    if (focus) heading.focus({ preventScroll: true });
    heading.scrollIntoView({ behavior: "instant", block: "start" });
  }
  document.querySelectorAll('a[href^="#setup-"]').forEach((link) => {
    link.addEventListener("click", () => openGuide(link.getAttribute("href"), true));
  });
  window.addEventListener("hashchange", () => openGuide(window.location.hash, false));
  openGuide(window.location.hash, false);
})();
