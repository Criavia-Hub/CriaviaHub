import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBQ5yInH8vTr8363DYfEDDu-h1x9xQ24No",
  authDomain: "criaviahub.firebaseapp.com",
  projectId: "criaviahub",
  storageBucket: "criaviahub.firebasestorage.app",
  messagingSenderId: "588334252181",
  appId: "1:588334252181:web:b7e9b4a99a9a5c87935b9c",
  measurementId: "G-70P1CT0T9R",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const params = new URLSearchParams(window.location.search);
const slug = (params.get("slug") || "").trim().toLowerCase();

const badgeEl = document.getElementById("storeBadge");
const titleEl = document.getElementById("storeTitle");
const subtitleEl = document.getElementById("storeSubtitle");
const catalogEl = document.getElementById("catalogList");
const feedbackEl = document.getElementById("storeFeedback");
const formEl = document.getElementById("intakeForm");
const submitBtn = document.getElementById("submitBtn");
const notesEl = document.getElementById("notes");

let mode = "order";
let business = null;
let selectedProduct = null;

function formatPrice(priceCents) {
  if (typeof priceCents !== "number") return "";
  return (priceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

document.querySelectorAll(".mode-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    mode = btn.dataset.mode;
    document.querySelectorAll(".mode-tab").forEach((x) => x.classList.toggle("active", x === btn));
    if (submitBtn) submitBtn.textContent = mode === "order" ? "Enviar pedido" : "Solicitar reserva";
  });
});

async function loadStore() {
  if (!slug) {
    titleEl.textContent = "Negócio não informado";
    badgeEl.textContent = "Sem slug";
    return;
  }

  const bizSnap = await getDocs(
    query(collection(db, "businesses"), where("slug", "==", slug), where("isActive", "==", true))
  );

  if (bizSnap.empty) {
    titleEl.textContent = "Loja não encontrada";
    subtitleEl.textContent = "Verifique o link compartilhado com o estabelecimento.";
    badgeEl.textContent = "Indisponível";
    return;
  }

  business = { id: bizSnap.docs[0].id, ...bizSnap.docs[0].data() };
  titleEl.textContent = business.name || slug;
  subtitleEl.textContent = business.segment ? `${business.segment} · Envio sujeito à confirmação` : "Envio sujeito à confirmação";
  badgeEl.textContent = slug;

  const prodSnap = await getDocs(
    query(collection(db, "products"), where("businessId", "==", business.id), where("isActive", "==", true))
  );

  const items = prodSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((p) => !p.deletedAt);

  if (!items.length) {
    catalogEl.innerHTML = `<p class="muted">Nenhum item ativo no catálogo ainda. Você pode enviar sua solicitação ao lado.</p>`;
    return;
  }

  catalogEl.innerHTML = items
    .map(
      (item) => `
      <div class="catalog-item" data-id="${item.id}">
        <div>
          <strong>${item.name || "Item"}</strong>
          <div class="muted">${item.description || ""}</div>
        </div>
        <span class="price">${formatPrice(item.priceCents)}</span>
      </div>
    `
    )
    .join("");

  catalogEl.querySelectorAll(".catalog-item").forEach((row) => {
    row.addEventListener("click", () => {
      const id = row.getAttribute("data-id");
      selectedProduct = items.find((x) => x.id === id) || null;
      catalogEl.querySelectorAll(".catalog-item").forEach((r) => r.classList.toggle("selected", r === row));
      if (selectedProduct && notesEl && !notesEl.value.trim()) {
        notesEl.value = selectedProduct.name;
      }
    });
  });
}

formEl?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!business) {
    feedbackEl.textContent = "Não é possível enviar: loja não carregada.";
    return;
  }

  const customerName = document.getElementById("customerName").value.trim();
  const customerPhone = document.getElementById("customerPhone").value.trim();
  const desiredDate = document.getElementById("desiredDate").value;
  const notes = notesEl.value.trim();

  const targetCollection = mode === "order" ? "orders" : "reservations";
  const initialStatus = mode === "order" ? "received" : "requested";

  try {
    await addDoc(collection(db, targetCollection), {
      businessId: business.id,
      productId: selectedProduct?.id || null,
      customerName,
      customerPhone,
      desiredDate,
      notes,
      status: initialStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    formEl.reset();
    selectedProduct = null;
    catalogEl.querySelectorAll(".catalog-item").forEach((r) => r.classList.remove("selected"));
    feedbackEl.textContent =
      mode === "order"
        ? "Pedido enviado! A equipe vai confirmar pelo WhatsApp."
        : "Reserva solicitada! Aguarde a confirmação do estabelecimento.";
  } catch (err) {
    feedbackEl.textContent = `Erro ao enviar: ${err.code || err.message}`;
  }
});

loadStore();
