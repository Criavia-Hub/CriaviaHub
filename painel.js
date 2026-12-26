import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  query,
  where,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// Mesma configuração pública usada em firebase-auth.js (nunca usar chave admin)
const firebaseConfig = {
  apiKey: "AIzaSyBQ5yInH8vTr8363DYfEDDu-h1x9xQ24No",
  authDomain: "criaviahub.firebaseapp.com",
  projectId: "criaviahub",
  storageBucket: "criaviahub.firebasestorage.app",
  messagingSenderId: "588334252181",
  appId: "1:588334252181:web:b7e9b4a99a9a5c87935b9c",
  measurementId: "G-70P1CT0T9R",
};

const ORDER_STATUSES = [
  "received",
  "awaiting_confirmation",
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
];

const RESERVATION_STATUSES = [
  "requested",
  "awaiting_confirmation",
  "confirmed",
  "completed",
  "cancelled",
];

const ready = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

const authGuardEl = document.getElementById("authGuard");
const dashboardEl = document.getElementById("dashboardContent");
const badgeEl = document.getElementById("businessBadge");
const greetingEl = document.getElementById("greetingTitle");
const storeLinkEl = document.getElementById("storeLinkText");
const feedbackEl = document.getElementById("statusFeedback");
const ordersListEl = document.getElementById("ordersList");
const reservationsListEl = document.getElementById("reservationsList");
const catalogManageListEl = document.getElementById("catalogManageList");
const catalogFormEl = document.getElementById("catalogForm");

let currentBusiness = null;
let auth = null;
let db = null;

function setFeedback(msg) {
  if (feedbackEl) feedbackEl.textContent = msg;
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildStoreUrl(slug) {
  const safeSlug = String(slug || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return new URL(`./loja.html?slug=${encodeURIComponent(safeSlug)}`, window.location.href).href;
}

function parsePriceToCents(raw) {
  const cleaned = String(raw || "")
    .replace(/[^\d,.-]/g, "")
    .replace(",", ".");
  const value = Number(cleaned);
  return Number.isFinite(value) ? Math.max(0, Math.round(value * 100)) : 0;
}

function formatBrlFromCents(cents = 0) {
  return (Number(cents || 0) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

async function resolveUserBusiness(uid) {
  const membersSnap = await getDocs(
    query(collection(db, "business_members"), where("userId", "==", uid))
  );
  if (membersSnap.empty) return null;

  const member = membersSnap.docs[0].data();
  const businessSnap = await getDoc(doc(db, "businesses", member.businessId));
  if (!businessSnap.exists()) return null;

  return { id: businessSnap.id, ...businessSnap.data() };
}

function renderOrders(items) {
  if (!ordersListEl) return;
  if (!items.length) {
    ordersListEl.innerHTML = `<p class="muted">Nenhum pedido encontrado para este negócio.</p>`;
    return;
  }

  ordersListEl.innerHTML = items
    .map((order) => {
      const options = ORDER_STATUSES.map(
        (st) => `<option value="${st}" ${order.status === st ? "selected" : ""}>${st}</option>`
      ).join("");

      return `
        <div class="item-row">
          <div class="item-top">
            <strong>${escapeHtml(order.customerName || "Cliente")}</strong>
            <span class="pill">${escapeHtml(order.status || "received")}</span>
          </div>
          <div class="muted">${escapeHtml(order.customerPhone || "")} · Data: ${escapeHtml(order.desiredDate || "-")}</div>
          ${order.notes ? `<div class="muted">${escapeHtml(order.notes)}</div>` : ""}
          <div class="item-top">
            <label class="muted">Status do pedido</label>
            <select data-order-id="${escapeHtml(order.id)}">${options}</select>
          </div>
        </div>
      `;
    })
    .join("");

  ordersListEl.querySelectorAll("select[data-order-id]").forEach((select) => {
    select.addEventListener("change", async () => {
      const orderId = select.getAttribute("data-order-id");
      const nextStatus = select.value;
      try {
        await updateDoc(doc(db, "orders", orderId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        setFeedback("Status do pedido atualizado.");
      } catch (err) {
        setFeedback(`Erro ao atualizar pedido: ${err.code || err.message}`);
      }
    });
  });
}

function renderReservations(items) {
  if (!reservationsListEl) return;
  if (!items.length) {
    reservationsListEl.innerHTML = `<p class="muted">Nenhuma reserva encontrada para este negócio.</p>`;
    return;
  }

  reservationsListEl.innerHTML = items
    .map((res) => {
      const options = RESERVATION_STATUSES.map(
        (st) => `<option value="${st}" ${res.status === st ? "selected" : ""}>${st}</option>`
      ).join("");

      return `
        <div class="item-row">
          <div class="item-top">
            <strong>${escapeHtml(res.customerName || "Cliente")}</strong>
            <span class="pill">${escapeHtml(res.status || "requested")}</span>
          </div>
          <div class="muted">${escapeHtml(res.customerPhone || "")} · Data: ${escapeHtml(res.desiredDate || "-")}</div>
          ${res.notes ? `<div class="muted">${escapeHtml(res.notes)}</div>` : ""}
          <div class="item-top">
            <label class="muted">Status da reserva</label>
            <select data-reservation-id="${escapeHtml(res.id)}">${options}</select>
          </div>
        </div>
      `;
    })
    .join("");

  reservationsListEl.querySelectorAll("select[data-reservation-id]").forEach((select) => {
    select.addEventListener("change", async () => {
      const reservationId = select.getAttribute("data-reservation-id");
      const nextStatus = select.value;
      try {
        await updateDoc(doc(db, "reservations", reservationId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        setFeedback("Status da reserva atualizado.");
      } catch (err) {
        setFeedback(`Erro ao atualizar reserva: ${err.code || err.message}`);
      }
    });
  });
}

function renderCatalog(items) {
  if (!catalogManageListEl) return;
  if (!items.length) {
    catalogManageListEl.innerHTML = `<p class="muted">Nenhum item cadastrado ainda.</p>`;
    return;
  }

  catalogManageListEl.innerHTML = items
    .map((item) => {
      const statusLabel = item.isActive ? "Ativo na vitrine" : "Pausado";
      return `
        <div class="item-row" data-product-id="${escapeHtml(item.id)}">
          <div class="item-top">
            <strong>${escapeHtml(item.name || "Item")}</strong>
            <span class="pill">${escapeHtml(statusLabel)} · ${escapeHtml(formatBrlFromCents(item.priceCents))}</span>
          </div>
          <div class="muted">${escapeHtml(item.description || "")}</div>
          <div class="item-top" style="gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn ghost" data-action="toggle" data-active="${item.isActive ? "1" : "0"}">
              ${item.isActive ? "Pausar" : "Ativar"}
            </button>
            <button type="button" class="btn" data-action="archive">Arquivar (ocultar)</button>
            <button type="button" class="btn danger" data-action="delete">Excluir definitivo</button>
          </div>
        </div>
      `;
    })
    .join("");

  catalogManageListEl.querySelectorAll("[data-product-id]").forEach((row) => {
    const productId = row.getAttribute("data-product-id");

    row.querySelector('[data-action="toggle"]')?.addEventListener("click", async (e) => {
      const currentlyActive = e.currentTarget.getAttribute("data-active") === "1";
      try {
        await updateDoc(doc(db, "products", productId), {
          isActive: !currentlyActive,
          deletedAt: null,
          updatedAt: serverTimestamp(),
        });
        setFeedback(!currentlyActive ? "Item ativado na vitrine." : "Item pausado.");
        await loadCatalog(currentBusiness.id);
      } catch (err) {
        setFeedback(`Erro ao atualizar item: ${err.code || err.message}`);
      }
    });

    row.querySelector('[data-action="archive"]')?.addEventListener("click", async () => {
      try {
        await updateDoc(doc(db, "products", productId), {
          isActive: false,
          deletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback("Item arquivado (saiu da vitrine, histórico preservado).");
        await loadCatalog(currentBusiness.id);
      } catch (err) {
        setFeedback(`Erro ao arquivar item: ${err.code || err.message}`);
      }
    });

    row.querySelector('[data-action="delete"]')?.addEventListener("click", async () => {
      if (!window.confirm("Excluir este item permanentemente?")) return;
      try {
        await deleteDoc(doc(db, "products", productId));
        setFeedback("Item excluído permanentemente.");
        await loadCatalog(currentBusiness.id);
      } catch (err) {
        setFeedback(`Erro ao excluir item: ${err.code || err.message}`);
      }
    });
  });
}

async function loadCatalog(businessId) {
  const snap = await getDocs(
    query(collection(db, "products"), where("businessId", "==", businessId))
  );
  const items = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((item) => !item.deletedAt);
  renderCatalog(items);
}

async function loadDashboardData(businessId) {
  const [ordersSnap, reservationsSnap] = await Promise.all([
    getDocs(query(collection(db, "orders"), where("businessId", "==", businessId))),
    getDocs(query(collection(db, "reservations"), where("businessId", "==", businessId))),
  ]);

  const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const reservations = reservationsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const pendingOrders = orders.filter((o) =>
    ["received", "awaiting_confirmation"].includes(o.status)
  ).length;
  const pendingReservations = reservations.filter((r) =>
    ["requested", "awaiting_confirmation"].includes(r.status)
  ).length;

  document.getElementById("statOrdersTotal").textContent = String(orders.length);
  document.getElementById("statOrdersPending").textContent = String(pendingOrders);
  document.getElementById("statReservationsPending").textContent = String(pendingReservations);

  renderOrders(orders);
  renderReservations(reservations);
  await loadCatalog(businessId);
}

catalogFormEl?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentBusiness?.id) return;

  const name = document.getElementById("productName").value.trim();
  const priceCents = parsePriceToCents(document.getElementById("productPrice").value);
  const kind = document.getElementById("productKind").value;
  const description = document.getElementById("productDescription").value.trim();

  try {
    await addDoc(collection(db, "products"), {
      businessId: currentBusiness.id,
      name,
      description,
      priceCents,
      kind,
      isActive: true,
      deletedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    catalogFormEl.reset();
    setFeedback("Item adicionado ao catálogo.");
    await loadCatalog(currentBusiness.id);
  } catch (err) {
    setFeedback(`Erro ao criar item: ${err.code || err.message}`);
  }
});

document.getElementById("copyStoreLinkBtn")?.addEventListener("click", async () => {
  if (!currentBusiness?.slug) {
    setFeedback("Negócio ainda sem slug configurado.");
    return;
  }
  const shareUrl = buildStoreUrl(currentBusiness.slug);
  try {
    await navigator.clipboard.writeText(shareUrl);
    setFeedback(`Link copiado: ${shareUrl}`);
  } catch {
    setFeedback(`Link da loja: ${shareUrl}`);
  }
});

document.getElementById("logoutBtn")?.addEventListener("click", async () => {
  if (!auth) return;
  await signOut(auth);
  window.location.href = "./login.html";
});

if (!ready) {
  if (badgeEl) badgeEl.textContent = "Firebase não configurado";
  setFeedback("Preencha firebaseConfig em painel.js para carregar dados reais.");
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      authGuardEl?.classList.remove("hidden");
      dashboardEl?.classList.add("hidden");
      return;
    }

    authGuardEl?.classList.add("hidden");
    dashboardEl?.classList.remove("hidden");

    const name = user.displayName || user.email || "empreendedor(a)";
    if (greetingEl) greetingEl.textContent = `Olá, ${name}`;

    try {
      currentBusiness = await resolveUserBusiness(user.uid);
      if (!currentBusiness) {
        if (badgeEl) badgeEl.textContent = "Sem negócio vinculado";
        setFeedback("Conta autenticada, mas sem vínculo em business_members.");
        return;
      }

      if (badgeEl) badgeEl.textContent = currentBusiness.name || currentBusiness.slug;
      if (storeLinkEl) {
        storeLinkEl.textContent = `Link público do negócio: ${buildStoreUrl(currentBusiness.slug)}`;
      }

      await loadDashboardData(currentBusiness.id);
    } catch (err) {
      setFeedback(`Erro ao carregar painel: ${err.code || err.message}`);
    }
  });
}
