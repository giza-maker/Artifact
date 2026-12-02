(() => {
  const storageKey = "blocks-academy-character-lock-v1";
  const form = document.querySelector("#academy-form");
  const feedback = document.querySelector("#lesson-feedback");
  const completionCard = document.querySelector("#completion-card");
  const continueButton = document.querySelector("#continue-lesson");
  const saveButton = document.querySelector("#save-progress");
  const clearButton = document.querySelector("#clear-progress");
  const saveStatus = document.querySelector("#save-status");
  const count = document.querySelector("#mission-count");
  const panels = [...document.querySelectorAll("[data-step]")];
  const markers = [...document.querySelectorAll("[data-step-marker]")];
  let currentStep = 1;
  let completeThrough = 0;
  let hasSaved = false;

  function changed() {
    if (hasSaved) saveStatus.textContent = "Progress changed. Save again to keep this place.";
  }

  function render() {
    panels.forEach((panel) => { panel.hidden = Number(panel.dataset.step) !== currentStep; });
    markers.forEach((marker) => {
      const step = Number(marker.dataset.stepMarker);
      marker.classList.toggle("is-current", step === currentStep);
      marker.classList.toggle("is-complete", step <= completeThrough);
      const button = marker.querySelector("button");
      button.disabled = step > completeThrough + 1;
      if (step === currentStep) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    count.textContent = `${currentStep} of 3 checks`;
    completionCard.hidden = completeThrough < 3;
    continueButton.hidden = currentStep === 3 || completeThrough < currentStep;
  }

  function showStep(step) {
    if (!Number.isInteger(step) || step < 1 || step > Math.min(completeThrough + 1, 3)) return;
    if (step !== currentStep) changed();
    currentStep = step;
    feedback.textContent = "";
    feedback.classList.remove("is-success");
    render();
    panels.find((panel) => Number(panel.dataset.step) === step).querySelector("h2").focus();
  }

  function checkStep(step) {
    if (step !== currentStep) return;
    let correct = false;
    let message = "";
    if (step === 1) {
      const answer = form.elements["matching-take"].value;
      correct = answer === "canon";
      message = !answer ? "Choose a take first." : "Look again at hair silhouette and pajama pattern.";
    } else if (step === 2) {
      const chosen = [...form.querySelectorAll('input[name="anchor"]:checked')].map((input) => input.value);
      correct = chosen.length === 3 && ["hair", "wardrobe", "proportions"].every((value) => chosen.includes(value));
      message = "Choose the three stable identity details, not scene details.";
    } else {
      const answer = form.elements.motion.value;
      correct = answer === "safe";
      message = !answer ? "Choose a direction first." : "Keep character identity fixed while action changes.";
    }
    feedback.classList.toggle("is-success", correct);
    if (!correct) {
      feedback.textContent = message;
      return;
    }
    if (step > completeThrough) changed();
    completeThrough = Math.max(completeThrough, step);
    feedback.textContent = step === 1 ? "Correct. Take A keeps the Canon identity anchors. Continue when ready."
      : step === 2 ? "Correct. Hair, wardrobe and proportions identify Youssef. Continue when ready."
        : "Correct. Mission complete.";
    render();
    if (step === 3) completionCard.focus();
    else continueButton.focus();
  }

  document.querySelectorAll("[data-check-step]").forEach((button) => {
    button.addEventListener("click", () => checkStep(Number(button.dataset.checkStep)));
  });
  document.querySelectorAll("[data-go-step]").forEach((button) => {
    button.addEventListener("click", () => showStep(Number(button.dataset.goStep)));
  });
  continueButton.addEventListener("click", () => {
    if (currentStep < 3 && completeThrough >= currentStep) showStep(currentStep + 1);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    checkStep(currentStep);
  });

  form.addEventListener("focusin", (event) => {
    const card = event.target.closest(".take-card");
    if (card) card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  });

  saveButton.addEventListener("click", () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ completeThrough, currentStep }));
      hasSaved = true;
      clearButton.hidden = false;
      saveStatus.textContent = "Progress saved in this browser.";
    } catch {
      saveStatus.textContent = "Progress could not be saved. You can keep playing in this tab.";
    }
  });
  clearButton.addEventListener("click", () => {
    try {
      localStorage.removeItem(storageKey);
      hasSaved = false;
      clearButton.hidden = true;
      saveStatus.textContent = "Saved progress cleared. This tab keeps your current lesson.";
      saveButton.focus();
    } catch {
      saveStatus.textContent = "Saved progress could not be cleared. You can keep playing in this tab.";
    }
  });

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) {
      clearButton.hidden = false;
      const saved = JSON.parse(raw);
      if (!saved || Array.isArray(saved) || !Number.isInteger(saved.completeThrough) ||
        saved.completeThrough < 0 || saved.completeThrough > 3 || !Number.isInteger(saved.currentStep) ||
        saved.currentStep < 1 || saved.currentStep > Math.min(saved.completeThrough + 1, 3)) {
        throw new Error("Invalid saved progress");
      }
      completeThrough = saved.completeThrough;
      currentStep = saved.currentStep;
      hasSaved = true;
      saveStatus.textContent = "Saved progress loaded from this browser.";
    }
  } catch {
    saveStatus.textContent = "Saved progress is unavailable. Start here; saving is optional.";
  }
  render();
})();
