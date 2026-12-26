(() => {
  const WHATSAPP_NUMBER = "5511999999999";
  const progress = document.getElementById("scrollProgress");
  const yearEl = document.getElementById("currentYear");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  window.addEventListener("scroll", () => {
    if (!progress) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.width = `${max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0}%`;
  }, { passive: true });

  const drawer = document.getElementById("drawerMenu");
  const menuToggle = document.getElementById("menuToggle");
  const setDrawer = (open) => {
    drawer?.classList.toggle("is-open", open);
    drawer?.setAttribute("aria-hidden", String(!open));
    menuToggle?.setAttribute("aria-expanded", String(open));
  };
  menuToggle?.addEventListener("click", () => setDrawer(true));
  document.getElementById("drawerClose")?.addEventListener("click", () => setDrawer(false));
  document.getElementById("drawerBackdrop")?.addEventListener("click", () => setDrawer(false));
  document.querySelectorAll(".drawer-link").forEach((el) => el.addEventListener("click", () => setDrawer(false)));

  const CONCEPTS_DATA = {
    cafe: {
      kicker: "PROJETO CONCEITUAL · CRIAVIA EXPERIENCE",
      title: "A casa que tem cheiro de café",
      summary: "Uma experiência imersiva que combina realidade virtual, aromas e memórias para conectar consumidores a uma marca de café.",
      sensory: "Notas quentes de torra fresca, madeira, luz âmbar e paisagens sonoras.",
      impact: "Transforma um produto cotidiano em memória afetiva.",
      whatsappText: "Olá Criavia! Vi o projeto conceitual 'A casa que tem cheiro de café' e quero conversar.",
    },
    aroma: {
      kicker: "PROJETO CONCEITUAL · CRIAVIA EXPERIENCE",
      title: "Qual aroma conta sua história?",
      summary: "Uma ativação interativa em que visitantes descobrem fragrâncias associadas a memórias e personalidades.",
      sensory: "Estações olfativas, perguntas rápidas e curadoria visual.",
      impact: "Transforma o público em participante ativo.",
      whatsappText: "Olá Criavia! Vi o projeto conceitual 'Qual aroma conta sua história?' e quero conversar.",
    },
  };

  const modal = document.getElementById("conceptModal");
  const closeModal = () => {
    modal?.classList.remove("is-open");
    modal?.setAttribute("aria-hidden", "true");
  };

  document.querySelectorAll("[data-concept]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const data = CONCEPTS_DATA[btn.getAttribute("data-concept")];
      if (!data || !modal) return;
      document.getElementById("modalKicker").textContent = data.kicker;
      document.getElementById("modalTitle").textContent = data.title;
      document.getElementById("modalSummary").textContent = data.summary;
      document.getElementById("modalSensory").textContent = data.sensory;
      document.getElementById("modalImpact").textContent = data.impact;
      const wa = document.getElementById("modalWhatsappBtn");
      if (wa) wa.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(data.whatsappText)}`;
      modal.classList.add("is-open");
      modal.setAttribute("aria-hidden", "false");
    });
  });

  document.getElementById("modalClose")?.addEventListener("click", closeModal);
  document.getElementById("modalBackdrop")?.addEventListener("click", closeModal);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      setDrawer(false);
      closeModal();
    }
  });

  const whatsappForm = document.getElementById("whatsappForm");
  const formFeedback = document.getElementById("formFeedback");
  whatsappForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const nome = document.getElementById("nome")?.value.trim() || "";
    const marca = document.getElementById("marca")?.value.trim() || "";
    const foco = document.getElementById("foco")?.value || "";
    const mensagem = document.getElementById("mensagem")?.value.trim() || "";
    const texto = [`Olá, Criavia!`, `Nome: ${nome}`, `Marca: ${marca}`, `Foco: ${foco}`, mensagem ? `Mensagem: ${mensagem}` : null].filter(Boolean).join("\n");
    if (formFeedback) formFeedback.textContent = "Abrindo conversa no WhatsApp...";
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
  });
})();
