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

const firebaseConfig = {
  apiKey: "AIzaSyBQ5yInH8vTr8363DYfEDDu-h1x9xQ24No",
  authDomain: "criaviahub.firebaseapp.com",
  projectId: "criaviahub",
  storageBucket: "criaviahub.firebasestorage.app",
  messagingSenderId: "588334252181",
  appId: "1:588334252181:web:b7e9b4a99a9a5c87935b9c",
  measurementId: "G-70P1CT0T9R",
};

const ORDER_STATUS_LABELS = {
  received: "Recebido",
  awaiting_confirmation: "Aguardando confirmação",
  confirmed: "Confirmado",
  in_progress: "Em andamento",
  completed: "Concluído",
  cancelled: "Cancelado",
};

const RESERVATION_STATUS_LABELS = {
  requested: "Solicitada",
  awaiting_confirmation: "Aguardando confirmação",
  confirmed: "Confirmada",
  completed: "Concluída",
  cancelled: "Cancelada",
};

const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABELS);
const RESERVATION_STATUSES = Object.keys(RESERVATION_STATUS_LABELS);

const ready = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

const authGuardEl = document.getElementById("authGuard");
const dashboardEl = document.getElementById("dashboardContent");
const badgeEl = document.getElementById("businessBadge");
const adminLinkEl = document.getElementById("adminPanelLink");
const greetingEl = document.getElementById("greetingTitle");
const storeLinkEl = document.getElementById("storeLinkText");
const feedbackEl = document.getElementById("statusFeedback");
const ordersListEl = document.getElementById("ordersList");
const reservationsListEl = document.getElementById("reservationsList");
const ordersHistoryEl = document.getElementById("ordersHistoryList");
const reservationsHistoryEl = document.getElementById("reservationsHistoryList");
const historySummaryEl = document.getElementById("historySummary");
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

function isInHistory(item) {
  return Boolean(item.archivedAt) || ["completed", "cancelled"].includes(item.status);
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

function renderRecordsSection({
  container,
  items,
  collectionName,
  labelsMap,
  statuses,
  defaultStatus,
  isHistory = false,
  noun = "pedido",
}) {
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<p class="muted">${isHistory ? `Nenhum ${noun} no histórico.` : `Nenhum ${noun} ativo.`}</p>`;
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const currentStatus = item.status || defaultStatus;
      const statusLabel = labelsMap[currentStatus] || currentStatus;
      const options = statuses
        .map((st) => `<option value="${st}" ${currentStatus === st ? "selected" : ""}>${labelsMap[st] || st}</option>`)
        .join("");

      return `
        <div class="item-row ${isHistory ? "archived" : ""}" data-doc-id="${escapeHtml(item.id)}">
          <div class="item-top">
            <strong>${escapeHtml(item.customerName || "Cliente")}</strong>
            <span class="pill">${escapeHtml(statusLabel)}</span>
          </div>
          <div class="muted">${escapeHtml(item.customerPhone || "")} · Data: ${escapeHtml(item.desiredDate || "-")}</div>
          ${item.notes ? `<div class="muted">${escapeHtml(item.notes)}</div>` : ""}
          <div class="item-top">
            <select data-role="status">${options}</select>
            ${
              isHistory
                ? `<button type="button" class="btn small" data-role="reopen">Reabrir</button>`
                : `<button type="button" class="btn small ghost" data-role="archive">Mover p/ histórico</button>`
            }
          </div>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll("[data-doc-id]").forEach((row) => {
    const id = row.getAttribute("data-doc-id");

    row.querySelector('[data-role="status"]')?.addEventListener("change", async (e) => {
      const nextStatus = e.target.value;
      try {
        await updateDoc(doc(db, collectionName, id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        setFeedback("Status atualizado.");
        if (currentBusiness) await loadDashboardData(currentBusiness.id);
      } catch (err) {
        setFeedback(`Erro ao atualizar: ${err.code || err.message}`);
      }
    });

    row.querySelector('[data-role="archive"]')?.addEventListener("click", async () => {
      try {
        await updateDoc(doc(db, collectionName, id), {
          archivedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback("Movido para o histórico.");
        if (currentBusiness) await loadDashboardData(currentBusiness.id);
      } catch (err) {
        setFeedback(`Erro ao arquivar: ${err.code || err.message}`);
      }
    });

    row.querySelector('[data-role="reopen"]')?.addEventListener("click", async () => {
      try {
        await updateDoc(doc(db, collectionName, id), {
          archivedAt: null,
          status: defaultStatus === "received" ? "in_progress" : "confirmed",
          updatedAt: serverTimestamp(),
        });
        setFeedback("Reaberto nos ativos.");
        if (currentBusiness) await loadDashboardData(currentBusiness.id);
      } catch (err) {
        setFeedback(`Erro ao reabrir: ${err.code || err.message}`);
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
          <div class="item-top">
            <button type="button" class="btn small ghost" data-action="toggle" data-active="${item.isActive ? "1" : "0"}">
              ${item.isActive ? "Pausar" : "Ativar"}
            </button>
            <button type="button" class="btn small" data-action="archive">Arquivar</button>
            <button type="button" class="btn small danger" data-action="delete">Excluir definitivo</button>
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
        setFeedback("Item arquivado.");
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

  const activeOrders = orders.filter((o) => !isInHistory(o));
  const historyOrders = orders.filter((o) => isInHistory(o));

  const activeReservations = reservations.filter((r) => !isInHistory(r));
  const historyReservations = reservations.filter((r) => isInHistory(r));

  const pendingOrders = orders.filter((o) =>
    ["received", "awaiting_confirmation"].includes(o.status)
  ).length;
  const pendingReservations = reservations.filter((r) =>
    ["requested", "awaiting_confirmation"].includes(r.status)
  ).length;

  document.getElementById("statOrdersTotal").textContent = String(orders.length);
  document.getElementById("statOrdersPending").textContent = String(pendingOrders);
  document.getElementById("statReservationsPending").textContent = String(pendingReservations);

  if (historySummaryEl) {
    historySummaryEl.textContent = `Histórico (${historyOrders.length + historyReservations.length} itens — concluídos e cancelados)`;
  }

  renderRecordsSection({
    container: ordersListEl,
    items: activeOrders,
    collectionName: "orders",
    labelsMap: ORDER_STATUS_LABELS,
    statuses: ORDER_STATUSES,
    defaultStatus: "received",
    isHistory: false,
    noun: "pedido",
  });

  renderRecordsSection({
    container: reservationsListEl,
    items: activeReservations,
    collectionName: "reservations",
    labelsMap: RESERVATION_STATUS_LABELS,
    statuses: RESERVATION_STATUSES,
    defaultStatus: "requested",
    isHistory: false,
    noun: "reserva",
  });

  renderRecordsSection({
    container: ordersHistoryEl,
    items: historyOrders,
    collectionName: "orders",
    labelsMap: ORDER_STATUS_LABELS,
    statuses: ORDER_STATUSES,
    defaultStatus: "completed",
    isHistory: true,
    noun: "pedido",
  });

  renderRecordsSection({
    container: reservationsHistoryEl,
    items: historyReservations,
    collectionName: "reservations",
    labelsMap: RESERVATION_STATUS_LABELS,
    statuses: RESERVATION_STATUSES,
    defaultStatus: "completed",
    isHistory: true,
    noun: "reserva",
  });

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
      adminLinkEl?.classList.add("hidden");
      authGuardEl?.classList.remove("hidden");
      dashboardEl?.classList.add("hidden");
      return;
    }

    authGuardEl?.classList.add("hidden");
    dashboardEl?.classList.remove("hidden");

    const name = user.displayName || user.email || "empreendedor(a)";
    if (greetingEl) greetingEl.textContent = `Olá, ${name}`;

    try {
      const profileSnap = await getDoc(doc(db, "profiles", user.uid));
      const isAdminUser = profileSnap.exists() && profileSnap.data()?.role === "admin";
      adminLinkEl?.classList.toggle("hidden", !isAdminUser);
    } catch {
      adminLinkEl?.classList.add("hidden");
    }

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
