import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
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
const auth = getAuth(app);
const db = getFirestore(app);

const guardEl = document.getElementById("adminGuard");
const guardTextEl = document.getElementById("guardText");
const contentEl = document.getElementById("adminContent");
const identityEl = document.getElementById("adminIdentity");
const feedbackEl = document.getElementById("adminFeedback");
const businessesListEl = document.getElementById("businessesList");
const profilesListEl = document.getElementById("profilesList");
const businessSearchEl = document.getElementById("businessSearch");
const profileSearchEl = document.getElementById("profileSearch");

let allBusinesses = [];
let allProfiles = [];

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

function renderBusinesses() {
  const term = (businessSearchEl?.value || "").trim().toLowerCase();
  const filtered = allBusinesses.filter((b) =>
    `${b.name || ""} ${b.slug || ""} ${b.segment || ""}`.toLowerCase().includes(term)
  );

  if (!filtered.length) {
    businessesListEl.innerHTML = `<p class="muted">Nenhum negócio encontrado.</p>`;
    return;
  }

  businessesListEl.innerHTML = filtered
    .map((b) => {
      const active = b.isActive !== false;
      const storeUrl = `./loja.html?slug=${encodeURIComponent(b.slug || "")}`;
      return `
        <div class="item-row" data-business-id="${escapeHtml(b.id)}">
          <div class="item-top">
            <strong>${escapeHtml(b.name || "Sem nome")}</strong>
            <span class="pill ${active ? "" : "off"}">${active ? "Ativo" : "Inativo"}</span>
          </div>
          <div class="muted">Slug: ${escapeHtml(b.slug || "-")} · Segmento: ${escapeHtml(b.segment || "-")}</div>
          <div class="item-top">
            <a class="btn small ghost" href="${storeUrl}" target="_blank" rel="noopener noreferrer">Abrir vitrine ↗</a>
            <button type="button" class="btn small ${active ? "danger" : "primary"}" data-action="toggle-business" data-active="${active ? "1" : "0"}">
              ${active ? "Inativar negócio" : "Reativar negócio"}
            </button>
          </div>
        </div>
      `;
    })
    .join("");

  businessesListEl.querySelectorAll('[data-action="toggle-business"]').forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      const row = e.currentTarget.closest("[data-business-id]");
      const id = row?.getAttribute("data-business-id");
      const currentlyActive = e.currentTarget.getAttribute("data-active") === "1";
      try {
        await updateDoc(doc(db, "businesses", id), {
          isActive: !currentlyActive,
          disabledAt: currentlyActive ? serverTimestamp() : null,
          updatedAt: serverTimestamp(),
        });
        setFeedback(!currentlyActive ? "Negócio reativado." : "Negócio inativado.");
        await loadAdminData();
      } catch (err) {
        setFeedback(`Erro ao atualizar negócio: ${err.code || err.message}`);
      }
    });
  });
}

function renderProfiles() {
  const term = (profileSearchEl?.value || "").trim().toLowerCase();
  const filtered = allProfiles.filter((p) =>
    `${p.fullName || ""} ${p.email || ""} ${p.role || ""}`.toLowerCase().includes(term)
  );

  if (!filtered.length) {
    profilesListEl.innerHTML = `<p class="muted">Nenhum perfil encontrado.</p>`;
    return;
  }

  profilesListEl.innerHTML = filtered
    .map((p) => {
      const disabled = Boolean(p.isDisabled);
      return `
        <div class="item-row" data-profile-id="${escapeHtml(p.id)}">
          <div class="item-top">
            <strong>${escapeHtml(p.fullName || "Sem nome")}</strong>
            <span class="pill ${disabled ? "off" : ""}">${disabled ? "Inativo" : (p.role || "user")}</span>
          </div>
          <div class="muted">${escapeHtml(p.email || "-")} · UID: ${escapeHtml(p.id)}</div>
          <div class="item-top">
            <button type="button" class="btn small ${disabled ? "primary" : "danger"}" data-action="toggle-profile" data-disabled="${disabled ? "1" : "0"}">
              ${disabled ? "Reativar perfil" : "Inativar perfil"}
            </button>
          </div>
        </div>
      `;
    })
    .join("");

  profilesListEl.querySelectorAll('[data-action="toggle-profile"]').forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      const row = e.currentTarget.closest("[data-profile-id]");
      const id = row?.getAttribute("data-profile-id");
      const currentlyDisabled = e.currentTarget.getAttribute("data-disabled") === "1";
      try {
        await updateDoc(doc(db, "profiles", id), {
          isDisabled: !currentlyDisabled,
          disabledAt: !currentlyDisabled ? serverTimestamp() : null,
          updatedAt: serverTimestamp(),
        });
        setFeedback(!currentlyDisabled ? "Perfil inativado." : "Perfil reativado.");
        await loadAdminData();
      } catch (err) {
        setFeedback(`Erro ao atualizar perfil: ${err.code || err.message}`);
      }
    });
  });
}

async function loadAdminData() {
  const [profilesSnap, businessesSnap, ordersSnap, reservationsSnap] = await Promise.all([
    getDocs(collection(db, "profiles")),
    getDocs(collection(db, "businesses")),
    getDocs(collection(db, "orders")),
    getDocs(collection(db, "reservations")),
  ]);

  allProfiles = profilesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  allBusinesses = businessesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const activeBusinesses = allBusinesses.filter((b) => b.isActive !== false).length;
  const inactiveBusinesses = allBusinesses.length - activeBusinesses;

  document.getElementById("statProfiles").textContent = String(allProfiles.length);
  document.getElementById("statBusinessesActive").textContent = String(activeBusinesses);
  document.getElementById("statBusinessesInactive").textContent = String(inactiveBusinesses);
  document.getElementById("statOperations").textContent = String(
    ordersSnap.size + reservationsSnap.size
  );

  renderBusinesses();
  renderProfiles();
}

businessSearchEl?.addEventListener("input", renderBusinesses);
profileSearchEl?.addEventListener("input", renderProfiles);
document.getElementById("refreshBtn")?.addEventListener("click", async () => {
  setFeedback("Atualizando...");
  await loadAdminData();
  setFeedback("Dados atualizados.");
});

document.getElementById("logoutBtn")?.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "./login.html";
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    guardEl?.classList.remove("hidden");
    contentEl?.classList.add("hidden");
    if (guardTextEl) guardTextEl.textContent = "Faça login com a conta administradora da agência.";
    return;
  }

  try {
    const profileSnap = await getDoc(doc(db, "profiles", user.uid));
    const role = profileSnap.exists() ? profileSnap.data()?.role : null;

    if (role !== "admin") {
      guardEl?.classList.remove("hidden");
      contentEl?.classList.add("hidden");
      if (guardTextEl) guardTextEl.textContent = "Sua conta não tem permissão de Admin Geral.";
      return;
    }

    guardEl?.classList.add("hidden");
    contentEl?.classList.remove("hidden");
    if (identityEl) identityEl.textContent = `Logada como ${user.email || user.uid}`;

    await loadAdminData();
  } catch (err) {
    guardEl?.classList.remove("hidden");
    contentEl?.classList.add("hidden");
    if (guardTextEl) guardTextEl.textContent = `Erro de permissão: ${err.code || err.message}`;
  }
});
