import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore, doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBQ5yInH8vTr8363DYfEDDu-h1x9xQ24No",
  authDomain: "criaviahub.firebaseapp.com",
  projectId: "criaviahub",
  storageBucket: "criaviahub.firebasestorage.app",
  messagingSenderId: "588334252181",
  appId: "1:588334252181:web:b7e9b4a99a9a5c87935b9c",
  measurementId: "G-70P1CT0T9R"
};

const ready = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const banner = document.getElementById("configBanner");
const feedback = document.getElementById("authFeedback");
let auth = null, db = null;

function normalizeSlug(rawValue = "") {
  return String(rawValue)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

if (ready) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  if (banner) banner.textContent = "Firebase conectado.";
} else if (banner) {
  banner.textContent = "Preencha firebaseConfig em firebase-auth.js para ativar login e cadastro.";
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    const t = tab.dataset.tab;
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === tab));
    document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `${t}Form`));
    if (feedback) feedback.textContent = "";
  });
});

document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!ready) return (feedback.textContent = "Firebase não configurado.");
  try {
    await signInWithEmailAndPassword(auth, loginEmail.value.trim(), loginPassword.value);
    feedback.textContent = "Login realizado. Redirecionando...";
    window.location.href = "./painel.html";
  } catch (err) { feedback.textContent = `Erro: ${err.code || err.message}`; }
});

document.getElementById("signupForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!ready) return (feedback.textContent = "Firebase não configurado.");
  try {
    const cred = await createUserWithEmailAndPassword(auth, signupEmail.value.trim(), signupPassword.value);
    const uid = cred.user.uid;
    const businessId = crypto.randomUUID();
    const businessNameValue = businessName.value.trim();
    const cleanSlug = normalizeSlug(businessSlug.value || businessNameValue);
    await updateProfile(cred.user, { displayName: ownerName.value.trim() });
    await setDoc(doc(db, "profiles", uid), { fullName: ownerName.value.trim(), email: signupEmail.value.trim(), createdAt: serverTimestamp() });
    await setDoc(doc(db, "businesses", businessId), { name: businessNameValue, segment: businessSegment.value.trim(), slug: cleanSlug, ownerUid: uid, isActive: true, createdAt: serverTimestamp() });
    await setDoc(doc(db, "business_members", `${businessId}_${uid}`), { businessId, userId: uid, role: "owner", createdAt: serverTimestamp() });
    feedback.textContent = "Conta e negócio criados. Redirecionando...";
    window.location.href = "./painel.html";
  } catch (err) { feedback.textContent = `Erro: ${err.code || err.message}`; }
});

document.getElementById("resetForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!ready) return (feedback.textContent = "Firebase não configurado.");
  try {
    await sendPasswordResetEmail(auth, resetEmail.value.trim());
    feedback.textContent = "Link de recuperação enviado (se o e-mail existir).";
  } catch (err) { feedback.textContent = `Erro: ${err.code || err.message}`; }
});
