import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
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
}

document.getElementById("copyStoreLinkBtn")?.addEventListener("click", async () => {
  if (!currentBusiness?.slug) {
    setFeedback("Negócio ainda sem slug configurado.");
    return;
  }
  const shareUrl = `${window.location.origin}/loja/${currentBusiness.slug}`;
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
        storeLinkEl.textContent = `Link público do negócio: ${window.location.origin}/loja/${currentBusiness.slug}`;
      }

      await loadDashboardData(currentBusiness.id);
    } catch (err) {
      setFeedback(`Erro ao carregar painel: ${err.code || err.message}`);
    }
  });
}
