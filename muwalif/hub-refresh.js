const controls = document.querySelector(".example-controls");
const stage = document.querySelector(".stage");
if (controls && stage) {
  const buttons = [...controls.querySelectorAll("[data-example]")];
  const image = stage.querySelector("[data-stage-image]");
  const state = stage.querySelector("[data-state]");
  const question = stage.querySelector("dd[data-question]");
  const questionLabel = stage.querySelector("dt[data-question-label]");
  const answer = stage.querySelector("dd[data-answer]");
  const answerLabel = stage.querySelector("dt[data-answer-label]");
  const link = stage.querySelector("[data-example-link]");
  const note = stage.querySelector("[data-example-note]");
  const frame = stage.querySelector(".stage-demo");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let transition;

  controls.hidden = false;
  controls.addEventListener("click", event => {
    const button = event.target.closest("button[data-example]");
    if (!button || button.getAttribute("aria-pressed") === "true") return;
    const next = button.dataset;
    for (const candidate of buttons) {
      candidate.setAttribute("aria-pressed", String(candidate === button));
    }
    state.textContent = next.state;
    question.textContent = next.question;
    questionLabel.textContent = next.questionLabel;
    answer.textContent = next.answer;
    answerLabel.textContent = next.answerLabel;
    note.textContent = next.note;
    image.src = next.image;
    link.href = next.page;
    link.setAttribute("aria-label", "صفحة " + next.name);

    transition?.cancel();
    if (!reduce.matches) {
      transition = frame.animate(
        [{opacity:.6,transform:"translateY(5px)"}, {opacity:1,transform:"translateY(0)"}],
        {duration:270,easing:"cubic-bezier(.22,1,.36,1)"},
      );
    }
  });
}

const navLinks = [...document.querySelectorAll(".nav-link")];
if ("IntersectionObserver" in window) {
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const current = navLinks.find(link => link.hash === "#" + entry.target.id);
      if (!entry.isIntersecting) {
        current?.removeAttribute("aria-current");
        continue;
      }
      navLinks.forEach(link => {
        if (link === current) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }
  }, {rootMargin:"-80px 0px -30% 0px"});
  navLinks.forEach(link => visible.observe(document.querySelector(link.hash)));
}
