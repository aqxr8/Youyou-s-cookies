import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  signOut,
  onAuthStateChanged,
  updatePassword,
  updateProfile,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  addDoc,
  writeBatch,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCeiG19dex8wZ6TGSjSNe9U2JkqhP0Lbpk",
  authDomain: "youyous-cookies.firebaseapp.com",
  projectId: "youyous-cookies",
  storageBucket: "youyous-cookies.firebasestorage.app",
  messagingSenderId: "893318787156",
  appId: "1:893318787156:web:9780bb29b3eb597db97dc1",
  measurementId: "G-85M038ZLQ2"
};

const existingDefaultApp = getApps().find((item) => item.name === "[DEFAULT]");
const app = existingDefaultApp || initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

const ADMIN_EMAIL = "youyouscookies@gmail.com";
window.currentUserObj = null;
window.userDataObj = null;

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

const PAGE = (window.location.pathname.split("/").pop() || "index")
  .replace(/\.html$/i, "")
  .toLowerCase();

const createdMs = (d) => {
  const t = d.data().createdAt;
  return t && typeof t.toMillis === "function" ? t.toMillis() : 0;
};

const sortNewestFirst = (docs) =>
  [...docs].sort((a, b) => createdMs(b) - createdMs(a));

function normalizePhone(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 10) d = "212" + d.slice(1);
  return d;
}

function authMessage(err, fallback) {
  const map = {
    "auth/invalid-credential": "Invalid email or password.",
    "auth/wrong-password": "Invalid email or password.",
    "auth/user-not-found": "Invalid email or password.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/email-already-in-use": "An account already exists with this email.",
    "auth/weak-password": "The password must contain at least 6 characters.",
    "auth/too-many-requests": "Too many attempts. Please try again later."
  };
  return map[err && err.code] || fallback || "An error occurred.";
}

// Order statuses are stored as Processing / Delivered / Returned / Cancelled (the Firestore rules rely on these exact words).
// "Processing" is shown to people as "In Progress".
const STATUS_LABELS = { Processing: "In Progress", Delivered: "Delivered", Returned: "Returned", Cancelled: "Cancelled" };
const statusLabel = (status) => STATUS_LABELS[status] || STATUS_LABELS.Processing;

// Customer-facing order number: an 8-letter tracking code (no 0/O/1/I so it is easy to read out loud).
// Old orders (before tracking existed) fall back to the last 6 characters of the database id.
const TRACK_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeTrackingCode() {
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => TRACK_ALPHABET[n % TRACK_ALPHABET.length]).join("");
}
// Secret per-user token used in the unsubscribe link of every marketing email.
function makeUnsubToken() {
  const a = new Uint32Array(24);
  crypto.getRandomValues(a);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(a, (n) => chars[n % chars.length]).join("");
}
// Same person, any phone format: +212 6 12.. / 06 12.. / 0612.. all give the same 9-digit key.
const phoneKeyOf = (p) => { const d = String(p || "").replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
// Bump this date when the Privacy Policy changes in an important way: everyone is asked to accept it again at next login.
const POLICY_VERSION = "2026-11-02";
// The current version can be raised from the admin dashboard (Privacy Policy tab > "ask everyone to accept again").
let CURRENT_POLICY_VERSION = POLICY_VERSION;
const policyVersionReady = fetch(
  "https://firestore.googleapis.com/v1/projects/" + firebaseConfig.projectId + "/databases/(default)/documents/site_content/privacy?key=" + encodeURIComponent(firebaseConfig.apiKey)
).then((r) => (r.ok ? r.json() : null))
  .then((j) => { const v = j && j.fields && j.fields.version && j.fields.version.stringValue; if (v) CURRENT_POLICY_VERSION = v; })
  .catch(() => {});
const policyFields = () => ({ policyAccepted: true, policyVersion: CURRENT_POLICY_VERSION, policyAcceptedAt: new Date() });
const showAuthError = (text) => {
  const errEl = document.getElementById("error-msg");
  if (errEl) { errEl.style.display = "block"; errEl.textContent = text; }
};
const policyBoxUnticked = () => {
  const box = document.getElementById("policy-accept");
  return Boolean(box && !box.checked);
};
const siteLang = () => ((window.YYLang && window.YYLang()) || "en");
// REVENUE = what the cookies earned: the products minus any discount, WITHOUT the delivery fee.
// (The delivery fee is not stored on the order; it is totalAmount - revenue.)
const itemsSubtotal = (data) => (Array.isArray(data && data.items)
  ? data.items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 0), 0) : 0);
const orderRevenue = (data) => {
  const sub = Number(data.subtotalAmount) || itemsSubtotal(data) || Number(data.originalPrice) || 0;
  if (!sub) return Math.max(0, Number(data.totalAmount) || 0);      // nothing else to go on (very old order)
  return Math.max(0, Math.round((sub - (Number(data.discountAmount) || 0)) * 100) / 100);
};
const orderDelivery = (data) => Math.max(0, Math.round(((Number(data.totalAmount) || 0) - orderRevenue(data)) * 100) / 100);
const orderNumber = (id, data) =>
  data && /^[A-Z0-9]{8}$/.test(String(data.trackingCode || "")) ? data.trackingCode : String(id).slice(-6).toUpperCase();
// Keeps the public tracking document in step with the order (only when the order has a tracking code).
function addTrackingUpdate(batch, data, status) {
  if (data && /^[A-Z0-9]{8}$/.test(String(data.trackingCode || ""))) {
    batch.update(doc(db, "order_tracking", data.trackingCode), { status: status, updatedAt: serverTimestamp() });
  }
}

// Friendly "are you sure?" dialog. Resolves true (confirmed) or false (kept / closed / Esc / click outside).
function askConfirm({ title, message, confirmText = "Yes", cancelText = "No", danger = false }) {
  return new Promise((resolve) => {
    const previouslyFocused = document.activeElement;
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText =
      "position:fixed; inset:0; z-index:5000; display:grid; place-items:center; padding:16px; " +
      "background:rgba(0,0,0,.6); backdrop-filter:blur(4px);";

    const box = document.createElement("div");
    box.style.cssText =
      "background:var(--cream-light,#fff); color:inherit; width:100%; max-width:400px; padding:26px 24px 22px; " +
      "border-radius:16px; box-shadow:0 20px 40px rgba(0,0,0,.3); text-align:center;";

    const h = document.createElement("h3");
    h.textContent = title;
    h.style.cssText = "margin:0 0 10px; font-size:1.35rem;";
    const m = document.createElement("p");
    m.textContent = message;
    m.style.cssText = "margin:0 0 22px; line-height:1.5; opacity:.85; font-size:.95rem;";

    const row = document.createElement("div");
    row.style.cssText = "display:flex; gap:10px; flex-wrap:wrap; justify-content:center;";
    const keepBtn = document.createElement("button");
    keepBtn.type = "button";
    keepBtn.textContent = cancelText;
    keepBtn.style.cssText =
      "flex:1 1 140px; padding:12px 16px; border-radius:10px; font-weight:700; cursor:pointer; font-family:inherit; " +
      "background:transparent; color:inherit; border:1px solid rgba(128,128,128,.5);";
    const yesBtn = document.createElement("button");
    yesBtn.type = "button";
    yesBtn.textContent = confirmText;
    yesBtn.style.cssText =
      "flex:1 1 140px; padding:12px 16px; border-radius:10px; font-weight:700; cursor:pointer; font-family:inherit; color:#fff; " +
      "border:1px solid " + (danger ? "#d9534f" : "#57a05f") + "; background:" + (danger ? "#d9534f" : "#57a05f") + ";";
    row.append(keepBtn, yesBtn);
    box.append(h, m, row);
    overlay.appendChild(box);

    const finish = (result) => {
      document.removeEventListener("keydown", onKey, true);
      overlay.remove();
      document.body.style.overflow = prevOverflow;
      if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
      resolve(result);
    };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); finish(false); } };
    const prevOverflow = document.body.style.overflow;
    keepBtn.addEventListener("click", () => finish(false));
    yesBtn.addEventListener("click", () => finish(true));
    overlay.addEventListener("click", (e) => { if (e.target === overlay) finish(false); });
    document.addEventListener("keydown", onKey, true);

    document.body.style.overflow = "hidden";
    document.body.appendChild(overlay);
    keepBtn.focus(); // the safe choice is focused by default
  });
}

function getGuestCart() {
  try {
    const raw = localStorage.getItem("youyou_cart");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

// --- SVG ICON HELPERS FOR TIER RANKS ---
const RANK_ICONS = {
  legend: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7z"/><path d="M5 20h14"/></svg>`,
  boss: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  lover: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/></svg>`,
  fan: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/></svg>`
};

function getCookieRank(totalSpent) {
  if (totalSpent >= 800) {
    return { name: "Cookie Legend", icon: RANK_ICONS.legend, color: "#d49a00", bg: "#fff9e6" };
  }
  if (totalSpent >= 400) {
    return { name: "Sugar Boss", icon: RANK_ICONS.boss, color: "#a85a3e", bg: "#fcedec" };
  }
  if (totalSpent >= 150) {
    return { name: "Cookie Lover", icon: RANK_ICONS.lover, color: "#be5191", bg: "#fdf3f8" };
  }
  return { name: "Cookie Fan", icon: RANK_ICONS.fan, color: "#7a5c46", bg: "#f5f0ec" };
}

function updateProfileRankBadge(totalSpent) {
  const rank = getCookieRank(totalSpent);
  const rankBadge = document.querySelector(".cookie-rank-pill, .profile-hero-card .status-pill-badge, #profile-rank-badge");

  if (rankBadge) {
    rankBadge.innerHTML = `${rank.icon} ${rank.name}`;
    rankBadge.style.backgroundColor = rank.bg;
    rankBadge.style.color = rank.color;
    rankBadge.style.border = `1px solid ${rank.color}40`;
  }

  const progressContainer = document.getElementById("rank-progress-container");
  const progressFill = document.getElementById("rank-progress-fill");
  const currentText = document.getElementById("rank-current-text");
  const nextText = document.getElementById("rank-next-text");

  if (progressContainer && progressFill && nextText && currentText) {
    progressContainer.style.display = "block";
    currentText.textContent = `${totalSpent} DH spent`;

    let nextThreshold = 0;
    let currentBase = 0;
    let nextRankName = "";

    if (totalSpent < 150) {
      nextThreshold = 150;
      currentBase = 0;
      nextRankName = "Cookie Lover";
    } else if (totalSpent < 400) {
      nextThreshold = 400;
      currentBase = 150;
      nextRankName = "Sugar Boss";
    } else if (totalSpent < 800) {
      nextThreshold = 800;
      currentBase = 400;
      nextRankName = "Cookie Legend";
    }

    if (totalSpent >= 800) {
      progressFill.style.width = "100%";
      progressFill.style.background = "#d49a00";
      nextText.innerHTML = `<span style="color: #d49a00; font-weight: bold;">Maximum Tier Reached!</span>`;
    } else {
      const amountNeeded = nextThreshold - totalSpent;
      const percentage = ((totalSpent - currentBase) / (nextThreshold - currentBase)) * 100;
      progressFill.style.width = `${Math.min(100, Math.max(0, percentage))}%`;
      progressFill.style.background = rank.color;
      nextText.innerHTML = `Spend <strong>${amountNeeded} DH</strong> more to unlock ${nextRankName}`;
    }
  }
}

// --- GLOBAL SAVE ORDER METHOD ---

window.saveOrderToFirestore = async function (orderData) {
  try {
    const user = auth.currentUser;
    let finalPhone = orderData.phone;
    if (!finalPhone && window.userDataObj && window.userDataObj.phone) {
      finalPhone = window.userDataObj.phone;
    }

    let finalAddress = orderData.address;
    if ((!finalAddress || finalAddress === "Settat") && window.userDataObj && window.userDataObj.address) {
      finalAddress = window.userDataObj.address;
    }

    const items = (Array.isArray(orderData.items) ? orderData.items : [])
      .slice(0, 50)
      .map((i) => ({
        id: String((i && i.id) || "").slice(0, 80),
        name: (i && i.box && window.YYBoxLabel)
          ? String(window.YYBoxLabel(i)).slice(0, 260)   // custom box: "Cozy Box: 3x Classic, 2x Oreo, ..." so the bakery knows what to pack
          : String((i && i.name) || "Item").slice(0, 60),
        price: Math.max(0, Number(i && i.price) || 0),
        quantity: Math.min(99, Math.max(1, parseInt(i && i.quantity, 10) || 1))
      }));

    if (items.length === 0) return null;

    const subtotalAmount = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const requestedTotal = Number(orderData.totalAmount);
    const totalAmount = orderData.totalAmount !== undefined && orderData.totalAmount !== null && Number.isFinite(requestedTotal)
      ? Math.max(0, requestedTotal)
      : subtotalAmount;
    const originalPrice = Number(orderData.originalPrice) || subtotalAmount;
    const promoCode = String(orderData.promoCode || "").trim().toUpperCase() || null;
    const discountAmount = Math.max(0, Number(orderData.discountAmount) || 0);

    const finalData = {
      userId: user ? user.uid : "guest",
      userEmail: user ? user.email : "Guest",
      customerName: String(
        orderData.customerName ||
        (user && user.displayName) ||
        (window.userDataObj ? window.userDataObj.username : "") ||
        "Guest"
      ).slice(0, 80),
      phone: String(finalPhone || "").slice(0, 30),
      address: String(finalAddress || "Settat").slice(0, 400),
      items: items,
      subtotalAmount: subtotalAmount,
      originalPrice: originalPrice,
      discountAmount: discountAmount,
      promoCode: promoCode,
      totalAmount: totalAmount,
      status: "Processing",
      date: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Casablanca"
      }),
      createdAt: serverTimestamp()
    };

    // Order + "this account used this promo code" are written TOGETHER (one atomic batch).
    // The promo_uses document id is <promoId>_<uid>, so Firestore itself refuses a second use of the same
    // code by the same account (the whole order is rejected), even from another tab or device.
    const promo = user && orderData.promo && orderData.promo.id && promoCode
      ? { id: String(orderData.promo.id) } : null;
    window.__orderSaveError = "";
    window.__promoFallback = false;
    window.__lastTrackingCode = "";
    let orderId = null;

    // ONE atomic batch: the order, its public tracking document and (if a promo was used) the promo-use record.
    const trackingCode = makeTrackingCode();
    const orderRef = doc(collection(db, "orders"));
    const batch = writeBatch(db);
    batch.set(orderRef, Object.assign({}, finalData, { trackingCode: trackingCode, phoneKey: phoneKeyOf(finalData.phone) }));
    batch.set(doc(db, "order_tracking", trackingCode), {
      orderId: orderRef.id,
      status: "Processing",
      itemCount: items.reduce((n, i) => n + i.quantity, 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    let useRef = null;
    if (promo) {
      useRef = doc(db, "promo_uses", promo.id + "_" + user.uid);
      batch.set(useRef, {
        promoId: promo.id,
        code: promoCode,
        uid: user.uid,
        userEmail: String(user.email || "").slice(0, 120),
        userName: String(finalData.customerName || "").slice(0, 80),
        orderId: orderRef.id,
        discountAmount: discountAmount,
        createdAt: serverTimestamp()
      });
    }
    try {
      await batch.commit();
      orderId = orderRef.id;
      window.__lastTrackingCode = trackingCode;
    } catch (err) {
      if (!err || err.code !== "permission-denied") throw err;
      if (useRef) {
        try {
          if ((await getDoc(useRef)).exists()) { window.__orderSaveError = "promo_used"; return null; }
        } catch (e2) { /* rules not updated yet */ }
      }
      // The new Firestore rules are probably not published yet: keep the shop working the old way
      // (no tracking code, promo recorded in the old "usedBy" list).
      console.warn("New firestore.rules not published yet - saving the order the old way");
      try {
        orderId = (await addDoc(collection(db, "orders"), finalData)).id;
      } catch (err2) {
        // With the new rules a blacklisted phone / account is refused here. We never say why (no names, no lists).
        if (err2 && err2.code === "permission-denied") { window.__orderSaveError = "blocked"; return null; }
        throw err2;
      }
      window.__promoFallback = Boolean(promo);
    }
    const docRef = { id: orderId };

    const itemsText = items
      .map(i => `• ${i.quantity}x ${i.name} (${i.price * i.quantity} DH)`)
      .join("\n");

    const promoText = promoCode
      ? `• Promo Code Used: ${promoCode} (-${discountAmount.toFixed(2)} DH)`
      : `• Promo Code Used: None`;

    const telegramMsg = `NEW ORDER RECEIVED #${window.__lastTrackingCode || docRef.id.slice(-6).toUpperCase()}
───────────────────
Customer: ${finalData.customerName}
Phone: ${finalData.phone || "N/A"}
Address: ${finalData.address}

Order Items:
${itemsText}

───────────────────
Real Price: ${subtotalAmount.toFixed(2)} DH
${promoText}
Total Price: ${totalAmount.toFixed(2)} DH
───────────────────`;

    fetch("/api/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: telegramMsg, trackCode: window.__lastTrackingCode || "" })
    }).catch(err => console.warn("Telegram alert failed:", err));

    if (user) {
      await updateDoc(doc(db, "users", user.uid), { cart: [] });
    }

    localStorage.removeItem("youyou_cart");
    localStorage.removeItem("has_unmerged_guest_cart");
    return docRef.id;
  } catch (error) {
    console.error("Order saving error:", error);
    return null;
  }
};

// --- AUTHENTICATION STATE & SMART CART MERGING ---

onAuthStateChanged(auth, async (user) => {
  window.currentUserObj = user;
  const userIconLink = document.getElementById("user-icon-link");
  const userIconWrapper = document.getElementById("user-icon-wrapper");

  if (user) {
    let userData = null;
    let userDocExists = false;

    const userDocRef = doc(db, "users", user.uid);
    try {
      const userDocSnap = await getDoc(userDocRef);
      if (userDocSnap.exists()) {
        userData = userDocSnap.data() || {};
        userDocExists = true;
      } else {
        userData = {
          username: user.displayName || (user.email ? user.email.split("@")[0] : "Cookie Lover"),
          email: user.email || "",
          role: "customer",
          joinedAt: new Date(),
          cart: getGuestCart()
        };
        try {
          await setDoc(userDocRef, userData, { merge: true });
          userDocExists = true;
        } catch (createErr) {
          console.warn("Unable to initialize missing user profile document:", createErr);
        }
      }
      window.userDataObj = userData;
      const cartAddressInput = document.getElementById("cart-address");
      if (cartAddressInput && userData.address) {
        cartAddressInput.value = userData.address;
      }
    } catch (e) {
      console.warn("Unable to retrieve user profile:", e);
      userData = {
        username: user.displayName || (user.email ? user.email.split("@")[0] : "Cookie Lover"),
        email: user.email || "",
        role: "customer",
        cart: getGuestCart()
      };
      window.userDataObj = userData;
    }

    const mobileUserLink = document.getElementById("mobile-user-link");

    if (userIconLink && userIconWrapper) {
      userIconLink.href = user.email === ADMIN_EMAIL ? "admin.html" : "profile.html";
      if (user.email === ADMIN_EMAIL) { window.YYIsAdmin = true; window.dispatchEvent(new Event("yy:admin")); }   // lets the home page show "Edit" on the announcement bar
      
      if (mobileUserLink) {
        mobileUserLink.href = user.email === ADMIN_EMAIL ? "admin.html" : "profile.html";
        mobileUserLink.innerHTML = `<span class="nav-icon" style="display:inline-flex; align-items:center;"><svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M11 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/><path fill-rule="evenodd" d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm8-7a7 7 0 0 0-5.468 11.37C3.242 11.226 4.805 10 8 10s4.757 1.225 5.468 2.37A7 7 0 0 0 8 1z"/></svg></span> My Profile`;
      }
      const photoUrl =
        (userData && userData.photoURL) ||
        user.photoURL ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(user.email)}&background=c1771e&color=fff`;

      userIconWrapper.innerHTML = `
        <img src="${esc(photoUrl)}" alt="Account" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">
      `;
    }

    // ====== ONE-TIME GUEST CART MERGE ENGINE ======
    try {
      const cloudCart = Array.isArray(userData.cart) ? userData.cart : [];
      const isUnmergedGuestCart = localStorage.getItem("has_unmerged_guest_cart") === "true";

      if (isUnmergedGuestCart) {
        const guestCart = getGuestCart();
        if (guestCart.length > 0) {
          const mergedCart = [...cloudCart];
          guestCart.forEach((guestItem) => {
            const existing = mergedCart.find((item) => item.name === guestItem.name);
            if (existing) {
              existing.quantity = (Number(existing.quantity) || 1) + (Number(guestItem.quantity) || 1);
            } else {
              mergedCart.push(guestItem);
            }
          });

          userData.cart = mergedCart;
          localStorage.setItem("youyou_cart", JSON.stringify(mergedCart));
          if (userDocExists) {
            await updateDoc(doc(db, "users", user.uid), { cart: mergedCart });
          }
        }
        localStorage.removeItem("has_unmerged_guest_cart");
      } else {
        localStorage.setItem("youyou_cart", JSON.stringify(cloudCart));
      }
      window.dispatchEvent(new Event("cart-synced"));
    } catch (cartSyncErr) {
      console.warn("Cart merge error:", cartSyncErr);
    }

    ensurePolicyAccepted(user, userData);

    if (PAGE === "profile") {
      if (user.email === ADMIN_EMAIL) {
        window.location.href = "admin.html";
        return;
      }

      const emailText = user.email || "";
      ["profile-email-display", "profile-email"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = emailText;
      });

      const displayName = (userData && userData.username) || user.displayName || (user.email ? user.email.split("@")[0] : "Cookie Lover");
      const avatar =
        (userData && userData.photoURL) ||
        user.photoURL ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=c1771e&color=fff&size=128`;
      ["profile-avatar", "profile-picture"].forEach((id) => {
        const img = document.getElementById(id);
        if (img) {
          img.src = avatar;
          img.style.display = "block";
        }
      });

      ["profile-name-display", "profile-name"].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        if ("value" in el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.value = displayName;
        else el.textContent = displayName;
      });

      const addressInput = document.getElementById("profile-address") || document.getElementById("edit-address");
      const phoneInput = document.getElementById("profile-phone") || document.getElementById("edit-phone");
      if (addressInput) addressInput.value = (userData && userData.address) || "";
      if (phoneInput) phoneInput.value = (userData && userData.phone) || "";

      loadCustomerOrderHistory(user, db);
      initNewsletterToggle(user, userData);
    }

    if (PAGE === "admin") {
      if (user.email !== ADMIN_EMAIL) {
        window.location.href = "profile.html";
        return;
      }
      initAdminDashboard(db);
    }
  } else {
    if (getGuestCart().length > 0) {
      localStorage.setItem("has_unmerged_guest_cart", "true");
    }
    if (userIconLink) userIconLink.href = "login.html";
    const mobileUserLink = document.getElementById("mobile-user-link");
    if (mobileUserLink) {
      mobileUserLink.href = "login.html";
      mobileUserLink.innerHTML = `<span class="nav-icon" style="display:inline-flex; align-items:center;"><svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M11 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/><path fill-rule="evenodd" d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm8-7a7 7 0 0 0-5.468 11.37C3.242 11.226 4.805 10 8 10s4.757 1.225 5.468 2.37A7 7 0 0 0 8 1z"/></svg></span> Account / Login`;
    }
    if (PAGE === "profile" || PAGE === "admin") {
      window.location.href = "login.html";
    }
  }
});

// --- CUSTOMER ORDER HISTORY ---

async function loadCustomerOrderHistory(user, db) {
  const historyContainer = document.getElementById("profile-order-history") || document.getElementById("user-orders-list");
  if (!historyContainer) return;

  try {
    const ordersQuery = query(collection(db, "orders"), where("userId", "==", user.uid));
    const querySnapshot = await getDocs(ordersQuery);
    let totalSpent = 0;
    let totalOrdersCount = querySnapshot.size || 0;

    const statOrders = document.getElementById("stat-user-orders") || document.getElementById("stat-orders-count");
    const statSpent = document.getElementById("stat-user-spent");
    const statLevel = document.getElementById("stat-user-level");

    if (querySnapshot.empty) {
      historyContainer.innerHTML = `<p style="color: var(--brown-soft); font-style: italic;">No orders found yet. Your cookie orders will appear here.</p>`;
      if (statOrders) statOrders.textContent = "0";
      if (statSpent) statSpent.textContent = "0 DH";
      if (statLevel) statLevel.textContent = "Cookie Fan";
      updateProfileRankBadge(0);
      return;
    }

    historyContainer.innerHTML = "";
    sortNewestFirst(querySnapshot.docs).forEach((docSnap) => {
      const data = docSnap.data();
      const orderId = docSnap.id;
      const isDelivered = data.status === "Delivered";
      const isCancelled = data.status === "Cancelled";
      const isReturned = data.status === "Returned";
      const isProcessing = data.status === "Processing";

      if (isDelivered) totalSpent += Number(data.totalAmount) || 0;

      let statusClass = "processing";
      if (isDelivered) statusClass = "delivered";
      if (isCancelled || isReturned) statusClass = "cancelled";

      const itemsList = Array.isArray(data.items)
        ? data.items.map((i) => `${esc(i.quantity)}x ${esc(i.name)}`).join(", ")
        : esc(data.itemsSummary || "Cookie Order");

      const origPrice = Number(data.originalPrice || data.subtotalAmount) || Number(data.totalAmount) || 0;
      const discount = Number(data.discountAmount) || 0;
      const hasPromo = Boolean(data.promoCode);

      let priceDisplay = '';
      if (hasPromo || discount > 0) {
        priceDisplay = `
          <div style="font-size: 0.82rem; color: var(--brown-soft); text-decoration: line-through;">Real Price: ${origPrice.toFixed(2)} DH</div>
          <div style="font-size: 0.82rem; color: #57a05f; font-weight: 600;">Promo: ${esc(data.promoCode)} (-${discount.toFixed(2)} DH)</div>
          <div style="font-weight: bold; color: ${isCancelled ? "#888; text-decoration: line-through;" : "var(--caramel);"}; font-size: 1.1rem;">
            New Price: ${Number(data.totalAmount).toFixed(2)} DH
          </div>
        `;
      } else {
        priceDisplay = `
          <div style="font-weight: bold; color: ${isCancelled ? "#888; text-decoration: line-through;" : "var(--caramel);"}; font-size: 1.1rem;">
            Total: ${Number(data.totalAmount).toFixed(2)} DH
          </div>
        `;
      }

      historyContainer.innerHTML += `
        <div class="order-history-card">
          <div class="order-history-header">
            <div>
              <strong style="color: var(--brown);">Order #${esc(orderNumber(orderId, data))}</strong>
              ${data.trackingCode ? `<a href="track.html?code=${esc(data.trackingCode)}" style="font-size:.78rem; margin-inline-start:8px; color: var(--caramel); font-weight:700;">Track</a>` : ""}
              <div style="font-size: 0.8rem; color: var(--brown-soft);">${esc(data.date || "Recently")}</div>
            </div>
            <span class="status-pill-badge ${statusClass}" id="customer-status-${orderId}" ${isCancelled ? 'style="background:#ffebee; color:#c62828;"' : ""}>
              ${esc(statusLabel(data.status))}
            </span>
          </div>
          <div style="font-size: 0.9rem; margin: 10px 0; color: var(--brown-soft);">${itemsList}</div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px;">
            <div>
              ${priceDisplay}
            </div>
            ${isProcessing ? `<button class="btn-cancel-order" data-id="${esc(orderId)}" data-num="${esc(orderNumber(orderId, data))}" data-code="${esc(data.trackingCode || "")}" style="background: transparent; border: 1px solid #d9534f; color: #d9534f; padding: 7px 16px; border-radius: 8px; cursor: pointer; font-size: 0.85rem; font-weight: 600;">Cancel Order</button>` : ""}
          </div>
        </div>
      `;
    });

    if (statOrders) statOrders.textContent = totalOrdersCount;
    if (statSpent) statSpent.textContent = `${totalSpent} DH`;
    if (statLevel) statLevel.textContent = getCookieRank(totalSpent).name;

    updateProfileRankBadge(totalSpent);

    document.querySelectorAll(".btn-cancel-order").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const orderId = btn.getAttribute("data-id");
        const sure = await askConfirm({
          title: "Cancel this order?",
          message: `Order #${btn.getAttribute("data-num") || orderId.slice(-6).toUpperCase()} will be cancelled and we won't prepare it. This can't be undone, but you're always welcome to place a new order.`,
          confirmText: "Yes, cancel order",
          cancelText: "No, keep my order",
          danger: true
        });
        if (!sure) return;

        btn.disabled = true;
        btn.textContent = "Cancelling...";
        try {
          const cancelBatch = writeBatch(db);
          cancelBatch.update(doc(db, "orders", orderId), { status: "Cancelled" });
          addTrackingUpdate(cancelBatch, { trackingCode: btn.getAttribute("data-code") }, "Cancelled");
          await cancelBatch.commit();
          btn.remove();
          const statusBadge = document.getElementById(`customer-status-${orderId}`);
          if (statusBadge) {
            statusBadge.textContent = "Cancelled";
            statusBadge.className = "status-pill-badge cancelled";
            statusBadge.style.cssText = "background:#ffebee; color:#c62828;";
          }
        } catch (err) {
          console.error("Cancellation failed", err);
          alert("Unable to cancel the order. If it was already prepared, please contact us on WhatsApp.");
          btn.disabled = false;
          btn.textContent = "Cancel Order";
        }
      });
    });
  } catch (err) {
    console.warn("Unable to load order history:", err);
    historyContainer.innerHTML = `<p style="color: var(--brown-soft); font-style: italic;">Unable to load order history.</p>`;
  }
}

// --- LOGIN & SIGNUP HANDLERS ---

function routeUser(user) {
  if (user.email === ADMIN_EMAIL) {
    window.location.href = "admin.html";
  } else {
    window.location.href = "profile.html";
  }
}

// "Remember me": ticked (default) = stay signed in on this device; unticked = signed out when the browser closes
async function applyRememberMe() {
  const box = document.getElementById("remember-me");
  const remember = box ? box.checked : true;
  try { if (box) localStorage.setItem("yy_remember", remember ? "1" : "0"); } catch (e) { /* ignore */ }
  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  } catch (e) {
    console.warn("Could not set login persistence:", e);
  }
}

// the login page remembers what you chose last time (default = stay signed in)
(() => {
  const box = document.getElementById("remember-me");
  try { if (box && localStorage.getItem("yy_remember") === "0") box.checked = false; } catch (e) { /* ignore */ }
})();

const loginForm = document.getElementById("auth-form");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    try {
      await applyRememberMe();
      const cred = await signInWithEmailAndPassword(auth, email, password);
      routeUser(cred.user);
    } catch (error) {
      const errEl = document.getElementById("error-msg");
      if (errEl) {
        errEl.style.display = "block";
        errEl.textContent = authMessage(error);
      }
    }
  });
}

const signupForm = document.getElementById("auth-form-signup");
if (signupForm) {
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("username").value;
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    if (policyBoxUnticked()) {
      showAuthError("Please accept the Privacy Policy & Terms to create your account.");
      return;
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const cleanName = String(username || "").trim().slice(0, 80);
      try { await updateProfile(cred.user, { displayName: cleanName }); } catch (e) { /* not critical */ }
      await setDoc(doc(db, "users", cred.user.uid), {
        username: cleanName,
        email: email,
        role: "customer",
        joinedAt: new Date(),
        cart: getGuestCart(),
        ...policyFields(),
        unsubToken: makeUnsubToken(),
        lang: siteLang()
      }, { merge: true });
      routeUser(cred.user);
    } catch (error) {
      const errEl = document.getElementById("error-msg");
      if (errEl) {
        errEl.style.display = "block";
        errEl.textContent = authMessage(error);
      }
    }
  });
}

const googleBtn = document.getElementById("google-btn");
if (googleBtn) {
  googleBtn.addEventListener("click", async () => {
    if (policyBoxUnticked()) {
      showAuthError("Please accept the Privacy Policy & Terms to create your account.");
      return;
    }
    try {
      await applyRememberMe();
      const cred = await signInWithPopup(auth, googleProvider);
      const userRef = doc(db, "users", cred.user.uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          username: cred.user.displayName,
          email: cred.user.email,
          role: "customer",
          joinedAt: new Date(),
          cart: getGuestCart(),
          ...(document.getElementById("policy-accept") && document.getElementById("policy-accept").checked ? policyFields() : {}),
          unsubToken: makeUnsubToken(),
          lang: siteLang()
        });
      }
      routeUser(cred.user);
    } catch (error) {
      const errEl = document.getElementById("error-msg");
      if (errEl) {
        errEl.style.display = "block";
        errEl.textContent = authMessage(error, "Google sign-in failed.");
      }
    }
  });
}

const logoutBtn = document.getElementById("logout-btn") || document.getElementById("btn-logout");
if (logoutBtn) {
  logoutBtn.addEventListener("click", () => {
    signOut(auth).then(() => {
      localStorage.removeItem("youyou_cart");
      localStorage.removeItem("has_unmerged_guest_cart");
      window.location.href = "index.html";
    });
  });
}

// --- FORGOT PASSWORD ---

const forgotForm = document.getElementById("forgot-password-form");
if (forgotForm) {
  forgotForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("reset-email").value.trim();
    const msg = document.getElementById("reset-msg");
    const btn = forgotForm.querySelector("button[type='submit'], button:not([type])");
    const show = (text, isError) => {
      if (!msg) return;
      msg.style.display = "block";
      msg.style.color = isError ? "#c62828" : "#2e7d32";
      msg.textContent = text;
    };
    if (btn) btn.disabled = true;
    try {
      await sendPasswordResetEmail(auth, email);
      show("If an account exists for this email, a reset link is on its way. Check your inbox and spam folder.", false);
    } catch (err) {
      if (err && (err.code === "auth/user-not-found")) {
        // do not reveal whether an account exists
        show("If an account exists for this email, a reset link is on its way. Check your inbox and spam folder.", false);
      } else {
        show(authMessage(err, "Could not send the reset email. Please try again."), true);
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// --- PROFILE PAGE: SAVE DETAILS, CHANGE PASSWORD, AVATAR ---

async function currentUserReady() {
  try { if (auth.authStateReady) await auth.authStateReady(); } catch (e) { /* ignore */ }
  return auth.currentUser;
}

function flashMsg(el, text, isError) {
  if (!el) return;
  el.style.display = "block";
  el.style.color = isError ? "#c62828" : "#2e7d32";
  el.textContent = text;
}

// ---------- Privacy Policy gate ----------
// Shown after login to anyone who has not accepted the CURRENT policy version (all old accounts the first time).
// It blocks the page until they accept; "Decline" logs them out. Not shown to the admin or on the policy page itself.
function ensurePolicyAccepted(user, userData) {
  policyVersionReady.then(() => ensurePolicyAcceptedNow(user, userData));
}
function ensurePolicyAcceptedNow(user, userData) {
  if (!user || (user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase())) return;
  if (/privacy/i.test(location.pathname)) return;
  if (userData && userData.policyAccepted === true && userData.policyVersion === CURRENT_POLICY_VERSION) return;
  if (document.getElementById("policy-gate")) return;

  const overlay = document.createElement("div");
  overlay.id = "policy-gate";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "policy-gate-title");
  overlay.style.cssText = "position:fixed; inset:0; z-index:6000; display:grid; place-items:center; padding:16px; overflow:auto; background:rgba(0,0,0,.72); backdrop-filter:blur(5px);";
  overlay.innerHTML = `
    <div style="background:var(--cream-light,#fff); color:var(--brown,#333); width:100%; max-width:480px; padding:28px 26px 24px; border-radius:18px; box-shadow:0 24px 50px rgba(0,0,0,.4);">
      <div data-i18n-skip style="display:flex; gap:6px; justify-content:flex-end; margin:-6px 0 8px;">
        <button type="button" data-gate-lang="en" lang="en" style="padding:4px 12px; border-radius:999px; border:1px solid rgba(127,127,127,.5); background:transparent; color:inherit; font-weight:700; font-size:.78rem; cursor:pointer;">EN</button>
        <button type="button" data-gate-lang="fr" lang="fr" style="padding:4px 12px; border-radius:999px; border:1px solid rgba(127,127,127,.5); background:transparent; color:inherit; font-weight:700; font-size:.78rem; cursor:pointer;">FR</button>
        <button type="button" data-gate-lang="ar" lang="ar" style="padding:4px 12px; border-radius:999px; border:1px solid rgba(127,127,127,.5); background:transparent; color:inherit; font-weight:700; font-size:.85rem; cursor:pointer;">عربي</button>
      </div>
      <h3 id="policy-gate-title" style="margin:0 0 8px; font-size:1.5rem;">Our Privacy Policy</h3>
      <p style="margin:0 0 12px; line-height:1.55; font-size:.95rem;">We have added a Privacy Policy &amp; Terms. To keep using your account, please read and accept it.</p>
      <ul style="margin:0 0 12px; padding-inline-start:1.2em; font-size:.9rem; line-height:1.55;">
        <li>We use your name, email, phone and address only to take, deliver and track your orders.</li>
        <li>We send order receipts and updates, and news about new flavors, items and coupons. You can unsubscribe any time.</li>
        <li>We never sell your data.</li>
        <li>Customers who repeatedly refuse or return orders can be blocked from ordering.</li>
      </ul>
      <p style="margin:0 0 14px;"><a href="privacy.html" target="_blank" rel="noopener" style="color:var(--caramel,#c0716a); font-weight:700;">Read the full Privacy Policy &amp; Terms</a></p>
      <label class="remember-me" for="policy-gate-box" style="display:flex; gap:10px; align-items:flex-start; margin:0 0 14px; cursor:pointer; font-weight:700;">
        <input type="checkbox" id="policy-gate-box" style="margin-top:4px;">
        <span>I have read and accept the Privacy Policy &amp; Terms</span>
      </label>
      <div id="policy-gate-err" role="alert" style="color:#c62828; font-weight:600; font-size:.85rem; min-height:1.2em; margin-bottom:8px;"></div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end;">
        <button type="button" id="policy-gate-no" style="padding:11px 18px; border-radius:10px; border:1px solid rgba(127,127,127,.55); background:transparent; color:inherit; font-weight:700; cursor:pointer; font-family:inherit;">Decline and log out</button>
        <button type="button" id="policy-gate-yes" disabled style="padding:11px 20px; border-radius:10px; border:0; background:var(--caramel,#c0716a); color:#fff; font-weight:800; cursor:pointer; font-family:inherit; opacity:.55;">Accept and continue</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  const box = overlay.querySelector("#policy-gate-box");
  const yes = overlay.querySelector("#policy-gate-yes");
  const no = overlay.querySelector("#policy-gate-no");
  const err = overlay.querySelector("#policy-gate-err");
  overlay.querySelectorAll("[data-gate-lang]").forEach((b) => b.addEventListener("click", () => {
    if (window.YYSetLang) window.YYSetLang(b.getAttribute("data-gate-lang"));
  }));
  box.addEventListener("change", () => { yes.disabled = !box.checked; yes.style.opacity = box.checked ? "1" : ".55"; });

  yes.addEventListener("click", async () => {
    if (!box.checked) return;
    yes.disabled = true; no.disabled = true;
    try {
      await setDoc(doc(db, "users", user.uid), policyFields(), { merge: true });
      window.userDataObj = Object.assign({}, window.userDataObj, policyFields());
      document.body.style.overflow = prevOverflow;
      overlay.remove();
    } catch (e) {
      console.error("Could not save the policy acceptance:", e);
      err.textContent = "Could not save. Please try again.";
      yes.disabled = false; no.disabled = false;
    }
  });
  no.addEventListener("click", async () => {
    no.disabled = true; yes.disabled = true;
    try { await signOut(auth); } catch (e) { /* ignore */ }
    window.location.href = "index.html";
  });
  setTimeout(() => { try { box.focus(); } catch (e) { /* ignore */ } }, 50);
}

// ---------- Newsletter opt-in (profile page) ----------
// Effective state = user said yes (marketingOptIn) AND has not clicked "unsubscribe" in an email (unsubscribes/<token>).
async function initNewsletterToggle(user, userData) {
  const box = document.getElementById("profile-newsletter");
  const msg = document.getElementById("newsletter-msg");
  if (!box || box.dataset.bound) return;
  box.dataset.bound = "1";
  const token = (userData && userData.unsubToken) || "";
  let unsubscribed = false;
  if (token) {
    try { unsubscribed = (await getDoc(doc(db, "unsubscribes", token))).exists(); } catch (e) { /* rules not published yet */ }
  }
  // Everyone with an account gets news emails unless they opted out (here, or with the Unsubscribe link in an email).
  const optedOut = Boolean(userData && (userData.newsOptOut === true || (userData.marketingOptIn === false && userData.marketingConsentAt)));
  box.checked = !optedOut && !unsubscribed;
  box.addEventListener("change", async () => {
    const want = box.checked;
    box.disabled = true;
    try {
      const tk = token || makeUnsubToken();
      if (want && token) {
        try { await deleteDoc(doc(db, "unsubscribes", token)); } catch (e) { /* nothing to remove */ }
      }
      const patch = want
        ? { newsOptOut: false, marketingOptIn: true, marketingConsentAt: new Date(), unsubToken: tk, lang: siteLang() }
        : { newsOptOut: true, marketingOptIn: false, unsubToken: tk, lang: siteLang() };
      await updateDoc(doc(db, "users", user.uid), patch);
      window.userDataObj = Object.assign({}, window.userDataObj, patch);
      flashMsg(msg, want ? "You will get news about new flavors and coupons." : "You are unsubscribed from news emails.", false);
    } catch (err) {
      console.error("Newsletter preference failed:", err);
      box.checked = !want;
      flashMsg(msg, "Could not save your choice. Please try again.", true);
    } finally {
      box.disabled = false;
    }
  });
}

const profileForm = document.getElementById("profile-info-form");
if (profileForm) {
  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = document.getElementById("info-msg");
    const btn = document.getElementById("btn-save-profile");
    const user = await currentUserReady();
    if (!user) { flashMsg(msg, "Please log in again.", true); return; }

    const username = document.getElementById("profile-name").value.trim().slice(0, 80);
    const phone = document.getElementById("profile-phone").value.trim().slice(0, 30);
    const address = document.getElementById("profile-address").value.trim().slice(0, 400);
    const digits = phone.replace(/\D/g, "");

    if (!username) { flashMsg(msg, "Please enter your name.", true); return; }
    if (digits.length < 9 || digits.length > 15) { flashMsg(msg, "Please enter a valid phone number.", true); return; }

    const original = btn ? btn.innerHTML : "";
    if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }
    try {
      await updateDoc(doc(db, "users", user.uid), { username, phone, address });
      try { await updateProfile(user, { displayName: username }); } catch (err) { /* not critical */ }
      window.userDataObj = Object.assign({}, window.userDataObj, { username, phone, address });
      const nameDisplay = document.getElementById("profile-name-display");
      if (nameDisplay) nameDisplay.textContent = username;
      flashMsg(msg, "Profile saved.", false);
    } catch (err) {
      console.error("Profile save failed:", err);
      flashMsg(msg, "Could not save your profile. Please try again.", true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = original; }
    }
  });
}

const passwordBtn = document.getElementById("btn-update-password");
if (passwordBtn) {
  const doPasswordUpdate = async () => {
    const msg = document.getElementById("password-msg");
    const input = document.getElementById("profile-new-password");
    const user = await currentUserReady();
    if (!user) { flashMsg(msg, "Please log in again.", true); return; }
    const pw = input ? input.value : "";
    if (pw.length < 6) { flashMsg(msg, "The password must contain at least 6 characters.", true); return; }
    passwordBtn.disabled = true;
    try {
      await updatePassword(user, pw);
      if (input) input.value = "";
      flashMsg(msg, "Password updated.", false);
    } catch (err) {
      if (err && err.code === "auth/requires-recent-login") {
        flashMsg(msg, "For security, please log out, log in again, then change your password.", true);
      } else {
        flashMsg(msg, authMessage(err, "Could not update the password."), true);
      }
    } finally {
      passwordBtn.disabled = false;
    }
  };
  passwordBtn.addEventListener("click", doPasswordUpdate);
  const pwForm = document.getElementById("password-form");
  if (pwForm) pwForm.addEventListener("submit", (e) => { e.preventDefault(); doPasswordUpdate(); });
}

const avatarInput = document.getElementById("avatar-input");
if (avatarInput) {
  avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files && avatarInput.files[0];
    const msg = document.getElementById("profile-msg");
    if (!file) return;
    if (!/^image\//.test(file.type)) { flashMsg(msg, "Please choose an image file.", true); return; }
    const user = await currentUserReady();
    if (!user) { flashMsg(msg, "Please log in again.", true); return; }
    try {
      // Resize to a small square so it fits comfortably inside the user document.
      const bitmapUrl = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("Could not read this image."));
        i.src = bitmapUrl;
      });
      const size = 160;
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const side = Math.min(img.width, img.height);
      canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(bitmapUrl);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      await updateDoc(doc(db, "users", user.uid), { photoURL: dataUrl });
      window.userDataObj = Object.assign({}, window.userDataObj, { photoURL: dataUrl });
      const avatar = document.getElementById("profile-avatar");
      if (avatar) avatar.src = dataUrl;
      const headerIcon = document.querySelector("#user-icon-wrapper img");
      if (headerIcon) headerIcon.src = dataUrl;
      flashMsg(msg, "Profile picture updated.", false);
    } catch (err) {
      console.error("Avatar update failed:", err);
      flashMsg(msg, "Could not update your picture. Please try another image.", true);
    } finally {
      avatarInput.value = "";
    }
  });
}

// --- ADMIN DASHBOARD ---

let adminDashboardStarted = false;

function initAdminDashboard(db) {
  if (adminDashboardStarted) return;
  adminDashboardStarted = true;

  const ordersBox = document.getElementById("admin-orders");
  const usersBox = document.getElementById("admin-users");
  const reviewsBox = document.getElementById("admin-reviews");
  const statRevenue = document.getElementById("stat-total-revenue");
  const statOrders = document.getElementById("stat-total-orders");
  const statPending = document.getElementById("stat-pending-orders");
  const statUsers = document.getElementById("stat-total-users");

  const errorLine = (box, text) => {
    const u = auth.currentUser;
    const who = u
      ? `Signed in as ${u.email} - email verified: ${u.emailVerified ? "yes" : "NO (the rules need it, or the admin UID: ${u.uid})"}`
      : "Not signed in";
    if (box) box.innerHTML = `<p style="color:#c62828; font-weight:600;">${esc(text)}</p>` +
      `<p style="color: var(--brown-soft); font-size:.8rem; word-break:break-all;" data-i18n-skip>${esc(who.replace("${u.uid}", u ? u.uid : ""))}</p>`;
  };
  const emptyLine = (box, text) => {
    if (box) box.innerHTML = `<p style="color: var(--brown-soft); font-style: italic;">${esc(text)}</p>`;
  };

  let orderDocs = [];   // {id, data}
  let userDocs = [];

  const recomputeStats = () => {
    let revenue = 0, pending = 0;
    orderDocs.forEach((o) => {
      if (o.data.status === "Delivered") revenue += orderRevenue(o.data);
      if (o.data.status === "Processing") pending += 1;
    });
    if (statRevenue) statRevenue.textContent = `${Math.round(revenue * 100) / 100} DH`;
    if (statOrders) statOrders.textContent = String(orderDocs.length);
    if (statPending) statPending.textContent = String(pending);
    if (statUsers) statUsers.textContent = String(userDocs.length);
    // the Analytics tab draws its charts from these (admin-analytics.js)
    try {
      const snapshot = orderDocs.map((o) => ({ id: o.id, data: o.data, revenue: orderRevenue(o.data) }));
      window.__yyOrders = snapshot;
      window.dispatchEvent(new CustomEvent("yy:orders", { detail: snapshot }));
    } catch (e) { /* charts are optional */ }
  };

  const activeOrderFilter = () => {
    const btn = document.querySelector("[data-order-filter].active");
    return btn ? btn.getAttribute("data-order-filter") : "all";
  };

  // ---------- DAILY SUMMARY / CSV / PRINT ----------
  const TZ = "Africa/Casablanca";
  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
  const dayKey = (ts) => (ts && typeof ts.toDate === "function" ? dayFmt.format(ts.toDate()) : "");
  const timeOf = (ts) => (ts && typeof ts.toDate === "function"
    ? ts.toDate().toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) : "");
  const dateInput = document.getElementById("os-date");
  if (dateInput && !dateInput.value) dateInput.value = dayFmt.format(new Date());
  const selectedDay = () => (dateInput && dateInput.value) || dayFmt.format(new Date());
  const ordersOfDay = () => orderDocs.filter((o) => dayKey(o.data.createdAt) === selectedDay());
  const money = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);

  const bakeTotals = (list) => {
    const map = {};
    list.filter((o) => o.data.status !== "Cancelled").forEach((o) => {
      (Array.isArray(o.data.items) ? o.data.items : []).forEach((i) => {
        const name = String(i.name || "Item");
        map[name] = (map[name] || 0) + (Number(i.quantity) || 0);
      });
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  };

  const renderSummary = () => {
    const statsBox = document.getElementById("os-stats");
    const bakeBox = document.getElementById("os-bake");
    if (!statsBox || !bakeBox) return;
    const list = ordersOfDay();
    const count = (st) => list.filter((o) => (o.data.status || "Processing") === st).length;
    const deliveredOrders = list.filter((o) => o.data.status === "Delivered");
    const delivered = deliveredOrders.reduce((s, o) => s + orderRevenue(o.data), 0);
    const deliveryFees = deliveredOrders.reduce((s, o) => s + orderDelivery(o.data), 0);
    const expected = list.filter((o) => o.data.status !== "Cancelled" && o.data.status !== "Returned").reduce((s, o) => s + orderRevenue(o.data), 0);
    const stat = (value, label) => `<div class="os-stat"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
    statsBox.innerHTML =
      stat(list.length, "Orders") + stat(count("Processing"), "In progress") + stat(count("Delivered"), "Delivered") +
      stat(count("Returned"), "Returned") + stat(count("Cancelled"), "Cancelled") + stat(money(expected) + " DH", "Expected revenue (no delivery fees)") +
      stat(money(delivered) + " DH", "Revenue delivered (no delivery fees)") +
      stat(money(deliveryFees) + " DH", "Delivery fees (delivered)");
    const totals = bakeTotals(list);
    bakeBox.innerHTML = totals.length
      ? `<h4>To bake (${esc(selectedDay())})</h4><ul>${totals.map(([n, q]) => `<li><b>${esc(q)}x</b> ${esc(n)}</li>`).join("")}</ul>`
      : `<p style="color: var(--brown-soft); font-style: italic; margin:0;">No orders on ${esc(selectedDay())}.</p>`;
  };
  if (dateInput) dateInput.addEventListener("change", renderSummary);

  const csvCell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;      // stop spreadsheet formula injection
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const downloadCsv = (list, filename) => {
    const head = ["Order number", "Date", "Time", "Status", "Customer", "Email", "Phone", "Address", "Items", "Promo code", "Discount (DH)", "Subtotal (DH)", "Revenue without delivery (DH)", "Delivery fee (DH)", "Total paid by customer (DH)"];
    const rows = list.map(({ id, data }) => [
      orderNumber(id, data), dayKey(data.createdAt), timeOf(data.createdAt), statusLabel(data.status || "Processing"),
      data.customerName || "", data.userEmail || "", data.phone || "", data.address || "",
      (Array.isArray(data.items) ? data.items : []).map((i) => `${i.quantity}x ${i.name}`).join("; "),
      data.promoCode || "", money(data.discountAmount), money(data.subtotalAmount || data.originalPrice),
      money(orderRevenue(data)), money(orderDelivery(data)), money(data.totalAmount)
    ]);
    const text = "\ufeff" + [head].concat(rows).map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const slipHtml = ({ id, data }) => {
    const items = Array.isArray(data.items) ? data.items : [];
    const subtotal = Number(data.subtotalAmount || data.originalPrice) || items.reduce((s, i) => s + i.price * i.quantity, 0);
    const discount = Number(data.discountAmount) || 0;
    const total = Number(data.totalAmount) || 0;
    const delivery = Math.max(0, Math.round((total - (subtotal - discount)) * 100) / 100);
    return `
      <section class="slip">
        <div class="c b big">YOUYOU'S COOKIES</div>
        <div class="c small">Made with love · Settat</div>
        <hr>
        <div class="c num">#${esc(orderNumber(id, data))}</div>
        <div class="c small">${esc(dayKey(data.createdAt))} ${esc(timeOf(data.createdAt))}</div>
        <hr>
        <div><b>${esc(data.customerName || "Guest")}</b></div>
        <div>Tel: ${esc(data.phone || "-")}</div>
        <div>Address: ${esc(data.address || "-")}</div>
        <hr>
        ${items.map((i) => `<div class="row"><span>${esc(i.quantity)}x ${esc(i.name)}</span><span>${money(i.price * i.quantity)}</span></div>`).join("")}
        <hr>
        <div class="row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
        ${discount > 0 ? `<div class="row"><span>Promo ${esc(data.promoCode || "")}</span><span>-${money(discount)}</span></div>` : ""}
        ${delivery > 0 ? `<div class="row"><span>Delivery</span><span>${money(delivery)}</span></div>` : ""}
        <div class="row b big"><span>TO COLLECT</span><span>${money(total)} DH</span></div>
        <div class="c small">Cash on delivery</div>
        ${data.status === "Cancelled" ? '<div class="c b" style="margin-top:6px">*** CANCELLED ***</div>' : ""}
      </section>`;
  };
  const openPrint = (title, bodyHtml) => {
    const w = window.open("", "_blank", "width=460,height=720");
    if (!w) { alert("Please allow pop-ups for this site to print."); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      @page{size:80mm auto;margin:4mm}
      body{font-family:"Courier New",monospace;font-size:13px;width:72mm;margin:0 auto;color:#000}
      .slip{padding:6px 0;page-break-after:always}.slip:last-child{page-break-after:auto}
      .c{text-align:center}.b{font-weight:700}.big{font-size:16px}.small{font-size:11px}.num{font-size:26px;font-weight:700;letter-spacing:2px;text-align:center}
      hr{border:0;border-top:1px dashed #000;margin:7px 0}.row{display:flex;justify-content:space-between;gap:8px}
      .box{display:inline-block;width:11px;height:11px;border:1px solid #000;margin-right:6px}
    </style></head><body>${bodyHtml}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { try { w.print(); } catch (e) { /* user can print manually */ } }, 350);
  };

  const bindSummaryButtons = () => {
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
    on("os-csv-day", () => {
      const list = ordersOfDay();
      if (!list.length) return alert("No orders on this day.");
      downloadCsv(list, `youyou-orders-${selectedDay()}.csv`);
    });
    on("os-csv-all", () => {
      if (!orderDocs.length) return alert("No orders yet.");
      downloadCsv(orderDocs, `youyou-orders-all-${dayFmt.format(new Date())}.csv`);
    });
    on("os-print-slips", () => {
      const list = ordersOfDay().filter((o) => o.data.status !== "Cancelled").slice().reverse();
      if (!list.length) return alert("No orders to print for this day.");
      openPrint("Order slips " + selectedDay(), list.map(slipHtml).join(""));
    });
    on("os-print-bake", () => {
      const list = ordersOfDay();
      const totals = bakeTotals(list);
      if (!totals.length) return alert("Nothing to bake on this day.");
      const active = list.filter((o) => o.data.status !== "Cancelled").length;
      openPrint("Baking list " + selectedDay(), `
        <section class="slip">
          <div class="c b big">BAKING LIST</div>
          <div class="c small">${esc(selectedDay())} · ${active} order(s)</div>
          <hr>
          ${totals.map(([n, q]) => `<div class="row"><span><span class="box"></span>${esc(n)}</span><span class="b">${esc(q)}</span></div>`).join("")}
        </section>`);
    });
  };
  bindSummaryButtons();

  // ---------- NEWSLETTER (new flavors / items / coupons) ----------
  const newsEl = (id) => document.getElementById(id);
  const NEWS_LANGS = ["en", "fr", "ar"];
  let newsLang = "en";
  let unsubTokens = new Set();
  let promoByCode = {};

  const PRESETS = {
    flavor: {
      en: { subject: "A new flavor just landed ", title: "A new flavor is here!", body: "Hi {name},\n\nWe just baked something new: [FLAVOR NAME]. [One line about how it tastes.]\n\nBe the first to try it. Fresh batches are baked every day.", cta: "Order now" },
      fr: { subject: "Une nouvelle saveur vient d'arriver ", title: "Une nouvelle saveur est là !", body: "Bonjour {name},\n\nNous venons de cuire quelque chose de nouveau : [NOM DE LA SAVEUR]. [Une phrase sur le goût.]\n\nSoyez les premiers à la goûter. Des fournées fraîches sont cuites chaque jour.", cta: "Commander" },
      ar: { subject: "نكهة جديدة وصلت للتو ", title: "نكهة جديدة بين يديك!", body: "مرحباً {name}،\n\nخبزنا للتو شيئاً جديداً: [اسم النكهة]. [جملة عن المذاق.]\n\nكن أول من يجرّبها. نخبز دفعات طازجة كل يوم.", cta: "اطلب الآن" }
    },
    item: {
      en: { subject: "Something new on our menu", title: "New on the menu", body: "Hi {name},\n\nMeet our newest treat: [ITEM NAME]. [One line about it.]\n\nIt is on the menu now, baked fresh in small batches.", cta: "See the menu" },
      fr: { subject: "Du nouveau sur notre menu", title: "Nouveau au menu", body: "Bonjour {name},\n\nDécouvrez notre dernière gourmandise : [NOM DU PRODUIT]. [Une phrase à son sujet.]\n\nElle est au menu dès maintenant, cuite fraîche en petites fournées.", cta: "Voir le menu" },
      ar: { subject: "جديد في قائمتنا", title: "جديد في القائمة", body: "مرحباً {name}،\n\nتعرّف على أحدث حلوياتنا: [اسم المنتج]. [جملة عنه.]\n\nأصبحت الآن في القائمة، مخبوزة طازجة بكميات صغيرة.", cta: "شاهد القائمة" }
    },
    coupon: {
      en: { subject: "A little gift for you ", title: "Your coupon is here", body: "Hi {name},\n\nHere is a coupon just for you. Use the code below at checkout.\n\nIt is valid while it lasts, so don't wait too long!", cta: "Order now" },
      fr: { subject: "Un petit cadeau pour vous ", title: "Votre code promo est arrivé", body: "Bonjour {name},\n\nVoici un code promo rien que pour vous. Utilisez le code ci-dessous au moment de commander.\n\nIl est valable tant qu'il dure, ne tardez pas !", cta: "Commander" },
      ar: { subject: "هدية صغيرة لك ", title: "رمز الخصم وصل", body: "مرحباً {name}،\n\nإليك رمز خصم خاص بك. استعمل الرمز أدناه عند إتمام الطلب.\n\nصالح ما دام متاحاً، فلا تتأخر!", cta: "اطلب الآن" }
    }
  };

  // Everyone with an account gets the news, except people who opted out (profile switch or the Unsubscribe link).
  const onlyAccepted = () => Boolean((newsEl("news-only-accepted") || {}).checked);
  const baseEligible = ({ data }) => {
    if (!data.email) return false;
    if (data.newsOptOut === true) return false;
    if (data.marketingOptIn === false && data.marketingConsentAt) return false;   // ticked once, then unticked
    if (data.unsubToken && unsubTokens.has(data.unsubToken)) return false;
    return true;
  };
  const subscribers = () => userDocs
    .filter((u) => baseEligible(u) && (!onlyAccepted() || u.data.policyAcceptedAt))
    .map(({ id, data }) => ({
      id, email: String(data.email), name: String(data.username || ""),
      lang: NEWS_LANGS.includes(data.lang) ? data.lang : "en",
      token: /^[A-Za-z0-9]{20,64}$/.test(String(data.unsubToken || "")) ? String(data.unsubToken) : ""
    }));

  // Old accounts have no unsubscribe token yet: create one for each before sending (the unsubscribe link needs it).
  const ensureTokens = async (subs) => {
    const missing = subs.filter((s) => !s.token);
    for (let i = 0; i < missing.length; i += 400) {
      const b = writeBatch(db);
      missing.slice(i, i + 400).forEach((s) => { s.token = makeUnsubToken(); b.update(doc(db, "users", s.id), { unsubToken: s.token }); });
      await b.commit();
    }
    missing.forEach((s) => { const u = userDocs.find((x) => x.id === s.id); if (u) u.data.unsubToken = s.token; });
  };

  const renderAudience = () => {
    const box = newsEl("news-audience");
    if (!box) return;
    const subs = subscribers();
    const eligible = userDocs.filter(baseEligible);
    const accepted = eligible.filter((u) => u.data.policyAcceptedAt).length;
    const by = { en: 0, fr: 0, ar: 0 };
    subs.forEach((s) => { by[s.lang] += 1; });
    box.innerHTML =
      `<b>${subs.length}</b> account(s) will receive your email (of ${userDocs.length} registered accounts). ` +
      `Languages: EN ${by.en} · FR ${by.fr} · AR ${by.ar}.<br>` +
      `<span style="color: var(--brown-soft); font-size:.85rem;">${accepted} of the ${eligible.length} eligible accounts accepted the Privacy Policy, ${eligible.length - accepted} have not yet (they are asked at their next login). ` +
      `${userDocs.length - eligible.length} account(s) are left out: unsubscribed, opted out, or no email. A normal Gmail account can send about 500 emails per day.</span>` +
      (subs.length > 400 ? `<br><b style="color:#c62828;">More than 400 recipients: Gmail may stop sending after about 500 per day.</b>` : "") +
      (subs.length ? `<details><summary>Show recipients</summary><ul>${subs.map((s) => `<li>${esc(s.name || "—")} · ${esc(s.email)} · ${esc(s.lang.toUpperCase())}</li>`).join("")}</ul></details>` : "");
    const sendBtn = newsEl("news-send");
    if (sendBtn) sendBtn.disabled = subs.length === 0;
  };

  const couponTexts = (p) => {
    const v = p.value;
    const min = Number(p.minAmount) || 0;
    const until = p.expiresAt && p.expiresAt.toDate ? p.expiresAt.toDate() : null;
    const d = until ? until.toLocaleDateString("en-GB", { timeZone: TZ, day: "2-digit", month: "2-digit" }) : "";
    let en, fr, ar;
    if (p.type === "discount_percent") { en = `${v}% off your order`; fr = `${v} % de réduction`; ar = `خصم ${v}%`; }
    else if (p.type === "discount_fixed") { en = `${v} DH off your order`; fr = `${v} DH de réduction`; ar = `خصم ${v} درهم`; }
    else { en = `Free: ${v}`; fr = `Offert : ${v}`; ar = `هدية مجانية: ${v}`; }
    if (min > 0) { en += ` (orders from ${min} DH)`; fr += ` (dès ${min} DH)`; ar += ` (للطلبات من ${min} درهم)`; }
    if (d) { en += ` · until ${d}`; fr += ` · jusqu'au ${d}`; ar += ` · حتى ${d}`; }
    return { en, fr, ar };
  };

  const readLang = (l) => ({
    subject: (newsEl(`news-${l}-subject`) || {}).value || "",
    title: (newsEl(`news-${l}-title`) || {}).value || "",
    body: (newsEl(`news-${l}-body`) || {}).value || "",
    cta: (newsEl(`news-${l}-cta`) || {}).value || ""
  });
  const writeLang = (l, v) => {
    ["subject", "title", "body", "cta"].forEach((k) => {
      const el = newsEl(`news-${l}-${k}`);
      if (el && v && v[k] != null) el.value = v[k];
    });
  };
  const collectContent = () => { const c = {}; NEWS_LANGS.forEach((l) => { c[l] = readLang(l); }); return c; };
  const selectedCoupon = () => {
    const code = (newsEl("news-coupon") || {}).value;
    const p = code && promoByCode[code];
    return p ? { code: p.code, text: couponTexts(p) } : null;
  };

  const newsProgress = (html) => { const el = newsEl("news-progress"); if (el) el.innerHTML = html; };
  const newsErrorText = (err) => {
    if (err.status === 404) return "The email service is not on your website yet. Deploy the whole project (the api/send-campaign.js file).";
    if (err.code === "not_admin") return "The server does not recognise you as the admin. Log in again with the store account (or set ADMIN_UID in Vercel).";
    if (err.code === "no_key") return "Gmail is not set up: add GMAIL_APP_PASSWORD (and GMAIL_USER) in Vercel, then redeploy.";
    return "Could not send: " + (err.message || "unknown error");
  };

  // Sends in small batches so a long list never hits a time limit, with a live progress bar.
  const sendInBatches = async (recipients, content, coupon, ctaPath) => {
    const idToken = await auth.currentUser.getIdToken();
    let sent = 0, failed = 0;
    const failures = [];
    const total = recipients.length;
    const BATCH = 5;
    for (let i = 0; i < total; i += BATCH) {
      const chunk = recipients.slice(i, i + BATCH);
      newsProgress(`Sending... ${i} of ${total}<div class="bar"><i style="width:${Math.round((i / total) * 100)}%"></i></div>`);
      let res, data;
      try {
        res = await fetch("/api/send-campaign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken, recipients: chunk, content, coupon, ctaPath })
        });
        data = await res.json().catch(() => ({}));
      } catch (netErr) {
        const e = new Error("network problem"); e.status = 0; throw Object.assign(e, { partial: { sent, failed, failures } });
      }
      if (!res.ok) {
        const e = new Error(data.error || "HTTP " + res.status);
        e.status = res.status; e.code = data.code; e.partial = { sent, failed, failures };
        throw e;
      }
      sent += data.sent || 0;
      failed += data.failed || 0;
      (data.results || []).filter((r) => !r.ok).forEach((r) => failures.push(r.email));
    }
    newsProgress(`Done: ${sent} of ${total} sent.<div class="bar"><i style="width:100%"></i></div>`);
    return { sent, failed, failures };
  };

  const renderCampaigns = async () => {
    const box = newsEl("news-history");
    if (!box) return;
    try {
      const snap = await getDocs(collection(db, "campaigns"));
      const rows = snap.docs.map((d) => d.data())
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)).slice(0, 15);
      box.innerHTML = rows.length
        ? rows.map((c) => {
            const when = c.createdAt?.toDate ? c.createdAt.toDate().toLocaleString("en-GB", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }) : "";
            return `<div class="row"><strong>${esc(c.subject || "")}</strong><span>${esc(when)} · ${esc(c.type || "")}${c.coupon ? " · code " + esc(c.coupon) : ""} · sent ${esc(c.sent)}/${esc(c.total)}${c.failed ? " (" + esc(c.failed) + " failed)" : ""}</span></div>`;
          }).join("")
        : "Nothing sent yet.";
    } catch (e) {
      box.textContent = "History is not available yet (publish the new firestore.rules).";
    }
  };

  const initNewsletter = async () => {
    if (!newsEl("news-pane")) return;
    try { unsubTokens = new Set((await getDocs(collection(db, "unsubscribes"))).docs.map((d) => d.id)); }
    catch (e) { console.warn("Could not read unsubscribes (publish the new firestore.rules):", e); }
    renderAudience();
    try {
      const snap = await getDocs(collection(db, "promo_codes"));
      const sel = newsEl("news-coupon");
      snap.docs.map((d) => d.data()).filter((p) => p.active !== false && p.code && !(p.expiresAt?.toMillis && p.expiresAt.toMillis() < Date.now()))
        .forEach((p) => {
          promoByCode[p.code] = p;
          if (sel) { const o = document.createElement("option"); o.value = p.code; o.textContent = `${p.code} — ${couponTexts(p).en}`; sel.appendChild(o); }
        });
    } catch (e) { console.warn("Could not load promo codes for the newsletter:", e); }
    renderCampaigns();
  };

  const bindNewsletter = () => {
    if (!newsEl("news-pane")) return;
    document.querySelectorAll(".news-lang-btn").forEach((btn) => btn.addEventListener("click", () => {
      newsLang = btn.getAttribute("data-news-lang");
      document.querySelectorAll(".news-lang-btn").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".news-lang-pane").forEach((p) => p.classList.toggle("active", p.getAttribute("data-news-pane") === newsLang));
    }));
    const onlyBox = newsEl("news-only-accepted");
    if (onlyBox) onlyBox.addEventListener("change", renderAudience);
    const typeSel = newsEl("news-type");
    const applyPreset = () => {
      const p = PRESETS[typeSel.value];
      if (!p) return;
      NEWS_LANGS.forEach((l) => writeLang(l, p[l]));
    };
    if (typeSel) { typeSel.addEventListener("change", applyPreset); applyPreset(); }

    const validate = (content) => {
      const en = content.en;
      if (!en.subject.trim() || !en.title.trim() || !en.body.trim()) {
        newsProgress('<span class="err">Please fill in the English subject, title and message.</span>');
        return false;
      }
      if (/\[[A-Z][A-Z ]+\]/.test(en.body) || /\[[A-Z][A-Z ]+\]/.test(en.title)) {
        newsProgress('<span class="err">Replace the [PLACEHOLDERS] in the English message (like [FLAVOR NAME]) before sending.</span>');
        return false;
      }
      return true;
    };

    const testBtn = newsEl("news-test");
    if (testBtn) testBtn.addEventListener("click", async () => {
      const content = collectContent();
      if (!validate(content)) return;
      const me = auth.currentUser;
      if (!me || !me.email) { newsProgress('<span class="err">Log in again.</span>'); return; }
      testBtn.disabled = true;
      try {
        const r = await sendInBatches([{ email: me.email, name: me.displayName || "Admin", lang: newsLang, token: makeUnsubToken() }],
          content, selectedCoupon(), newsEl("news-cta-path").value);
        newsProgress(r.sent ? `Test sent to ${esc(me.email)} (${newsLang.toUpperCase()} version). Check your inbox and spam folder.` : '<span class="err">The test email could not be sent.</span>');
      } catch (err) { newsProgress(`<span class="err">${esc(newsErrorText(err))}</span>`); }
      finally { testBtn.disabled = false; }
    });

    const sendBtn = newsEl("news-send");
    if (sendBtn) sendBtn.addEventListener("click", async () => {
      const content = collectContent();
      if (!validate(content)) return;
      const subs = subscribers();
      if (!subs.length) { newsProgress('<span class="err">There is nobody to send to yet.</span>'); return; }
      const ok = await askConfirm({
        title: "Send this newsletter?",
        message: `"${content.en.subject}" will be emailed to ${subs.length} account(s). You cannot undo this. Tip: send a test to yourself first.`,
        confirmText: "Send now", cancelText: "Cancel"
      });
      if (!ok) return;
      sendBtn.disabled = true;
      const coupon = selectedCoupon();
      let result = { sent: 0, failed: 0, failures: [] };
      try {
        await ensureTokens(subs);
        result = await sendInBatches(subs.map(({ email, name, lang, token }) => ({ email, name, lang, token })),
          content, coupon, newsEl("news-cta-path").value);
        newsProgress(`Done: <b>${result.sent}</b> of ${subs.length} sent.` +
          (result.failed ? ` <span class="err">${result.failed} failed: ${esc(result.failures.slice(0, 8).join(", "))}${result.failures.length > 8 ? "…" : ""}</span>` : "") +
          '<div class="bar"><i style="width:100%"></i></div>');
      } catch (err) {
        result = err.partial || result;
        newsProgress(`<span class="err">${esc(newsErrorText(err))}</span> (${result.sent} sent before it stopped)`);
      }
      if (result.sent || result.failed) {
        try {
          await addDoc(collection(db, "campaigns"), {
            subject: content.en.subject, type: (typeSel && typeSel.value) || "custom", coupon: coupon ? coupon.code : "",
            total: subs.length, sent: result.sent, failed: result.failed,
            by: (auth.currentUser && auth.currentUser.email) || "", createdAt: serverTimestamp()
          });
          renderCampaigns();
        } catch (e) { console.warn("Could not save the campaign history:", e); }
      }
      sendBtn.disabled = false;
      renderAudience();
    });
  };
  bindNewsletter();

  // ---------- BLACKLIST ----------
  const BL_REASONS = ["Refused the delivery", "Returned the order", "Fake order / wrong address", "Did not answer the phone", "Other"];
  let blacklist = [];            // [{id, data}]
  let blSet = new Set();         // document ids: p_<9 digits>, e_<email>, u_<uid>
  const isBlockedOrder = (data) => {
    const pk = phoneKeyOf(data.phone);
    return Boolean(
      (pk && blSet.has("p_" + pk)) ||
      (data.userEmail && data.userEmail !== "Guest" && blSet.has("e_" + String(data.userEmail).toLowerCase())) ||
      (data.userId && data.userId !== "guest" && blSet.has("u_" + data.userId))
    );
  };
  const orderStatsFor = (b) => {
    const k = b.id, t = (b.data || {}).type;
    const mine = orderDocs.filter(({ data }) =>
      t === "phone" ? "p_" + phoneKeyOf(data.phone) === k
        : t === "email" ? "e_" + String(data.userEmail || "").toLowerCase() === k
        : "u_" + data.userId === k);
    const c = (st) => mine.filter((o) => (o.data.status || "Processing") === st).length;
    return `${mine.length} order(s): ${c("Delivered")} delivered · ${c("Returned")} returned · ${c("Cancelled")} cancelled`;
  };

  const makeBlock = ({ type, value, reason, note, name }) => {
    value = String(value || "").trim();
    let key, shown;
    if (type === "phone") {
      const pk = phoneKeyOf(value);
      if (!pk) throw new Error("Enter a phone number with at least 9 digits.");
      key = "p_" + pk; shown = value;
    } else if (type === "email") {
      const e = value.toLowerCase();
      if (!/^[^\s@<>"'\/]+@[^\s@<>"'\/]+\.[^\s@<>"'\/]{2,}$/.test(e)) throw new Error("Enter a valid email address.");
      key = "e_" + e; shown = e;
    } else {
      if (!/^[A-Za-z0-9]{20,40}$/.test(value)) throw new Error("An account ID is about 28 letters and digits (use the Block button on an order instead).");
      key = "u_" + value; shown = value;
    }
    return {
      key,
      data: {
        type, value: shown, key, reason: BL_REASONS.includes(reason) ? reason : "Other",
        note: String(note || "").slice(0, 200), name: String(name || "").slice(0, 80),
        createdAt: serverTimestamp(), by: (auth.currentUser && auth.currentUser.email) || ""
      }
    };
  };
  const saveBlocks = async (items) => {
    const b = writeBatch(db);
    items.forEach(({ key, data }) => b.set(doc(db, "blacklist", key), data));
    await b.commit();
    await loadBlacklist();
  };

  const blMsg = (html) => { const el = document.getElementById("bl-msg"); if (el) el.innerHTML = html; };
  const renderBlacklist = () => {
    const box = document.getElementById("bl-list");
    if (!box) return;
    const q = ((document.getElementById("bl-search") || {}).value || "").trim().toLowerCase();
    const rows = blacklist
      .filter(({ data }) => !q || [data.value, data.name, data.reason, data.note, data.type].join(" ").toLowerCase().includes(q))
      .sort((a, b) => (b.data.createdAt?.toMillis?.() || 0) - (a.data.createdAt?.toMillis?.() || 0));
    const cnt = document.getElementById("bl-count");
    if (cnt) cnt.textContent = `${blacklist.length} blocked`;
    box.innerHTML = rows.length
      ? rows.map((b) => {
          const d = b.data;
          const when = d.createdAt?.toDate ? d.createdAt.toDate().toLocaleDateString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" }) : "";
          return `<div class="bl-item">
            <div><span class="bl-type">${esc(d.type)}</span><b>${esc(d.value)}</b>${d.name ? " · " + esc(d.name) : ""}
              <div class="meta">${esc(d.reason || "")}${d.note ? " — " + esc(d.note) : ""}<br>${esc(when)} · ${esc(orderStatsFor(b))}</div></div>
            <button type="button" class="bl-remove" data-key="${esc(b.id)}">Remove</button>
          </div>`;
        }).join("")
      : `<p style="color: var(--brown-soft); font-style: italic; margin:0;">${blacklist.length ? "No match." : "Nobody is blocked."}</p>`;
  };
  const loadBlacklist = async () => {
    try {
      const snap = await getDocs(collection(db, "blacklist"));
      blacklist = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      blSet = new Set(blacklist.map((b) => b.id));
    } catch (e) {
      console.warn("Could not read the blacklist (publish the new firestore.rules):", e);
      const box = document.getElementById("bl-list");
      if (box) box.textContent = "The blacklist is not available yet. Publish the new firestore.rules in Firebase.";
      return;
    }
    renderBlacklist();
    renderOrders();
  };

  // Small dialog: choose what to block for this order's customer, and why.
  const openBlockDialog = (entry, presetReason) => new Promise((resolve) => {
    const d = entry.data;
    const pk = phoneKeyOf(d.phone);
    const hasEmail = d.userEmail && d.userEmail !== "Guest";
    const hasAccount = d.userId && d.userId !== "guest";
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText = "position:fixed; inset:0; z-index:5000; display:grid; place-items:center; padding:16px; background:rgba(0,0,0,.6); backdrop-filter:blur(4px);";
    const row = (id, label, checked, disabled) => `<label style="display:flex; gap:10px; align-items:flex-start; margin:8px 0; font-weight:600; cursor:${disabled ? "not-allowed" : "pointer"}; opacity:${disabled ? ".5" : "1"};"><input type="checkbox" id="${id}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""} style="margin-top:4px;"><span>${label}</span></label>`;
    overlay.innerHTML = `<div style="background:var(--cream-light,#fff); color:var(--brown,#333); width:100%; max-width:440px; padding:24px; border-radius:16px; box-shadow:0 20px 40px rgba(0,0,0,.3);">
      <h3 style="margin:0 0 6px; font-size:1.3rem;">Block this customer?</h3>
      <p style="margin:0 0 12px; font-size:.9rem; opacity:.85;">${esc(d.customerName || "Guest")} · order #${esc(orderNumber(entry.id, d))}. They will not be able to place new orders with what you tick below.</p>
      ${row("bd-phone", "Phone: " + esc(d.phone || "—"), Boolean(pk), !pk)}
      ${row("bd-account", "Account (logged-in orders)", Boolean(hasAccount), !hasAccount)}
      ${row("bd-email", "Email: " + esc(hasEmail ? d.userEmail : "guest order, no email"), false, !hasEmail)}
      <label style="display:block; margin-top:12px; font-weight:700; font-size:.88rem;">Reason
        <select id="bd-reason" style="display:block; width:100%; box-sizing:border-box; margin-top:5px; padding:10px; border-radius:10px; border:1px solid rgba(127,127,127,.4); font-family:inherit;">${BL_REASONS.map((r) => `<option ${r === presetReason ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label>
      <label style="display:block; margin-top:10px; font-weight:700; font-size:.88rem;">Note (optional)
        <input id="bd-note" type="text" maxlength="200" value="${esc("Order #" + orderNumber(entry.id, d))}" style="display:block; width:100%; box-sizing:border-box; margin-top:5px; padding:10px; border-radius:10px; border:1px solid rgba(127,127,127,.4); font-family:inherit;"></label>
      <div id="bd-err" style="color:#c62828; font-weight:600; font-size:.85rem; min-height:1.2em; margin-top:8px;"></div>
      <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:10px; flex-wrap:wrap;">
        <button type="button" id="bd-cancel" style="padding:10px 18px; border-radius:10px; border:1px solid rgba(127,127,127,.5); background:transparent; font-weight:700; cursor:pointer; font-family:inherit; color:inherit;">Not now</button>
        <button type="button" id="bd-ok" style="padding:10px 18px; border-radius:10px; border:0; background:#d9534f; color:#fff; font-weight:800; cursor:pointer; font-family:inherit;">Block</button>
      </div></div>`;
    document.body.appendChild(overlay);
    const close = (v) => { overlay.remove(); resolve(v); };
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(false); });
    overlay.querySelector("#bd-cancel").addEventListener("click", () => close(false));
    overlay.querySelector("#bd-ok").addEventListener("click", async () => {
      const reason = overlay.querySelector("#bd-reason").value;
      const note = overlay.querySelector("#bd-note").value;
      const items = [];
      try {
        if (overlay.querySelector("#bd-phone").checked) items.push(makeBlock({ type: "phone", value: d.phone, reason, note, name: d.customerName }));
        if (overlay.querySelector("#bd-account").checked) items.push(makeBlock({ type: "account", value: d.userId, reason, note, name: d.customerName }));
        if (overlay.querySelector("#bd-email").checked) items.push(makeBlock({ type: "email", value: d.userEmail, reason, note, name: d.customerName }));
        if (!items.length) { overlay.querySelector("#bd-err").textContent = "Tick at least one thing to block."; return; }
        overlay.querySelector("#bd-ok").disabled = true;
        await saveBlocks(items);
        close(true);
      } catch (err) {
        overlay.querySelector("#bd-ok").disabled = false;
        overlay.querySelector("#bd-err").textContent = err.message || "Could not save. Publish the new firestore.rules and try again.";
      }
    });
  });

  const bindBlacklist = () => {
    const add = document.getElementById("bl-add-btn");
    if (add) add.addEventListener("click", async () => {
      try {
        const item = makeBlock({
          type: document.getElementById("bl-type").value, value: document.getElementById("bl-value").value,
          reason: document.getElementById("bl-reason").value, note: document.getElementById("bl-note").value, name: ""
        });
        add.disabled = true;
        await saveBlocks([item]);
        document.getElementById("bl-value").value = "";
        document.getElementById("bl-note").value = "";
        blMsg("Added to the blacklist.");
      } catch (err) {
        blMsg(`<span class="err">${esc(err.message || "Could not save. Publish the new firestore.rules.")}</span>`);
      } finally { add.disabled = false; }
    });
    const search = document.getElementById("bl-search");
    if (search) search.addEventListener("input", renderBlacklist);
    const list = document.getElementById("bl-list");
    if (list) list.addEventListener("click", async (e) => {
      const btn = e.target.closest(".bl-remove");
      if (!btn) return;
      const key = btn.getAttribute("data-key");
      const entry = blacklist.find((b) => b.id === key);
      const ok = await askConfirm({
        title: "Remove from the blacklist?",
        message: `${entry ? entry.data.value : key} will be able to order again.`,
        confirmText: "Remove", cancelText: "Keep blocked", danger: true
      });
      if (!ok) return;
      try { await deleteDoc(doc(db, "blacklist", key)); await loadBlacklist(); blMsg("Removed."); }
      catch (err) { blMsg('<span class="err">Could not remove. Check your connection.</span>'); }
    });
  };
  bindBlacklist();

  // ---------- ORDERS ----------
  const renderOrders = () => {
    renderSummary();
    if (!ordersBox) return;
    if (!orderDocs.length) { emptyLine(ordersBox, "No orders yet."); return; }

    const filter = activeOrderFilter();
    ordersBox.innerHTML = orderDocs.map(({ id, data }) => {
      const status = data.status || "Processing";
      const cls = status === "Delivered" ? "is-delivered" : status === "Cancelled" ? "is-cancelled" : status === "Returned" ? "is-returned" : "is-pending";
      const blocked = isBlockedOrder(data);
      const pkey = phoneKeyOf(data.phone);
      const returnedBefore = pkey ? orderDocs.filter((o) => o.id !== id && o.data.status === "Returned" && phoneKeyOf(o.data.phone) === pkey).length : 0;
      const items = Array.isArray(data.items)
        ? data.items.map((i) => `${esc(i.quantity)}x ${esc(i.name)}`).join("<br>")
        : "—";
      const phoneDigits = normalizePhone(data.phone);
      const phoneHtml = data.phone
        ? `<a class="btn-whatsapp-sm" href="https://wa.me/${esc(phoneDigits)}" target="_blank" rel="noopener">WhatsApp ${esc(data.phone)}</a>`
        : "<em>No phone</em>";
      const discount = Number(data.discountAmount) || 0;
      const promoLine = data.promoCode
        ? `<div style="font-size:.85rem; color:#57a05f; font-weight:600;">Promo ${esc(data.promoCode)} (-${discount.toFixed(2)} DH)</div>`
        : "";
      const total = Number(data.totalAmount) || 0;
      const statusBtn = (value, color) => {
        const active = status === value;
        return `<button type="button" class="admin-status-btn" data-set-status="${value}" data-id="${esc(id)}" ${active ? 'disabled aria-pressed="true"' : 'aria-pressed="false"'}
          style="padding:7px 13px; border-radius:8px; font-size:.82rem; font-weight:700; font-family:inherit; border:1px solid ${color};
                 cursor:${active ? "default" : "pointer"}; background:${active ? color : "transparent"}; color:${active ? "#fff" : color};">${esc(STATUS_LABELS[value])}</button>`;
      };
      return `
        <div class="admin-order-card ${cls}" data-id="${esc(id)}" data-status="${esc(status)}" style="${filter === "all" || filter === status ? "" : "display:none;"}">
          <div class="admin-order-header">
            <div>
              <strong>Order #${esc(orderNumber(id, data))}</strong>
              <div style="font-size:.8rem; color: var(--brown-soft);">${esc(data.date || "")}</div>
            </div>
            <span class="status-pill-badge ${status === "Delivered" ? "delivered" : status === "Cancelled" ? "cancelled" : status === "Returned" ? "returned" : "processing"}">${esc(statusLabel(status))}</span>
          </div>
          <div style="margin-bottom:8px;"><strong>${esc(data.customerName || "Guest")}</strong>
            <span style="color: var(--brown-soft); font-size:.85rem;"> · ${esc(data.userEmail || "Guest")}</span>${returnedBefore > 0 ? `<span class="admin-warn-chip">${returnedBefore} returned before</span>` : ""}</div>
          <div style="margin-bottom:8px;">${phoneHtml}</div>
          <div style="margin-bottom:8px; font-size:.9rem;">${esc(data.address || "—")}</div>
          <div style="margin-bottom:10px; font-size:.9rem; color: var(--brown-soft);">${items}</div>
          ${promoLine}
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-top:8px;">
            <strong style="color: var(--caramel); font-size:1.1rem;">${total.toFixed(2)} DH</strong>
            <button type="button" class="admin-slip-btn" data-id="${esc(id)}" title="Print order slip">Slip</button>
            ${blocked ? '<span class="admin-blocked-badge">Blocked</span>' : `<button type="button" class="admin-block-btn" data-id="${esc(id)}" title="Stop this customer from ordering again">Block</button>`}
            <div class="admin-status-group" role="group" aria-label="Order status" style="display:flex; gap:6px; flex-wrap:wrap;">
              ${statusBtn("Processing", "#f0ad4e")}
              ${statusBtn("Delivered", "#57a05f")}
              ${statusBtn("Returned", "#f0883e")}
              ${statusBtn("Cancelled", "#d9534f")}
            </div>
          </div>
        </div>`;
    }).join("");
  };

  if (ordersBox) {
    ordersBox.addEventListener("click", async (e) => {
      const slipBtn = e.target.closest(".admin-slip-btn");
      if (slipBtn) {
        const entry0 = orderDocs.find((o) => o.id === slipBtn.getAttribute("data-id"));
        if (entry0) openPrint("Order " + orderNumber(entry0.id, entry0.data), slipHtml(entry0));
        return;
      }
      const blockBtn = e.target.closest(".admin-block-btn");
      if (blockBtn) {
        const entryB = orderDocs.find((o) => o.id === blockBtn.getAttribute("data-id"));
        if (entryB) await openBlockDialog(entryB, "Refused the delivery");
        return;
      }
      const btn = e.target.closest(".admin-status-btn");
      if (!btn || btn.disabled) return;
      const id = btn.getAttribute("data-id");
      const next = btn.getAttribute("data-set-status");
      const entry = orderDocs.find((o) => o.id === id);
      if (!entry || !STATUS_LABELS[next] || entry.data.status === next) return;

      if (next === "Cancelled") {
        const sure = await askConfirm({
          title: "Cancel this order?",
          message: `Order #${orderNumber(id, entry.data)} for ${entry.data.customerName || "this customer"} will be marked as Cancelled and won't count as revenue. You can switch it back to In Progress later.`,
          confirmText: "Yes, cancel order",
          cancelText: "Keep order",
          danger: true
        });
        if (!sure) return;
      }

      if (next === "Returned") {
        const sure = await askConfirm({
          title: "Mark as returned?",
          message: `Order #${orderNumber(id, entry.data)} was refused or sent back by ${entry.data.customerName || "the customer"}. It will not count as revenue. Next you can block this customer.`,
          confirmText: "Yes, returned",
          cancelText: "Keep status",
          danger: true
        });
        if (!sure) return;
      }

      const group = btn.closest(".admin-status-group");
      if (group) group.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        const statusBatch = writeBatch(db);
        statusBatch.update(doc(db, "orders", id), { status: next });
        addTrackingUpdate(statusBatch, entry.data, next);
        await statusBatch.commit();
        entry.data.status = next;
        recomputeStats();
        renderOrders();
        renderUsers();
        if (next === "Returned" && !isBlockedOrder(entry.data)) {
          await openBlockDialog(entry, "Returned the order");
        }
      } catch (err) {
        console.error("Status update failed:", err);
        alert("Could not update the order status. Check Firestore rules and your connection.");
        renderOrders();
      }
    });
  }

  document.querySelectorAll("[data-order-filter]").forEach((btn) => {
    btn.addEventListener("click", () => setTimeout(renderOrders, 0));
  });

  // ---------- USERS ----------
  const avatarFor = (data) =>
    (data && data.photoURL) ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent((data && (data.username || data.email)) || "User")}&background=c1771e&color=fff&size=128`;
  const renderUsers = () => {
    if (!usersBox) return;
    if (!userDocs.length) { emptyLine(usersBox, "No registered users yet."); return; }
    const spentByUser = {};     // what the customer paid (used for the loyalty rank, same as on their profile)
    const revenueByUser = {};   // revenue without delivery fees
    const countByUser = {};
    orderDocs.forEach(({ data }) => {
      if (!data.userId || data.userId === "guest") return;
      countByUser[data.userId] = (countByUser[data.userId] || 0) + 1;
      if (data.status === "Delivered") {
        spentByUser[data.userId] = (spentByUser[data.userId] || 0) + (Number(data.totalAmount) || 0);
        revenueByUser[data.userId] = (revenueByUser[data.userId] || 0) + orderRevenue(data);
      }
    });
    usersBox.innerHTML = userDocs.map(({ id, data }) => {
      const spent = spentByUser[id] || 0;
      const rank = getCookieRank(spent);
      return `
        <div class="admin-order-card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:14px; min-width:0;">
            <img class="admin-user-avatar" src="${esc(avatarFor(data))}" alt="" loading="lazy" width="52" height="52"
                 style="width:52px; height:52px; border-radius:50%; object-fit:cover; flex:none; border:2px solid rgba(193,119,30,.35); background:#f4e6d4;"
                 onerror="this.onerror=null; this.src='assets/images/logo.webp'">
            <div style="min-width:0;">
              <strong>${esc(data.username || "—")}</strong>
              <div style="font-size:.85rem; color: var(--brown-soft); word-break:break-all;">${esc(data.email || "")}${data.phone ? " · " + esc(data.phone) : ""}</div>
              <div style="font-size:.8rem; color: var(--brown-soft);">${countByUser[id] || 0} order(s) · ${Math.round((revenueByUser[id] || 0) * 100) / 100} DH delivered (no delivery fees)</div>
            </div>
          </div>
          <span class="status-pill-badge" style="background:${rank.bg}; color:${rank.color}; border:1px solid ${rank.color}40; display:inline-flex; gap:6px; align-items:center;">${rank.icon} ${esc(rank.name)}</span>
        </div>`;
    }).join("");
  };

  // ---------- REVIEWS ----------
  let reviewDocs = [];
  let reviewFilter = "all";

  const renderReviews = () => {
    if (!reviewsBox) return;
    const list = reviewDocs.filter((r) => reviewFilter === "all" || r.data.status === reviewFilter);
    if (!list.length) { emptyLine(reviewsBox, "No reviews in this view."); return; }
    reviewsBox.innerHTML = list.map(({ id, data }) => {
      const rating = Math.max(1, Math.min(5, Number(data.rating) || 5));
      const status = data.status || "pending";
      const color = status === "approved" ? "#57a05f" : status === "rejected" ? "#d9534f" : "#f0ad4e";
      return `
        <div class="admin-order-card" style="border-left:5px solid ${color};">
          <div class="admin-order-header">
            <div><strong>${esc(data.name || "Anonymous")}</strong>
              <span style="color:#d49a00; margin-left:8px;">${"★".repeat(rating)}${"☆".repeat(5 - rating)}</span></div>
            <span style="font-weight:700; text-transform:capitalize; color:${color};">${esc(status)}</span>
          </div>
          <p style="margin:0 0 12px;">“${esc(data.text || "")}”</p>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${status !== "approved" ? `<button class="btn-promo-action btn-toggle-promo" data-review-action="approved" data-id="${esc(id)}">Approve</button>` : ""}
            ${status !== "rejected" ? `<button class="btn-promo-action btn-toggle-promo" data-review-action="rejected" data-id="${esc(id)}">Reject</button>` : ""}
            <button class="btn-promo-action btn-delete-promo" data-review-action="delete" data-id="${esc(id)}">Delete</button>
          </div>
        </div>`;
    }).join("");
  };

  document.querySelectorAll(".filter-btn-review").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn-review").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      reviewFilter = btn.getAttribute("data-filter") || "all";
      renderReviews();
    });
  });

  if (reviewsBox) {
    reviewsBox.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-review-action]");
      if (!btn) return;
      const id = btn.getAttribute("data-id");
      const action = btn.getAttribute("data-review-action");
      if (action === "delete" && !confirm("Permanently delete this review?")) return;
      btn.disabled = true;
      try {
        if (action === "delete") {
          await deleteDoc(doc(db, "reviews", id));
          reviewDocs = reviewDocs.filter((r) => r.id !== id);
        } else {
          await updateDoc(doc(db, "reviews", id), { status: action });
          const r = reviewDocs.find((x) => x.id === id);
          if (r) r.data.status = action;
        }
        renderReviews();
      } catch (err) {
        console.error("Review action failed:", err);
        alert("Could not update this review. Check Firestore rules.");
        btn.disabled = false;
      }
    });
  }

  // ---------- MENU MANAGER (menu_items in the database; only the admin can write) ----------
  const menuEl = (id) => document.getElementById(id);
  let menuRows = [];          // [{id, data}] sorted
  let menuLocked = false;

  const menuSay = (msg, bad) => {
    const f = menuEl("menu-feedback");
    if (!f) return;
    f.textContent = msg || "";
    f.style.color = bad ? "#b3261e" : "#2e7d32";
  };

  const menuSlug = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";
  const menuImgOk = (v) => /^(assets\/images\/[A-Za-z0-9._-]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+)$/.test(String(v || ""));

  const menuReadLock = async () => {
    try { menuLocked = (await getDoc(doc(db, "settings", "menu_lock"))).exists(); }
    catch (e) { menuLocked = false; console.warn("Could not read the menu lock (publish the new firestore.rules):", e); }
    const st = menuEl("menu-lock-state");
    const tg = menuEl("menu-lock-toggle");
    if (st) st.textContent = menuLocked ? "Price lock is ON - the database refuses orders that do not match this menu." : "Price lock is OFF - orders are not checked against this menu.";
    if (tg) { tg.style.display = menuRows.length ? "" : "none"; tg.textContent = menuLocked ? "Turn lock OFF" : "Turn lock ON"; }
  };

  // Resizes the uploaded photo. Pictures WITH transparency (cut-out cookies) stay transparent:
  // they are saved as WebP (or PNG on browsers that cannot write WebP). JPEG has no transparency (it turns black).
  const menuResize = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const LIMIT = 150000; // characters (the database rule allows up to 200000)
      let max = 600, q = 0.8, out = "", hasAlpha = null;
      for (let i = 0; i < 10; i++) {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        if (hasAlpha === null) {
          hasAlpha = false;
          try {
            const d = ctx.getImageData(0, 0, c.width, c.height).data;
            for (let p = 3; p < d.length; p += 4) { if (d[p] < 250) { hasAlpha = true; break; } }
          } catch (e) { hasAlpha = /png|webp|gif|svg/i.test(file.type || ""); }
        }
        if (hasAlpha) {
          out = c.toDataURL("image/webp", q);
          if (out.indexOf("data:image/webp") !== 0) out = c.toDataURL("image/png"); // Safari: no WebP encoder
        } else {
          out = c.toDataURL("image/jpeg", q);
        }
        if (out.length <= LIMIT) return resolve(out);
        max = Math.round(max * 0.82); q = Math.max(0.5, q - 0.07);
      }
      reject(new Error("Photo too large"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Not an image")); };
    img.src = url;
  });

  const menuRender = () => {
    const box = menuEl("menu-admin-list");
    if (!box) return;
    const imp = menuEl("menu-import");
    if (imp) imp.style.display = menuRows.length ? "none" : "";
    if (!menuRows.length) { box.innerHTML = '<p class="news-hint">The menu in the database is empty. Press <b>Import current menu</b> to copy the 13 items your website has today (then edit them freely).</p>'; return; }
    const visible = menuRows.filter((r) => !isBoxId(r.id));
    box.innerHTML = visible.map(({ id, data: m }, i) => {
      const img = menuImgOk(m.image) ? m.image : "";
      return `<div class="admin-promo-item${m.available === false ? " disabled" : ""}" data-menu-row="${esc(id)}" style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
        ${img ? `<img src="${esc(img)}" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:10px;">` : ""}
        <div style="flex:1; min-width:160px;"><strong>${esc(m.name)}</strong> <span style="opacity:.75;">· ${esc(m.price)} DH · ${m.category === "boxes" ? "box" : m.category === "brownies" ? "brownie" : "cookie"}${m.badge ? " · " + esc(m.badge) : ""}</span>
          <div style="font-size:.85rem; opacity:.7;">${esc(m.desc || "")}</div>
          ${menuHasTags(m) ? `<div class="admin-tags">${m.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}</div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="filter-btn" data-menu-act="up" data-id="${esc(id)}" ${i === 0 ? "disabled" : ""} aria-label="Move up">▲</button>
          <button type="button" class="filter-btn" data-menu-act="down" data-id="${esc(id)}" ${i === visible.length - 1 ? "disabled" : ""} aria-label="Move down">▼</button>
          <button type="button" class="filter-btn" data-menu-act="toggle" data-id="${esc(id)}">${m.available === false ? "Mark available" : "Mark sold out"}</button>
          <button type="button" class="filter-btn" data-menu-act="edit" data-id="${esc(id)}">Edit</button>
          <button type="button" class="filter-btn" data-menu-act="delete" data-id="${esc(id)}" style="color:#b3261e;">Remove</button>
        </div></div>`;
    }).join("");
  };

  const menuLoad = async () => {
    try {
      const snap = await getDocs(collection(db, "menu_items"));
      menuRows = snap.docs.map((d) => ({ id: d.id, data: d.data() }))
        .sort((a, b) => (Number(a.data.sortOrder) || 0) - (Number(b.data.sortOrder) || 0) || String(a.data.name).localeCompare(String(b.data.name)));
    } catch (e) {
      console.error("Menu load failed:", e);
      const box = menuEl("menu-admin-list");
      if (box) box.textContent = "Could not load the menu. Publish the new firestore.rules first.";
      return;
    }
    await menuReadLock();
    menuRender();
    menuTagsRender();
    menuTagsFillBtn();
    menuBoxesBtn();
    await boxSyncBounds();
    boxPanel();
    featPanel();
  };

  // ---- tags: customers sort the menu with them ----
  const TAG_SUGGEST = ["chocolate", "classic", "new", "caramel", "nutty", "fruity", "monthly special", "best seller", "limited", "box", "party"];
  let menuTagList = [];
  const menuNormTag = (v) => String(v || "").replace(/[,<>"&]/g, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 20);
  const menuSuggestedFor = (id) => { const d = (window.YYMenuDefaults || []).find((x) => x.id === id); return d && Array.isArray(d.tags) ? d.tags : []; };
  const menuHasTags = (m) => Array.isArray(m.tags) && m.tags.length > 0;

  const menuTagsRender = () => {
    const chips = menuEl("menu-tags-chips"), sug = menuEl("menu-tags-suggest");
    if (!chips || !sug) return;
    chips.innerHTML = menuTagList.map((t) => `<span class="tagpick-chip">${esc(t)}<button type="button" data-tag-del="${esc(t)}" aria-label="Remove ${esc(t)}">×</button></span>`).join("");
    const used = [];
    menuRows.forEach((r) => (Array.isArray(r.data.tags) ? r.data.tags : []).forEach((t) => { if (used.indexOf(t) < 0) used.push(t); }));
    const all = TAG_SUGGEST.concat(used.filter((t) => TAG_SUGGEST.indexOf(t) < 0)).filter((t) => menuTagList.indexOf(t) < 0);
    sug.innerHTML = all.length ? "Quick add: " + all.map((t) => `<button type="button" class="tagpick-sug" data-tag-add="${esc(t)}">+ ${esc(t)}</button>`).join("") : "";
  };

  const menuTagAdd = (raw) => {
    const t = menuNormTag(raw);
    if (!t) return false;
    if (menuTagList.indexOf(t) >= 0) return true;
    if (menuTagList.length >= 8) { menuSay("Up to 8 tags per item.", true); return false; }
    menuTagList.push(t);
    menuTagsRender();
    return true;
  };

  // ---- Build-a-Box sizes (build-box-5 / 9 / 12) are ordinary menu items, so the price lock covers them ----
  const menuBoxesMissing = () => (window.YYMenuDefaults || []).filter((d) => /^build-box-\d+$/.test(d.id) && !menuRows.some((r) => r.id === d.id));
  const menuBoxesBtn = () => {
    const b = menuEl("menu-boxes-add");
    if (!b) return;
    const n = menuRows.length ? menuBoxesMissing().length : 0;   // an empty menu gets them with "Import current menu"
    b.style.display = n ? "" : "none";
    b.textContent = "Add the Build-a-Box sizes (5 / 9 / 12)";
  };

  // ---- Menu features: on/off switches for parts of the menu page. Saved in site_content/menu_features (public read, only the admin can write) ----
  const MENU_FEATURES = [
    { k: "boxBuilder", t: "Build-a-Box", d: "The \"Build your own box\" banner and the box builder pop-up." },
    { k: "filter", t: "Filter buttons", d: "The row of tag buttons (Chocolate, Classic, New...) above the menu." },
    { k: "cardTags", t: "Tags on cookie cards", d: "The small tag labels under each cookie description." },
    { k: "miniBoxes", t: "Mini cookies boxes", d: "The section with the 10 / 15 / 20 / 30 mini cookies boxes." },
    { k: "extras", t: "Flavours & Extras", d: "The Mix & Match and Chocolate Sauce section." },
    { k: "sidebar", t: "Info sidebar", d: "Delivery hours, order info and contact details on the right." },
    { k: "quiz", t: "Cookie quiz", d: "The \"Which cookie are you?\" quiz at the bottom of the page." }
  ];
  let menuFeat = {};   // {key: false} for the things that are switched off; everything else is on

  const featPanel = async () => {
    const host = menuEl("menu-features");
    if (!host) return;
    try {
      const snap = await getDoc(doc(db, "site_content", "menu_features"));
      menuFeat = snap.exists() ? snap.data() : {};
    } catch (e) { console.warn("Could not read the menu features:", e); }
    host.innerHTML = `
      <div class="mf-head"><h4>Menu features</h4><a class="mf-view" href="menu.html" target="_blank" rel="noopener">View the menu page ↗</a></div>
      <p class="news-hint" style="margin:0 0 12px;">Switch parts of the menu page on or off. A change is saved at once and customers see it the next time the page loads.</p>
      <div class="mf-list">${MENU_FEATURES.map((f) => {
        const on = menuFeat[f.k] !== false;
        return `<label class="mf-row ${on ? "" : "off"}" data-key="${f.k}">
          <span class="mf-text"><b>${esc(f.t)}</b><small>${esc(f.d)}</small></span>
          <span class="mf-state">${on ? "On" : "Off"}</span>
          <span class="mf-switch"><input type="checkbox" data-feat="${f.k}" ${on ? "checked" : ""} aria-label="${esc(f.t)}"><i></i></span>
        </label>`;
      }).join("")}</div>
      <p class="mf-msg" role="status"></p>`;
  };

  const featChange = async (e) => {
    const inp = e.target.closest && e.target.closest("input[data-feat]");
    if (!inp) return;
    const host = menuEl("menu-features");
    const msg = host.querySelector(".mf-msg");
    const row = inp.closest(".mf-row");
    const say = (t, bad) => { msg.textContent = t; msg.style.color = bad ? "#b3261e" : "#2e7d32"; };
    const next = { ...menuFeat };
    MENU_FEATURES.forEach((f) => { if (next[f.k] === undefined) next[f.k] = true; });
    next[inp.dataset.feat] = inp.checked;
    inp.disabled = true;
    say("Saving...");
    try {
      const out = {};
      MENU_FEATURES.forEach((f) => { out[f.k] = next[f.k] !== false; });
      await setDoc(doc(db, "site_content", "menu_features"), { ...out, updatedAt: serverTimestamp() });
      menuFeat = out;
      row.classList.toggle("off", !inp.checked);
      row.querySelector(".mf-state").textContent = inp.checked ? "On" : "Off";
      say("Saved. " + (MENU_FEATURES.find((f) => f.k === inp.dataset.feat) || {}).t + " is now " + (inp.checked ? "on" : "off") + ".");
    } catch (err) {
      console.error("Saving the menu features failed:", err);
      inp.checked = !inp.checked;
      say("Could not save. Check you are signed in as the admin and that the new firestore.rules are published.", true);
    } finally { inp.disabled = false; }
  };

  // ---- Box options: how many boxes, how many cookies in each, and how each one is priced ----
  // Each option is a menu item "build-box-..." (category boxes) with: boxSize, pricing ("fixed" | "percent"),
  // and for percent boxes: percent + minPrice/maxPrice (the price range the database accepts at checkout).
  const isBoxId = (id) => /^build-box-/.test(String(id));
  const boxSizeOf = (r) => Number(r.data.boxSize) || parseInt(String(r.id).slice(10), 10) || 0;
  const boxShort = (name) => String(name || "").replace(/\s*[-–]\s*\d+\s*\S*$/, "") || String(name || "");
  const boxDbRows = () => menuRows.filter((r) => isBoxId(r.id)).sort((x, y) => boxSizeOf(x) - boxSizeOf(y));
  const cookiePrices = () => menuRows.filter((r) => r.data.category === "cookies" && r.data.available !== false).map((r) => Number(r.data.price)).filter((v) => v > 0);
  // the lowest / highest / typical price a percent box can have, from the cheapest / dearest / average cookie
  const boxBounds = (n, pct) => {
    const cp = cookiePrices();
    if (!cp.length || !(n > 0) || !(pct > 0)) return null;
    const lo = Math.min(...cp), hi = Math.max(...cp), avg = cp.reduce((x, y) => x + y, 0) / cp.length;
    return { min: Math.max(1, Math.floor(n * lo * pct / 100)), max: Math.max(1, Math.ceil(n * hi * pct / 100)), typical: Math.min(1000, Math.max(1, Math.round(n * avg * pct / 100))) };
  };
  const boxState = (r) => ({
    name: boxShort(r.data.name), n: boxSizeOf(r), mode: r.data.pricing === "percent" ? "percent" : "fixed",
    val: r.data.pricing === "percent" ? Number(r.data.percent) : Number(r.data.price), avail: r.data.available !== false
  });

  const boxRowHtml = (id, st, isNew) => `
    <div class="bo-row${isNew ? " changed" : ""}" data-id="${esc(id)}" data-new="${isNew ? 1 : 0}" data-orig="${esc(JSON.stringify(st))}">
      <label class="bo-f bo-name"><span>Box name</span><input type="text" class="bo-in-name" maxlength="30" value="${esc(st.name)}" placeholder="e.g. Cozy Box"></label>
      <label class="bo-f bo-n"><span>Cookies in it</span><input type="number" class="bo-in-n" min="2" max="30" step="1" value="${esc(st.n)}"></label>
      <label class="bo-f bo-mode"><span>Price type</span>
        <select class="bo-in-mode"><option value="fixed"${st.mode === "fixed" ? " selected" : ""}>Fixed price (DH)</option><option value="percent"${st.mode === "percent" ? " selected" : ""}>% of the cookies' price</option></select></label>
      <label class="bo-f bo-val"><span class="bo-val-l">${st.mode === "percent" ? "Percent" : "Price"}</span>
        <span class="bo-unit"><input type="number" class="bo-in-val" min="${st.mode === "percent" ? 10 : 1}" max="${st.mode === "percent" ? 200 : 1000}" step="0.5" value="${esc(st.val)}"><b class="bo-u">${st.mode === "percent" ? "%" : "DH"}</b></span></label>
      <label class="bo-avail"><input type="checkbox" class="bo-in-avail" ${st.avail ? "checked" : ""}> On sale</label>
      <button type="button" class="bo-del">Remove</button>
      <p class="bo-hint"></p>
    </div>`;

  const boxPanel = () => {
    const host = menuEl("box-prices");
    if (!host) return;
    if (!menuRows.length) { host.hidden = true; host.innerHTML = ""; return; }
    host.hidden = false;
    const rows = boxDbRows();
    host.innerHTML = `
      <div class="bp-head"><h4>Box options</h4>
        <span class="bp-lock ${menuLocked ? "on" : "off"}">${menuLocked ? "Locked: checkout refuses a price outside what you set" : "Price lock is OFF: turn it on in the bar above"}</span></div>
      <p class="news-hint" style="margin:0 0 12px;">The "Build your own box" options customers can choose. Set how many cookies each box holds and how it is priced: a <b>fixed price</b>, or a <b>percentage of the picked cookies' prices</b> (90% = 10% off, 100% = same as buying them one by one).</p>
      <div class="bo-list">${rows.map((r) => boxRowHtml(r.id, boxState(r), false)).join("")}</div>
      <p class="bo-empty news-hint"${rows.length ? " hidden" : ""}>No box options yet. Add the first one below.</p>
      <div class="bp-foot">
        <button type="button" class="filter-btn bo-add">+ Add a box option</button>
        <button type="button" class="filter-btn bp-save bo-save" disabled>Save box options</button>
        <span class="bp-msg" role="status"></span>
      </div>
      <p class="news-hint bo-note" style="margin:12px 0 0;"><b>Good to know:</b> a fixed price is checked exactly at checkout. A percentage price depends on the cookies picked, so the database can only check it stays inside the lowest-to-highest range for that box. Use a fixed price when you need the strictest protection.</p>`;
    boxDirty();
  };

  const boxRowRead = (row) => ({
    name: row.querySelector(".bo-in-name").value.trim(),
    n: Math.round(Number(row.querySelector(".bo-in-n").value)),
    mode: row.querySelector(".bo-in-mode").value,
    val: Number(row.querySelector(".bo-in-val").value),
    avail: row.querySelector(".bo-in-avail").checked
  });

  const boxDirty = () => {
    const host = menuEl("box-prices");
    if (!host) return;
    let dirty = false;
    host.querySelectorAll(".bo-row").forEach((row) => {
      const st = boxRowRead(row), orig = JSON.parse(row.dataset.orig || "{}");
      const deleted = row.dataset.deleted === "1";
      const changed = deleted || row.dataset.new === "1" || JSON.stringify(st) !== JSON.stringify(orig);
      row.classList.toggle("changed", changed);
      row.classList.toggle("deleted", deleted);
      row.querySelector(".bo-del").textContent = deleted ? "Undo" : "Remove";
      if (changed) dirty = true;
      const hint = row.querySelector(".bo-hint");
      if (deleted) { hint.textContent = "This box option will be removed when you save."; return; }
      if (st.mode === "fixed") {
        hint.textContent = st.val > 0 && st.n > 0 ? "≈ " + (Math.round(st.val / st.n * 10) / 10) + " DH per cookie" : "";
      } else {
        const b = boxBounds(st.n, st.val);
        if (!b) { hint.textContent = cookiePrices().length ? "" : "Add some cookies to the menu first."; return; }
        const rel = st.val < 100 ? "customers save " + (Math.round((100 - st.val) * 10) / 10) + "%" : (st.val === 100 ? "same as buying the cookies one by one" : "+" + (Math.round((st.val - 100) * 10) / 10) + "% on top of the cookies");
        hint.textContent = "Average box ≈ " + b.typical + " DH (from " + b.min + " to " + b.max + " DH depending on the cookies) - " + rel + ".";
      }
    });
    const save = host.querySelector(".bo-save");
    if (save) save.disabled = !dirty;
    const add = host.querySelector(".bo-add");
    if (add) add.disabled = host.querySelectorAll(".bo-row:not(.deleted)").length >= 8;
    const empty = host.querySelector(".bo-empty");
    if (empty) empty.hidden = host.querySelectorAll(".bo-row").length > 0;
    const m = host.querySelector(".bp-msg");
    if (m && dirty) m.textContent = "";
  };

  const boxModeChanged = (row) => {
    const st = boxRowRead(row);
    const percent = st.mode === "percent";
    row.querySelector(".bo-val-l").textContent = percent ? "Percent" : "Price";
    row.querySelector(".bo-u").textContent = percent ? "%" : "DH";
    const inp = row.querySelector(".bo-in-val");
    inp.min = percent ? 10 : 1; inp.max = percent ? 200 : 1000;
    // start from a sensible value instead of reusing the number of the other mode
    if (percent) inp.value = 90;
    else { const b = boxBounds(st.n, 90); inp.value = b ? b.typical : 50; }
  };

  const boxAddRow = () => {
    const host = menuEl("box-prices");
    const used = new Set([...host.querySelectorAll(".bo-row:not(.deleted) .bo-in-n")].map((i) => Math.round(Number(i.value))));
    let n = 6; while (used.has(n) && n < 30) n++;
    const b = boxBounds(n, 90);
    const id = "build-box-" + Math.random().toString(36).slice(2, 8);
    host.querySelector(".bo-list").insertAdjacentHTML("beforeend", boxRowHtml(id, { name: "New Box", n, mode: "fixed", val: b ? b.typical : 50, avail: true }, true));
    boxDirty();
    const last = host.querySelector(".bo-row:last-child .bo-in-name");
    if (last) { last.focus(); last.select(); }
  };

  const boxToggleDelete = (row) => {
    if (row.dataset.new === "1") { row.remove(); boxDirty(); return; }
    row.dataset.deleted = row.dataset.deleted === "1" ? "0" : "1";
    boxDirty();
  };

  const boxSave = async () => {
    const host = menuEl("box-prices");
    const msg = host.querySelector(".bp-msg"), save = host.querySelector(".bo-save");
    const say = (t, bad) => { msg.textContent = t; msg.style.color = bad ? "#b3261e" : "#2e7d32"; };
    const all = [...host.querySelectorAll(".bo-row")];
    const active = all.filter((r) => r.dataset.deleted !== "1");
    const sizes = new Set();
    const writes = [];
    for (const row of active) {
      const st = boxRowRead(row);
      if (!st.name || st.name.length > 30) { say("Every box needs a name (30 characters max).", true); row.querySelector(".bo-in-name").focus(); return; }
      if (!(st.n >= 2 && st.n <= 30)) { say("A box holds between 2 and 30 cookies.", true); row.querySelector(".bo-in-n").focus(); return; }
      if (sizes.has(st.n)) { say("Two boxes cannot hold the same number of cookies (" + st.n + ").", true); row.querySelector(".bo-in-n").focus(); return; }
      sizes.add(st.n);
      if (st.mode === "fixed") {
        if (!(st.val >= 1 && st.val <= 1000) || Math.round(st.val * 2) !== st.val * 2) { say("A fixed price is between 1 and 1000 DH, in steps of 0.5.", true); row.querySelector(".bo-in-val").focus(); return; }
      } else {
        if (!(st.val >= 10 && st.val <= 200) || Math.round(st.val * 2) !== st.val * 2) { say("A percentage is between 10 and 200, in steps of 0.5.", true); row.querySelector(".bo-in-val").focus(); return; }
        if (!boxBounds(st.n, st.val)) { say("Add some cookies to the menu first: a percentage price is calculated from them.", true); return; }
      }
      const changed = row.dataset.new === "1" || row.classList.contains("changed");
      if (changed) writes.push({ id: row.dataset.id, st, isNew: row.dataset.new === "1" });
    }
    const removals = all.filter((r) => r.dataset.deleted === "1" && r.dataset.new !== "1").map((r) => r.dataset.id);
    if (!writes.length && !removals.length) return;
    const lines = [];
    writes.forEach((w) => lines.push(`${w.st.name} (${w.st.n}): ${w.st.mode === "percent" ? w.st.val + "% of the cookies" : w.st.val + " DH"}${w.isNew ? " - new" : ""}${w.st.avail ? "" : " - hidden"}`));
    if (removals.length) lines.push(removals.length + " box option" + (removals.length > 1 ? "s" : "") + " removed");
    const ok = await askConfirm({ title: "Save the box options?", message: lines.join(" · ") + ". Customers see this right away.", confirmText: "Save", cancelText: "Cancel" });
    if (!ok) return;
    save.disabled = true;
    try {
      const batch = writeBatch(db);
      writes.forEach((w, idx) => {
        const existing = w.isNew ? {} : ((menuRows.find((r) => r.id === w.id) || {}).data || {});
        const name = `${w.st.name} - ${w.st.n} cookies`;
        const same = name === existing.name && w.st.n === Number(existing.boxSize || 0);
        const d = { ...existing };
        ["minPrice", "maxPrice", "percent"].forEach((k) => delete d[k]);
        if (!same) ["nameFr", "nameAr", "descFr", "descAr"].forEach((k) => delete d[k]);   // old translations would show the wrong name/count
        Object.assign(d, {
          name, category: "boxes", available: w.st.avail, badge: "", badgeStyle: "", tags: [],
          desc: (same && existing.desc) ? existing.desc : `Pick any ${w.st.n} cookies and we pack them in a cute gift box.`,
          image: existing.image || "assets/images/mini-box.webp", sortOrder: 100 + idx,
          boxSize: w.st.n, pricing: w.st.mode, updatedAt: serverTimestamp()
        });
        if (w.st.mode === "percent") {
          const b = boxBounds(w.st.n, w.st.val);
          Object.assign(d, { percent: w.st.val, minPrice: b.min, maxPrice: b.max, price: b.typical });
        } else {
          d.price = w.st.val;
        }
        batch.set(doc(db, "menu_items", w.id), d);
      });
      removals.forEach((id) => batch.delete(doc(db, "menu_items", id)));
      await batch.commit();
      await menuLoad();
      const m2 = menuEl("box-prices").querySelector(".bp-msg");
      if (m2) { m2.textContent = "Saved. The new box options are live."; m2.style.color = "#2e7d32"; }
    } catch (err) {
      console.error("Saving the box options failed:", err);
      say("Could not save. Only the admin account can change the menu (check you are signed in and the firestore.rules are published).", true);
      save.disabled = false;
    }
  };

  // percent boxes depend on the cookie prices: refresh their stored price range whenever the menu is loaded
  const boxSyncBounds = async () => {
    try {
      const batch = writeBatch(db);
      let n = 0;
      menuRows.forEach((r) => {
        if (!isBoxId(r.id) || r.data.pricing !== "percent") return;
        const b = boxBounds(boxSizeOf(r), Number(r.data.percent));
        if (!b) return;
        if (Number(r.data.minPrice) === b.min && Number(r.data.maxPrice) === b.max && Number(r.data.price) === b.typical) return;
        batch.update(doc(db, "menu_items", r.id), { minPrice: b.min, maxPrice: b.max, price: b.typical, updatedAt: serverTimestamp() });
        Object.assign(r.data, { minPrice: b.min, maxPrice: b.max, price: b.typical });
        n++;
      });
      if (n) await batch.commit();
    } catch (e) { console.warn("Could not refresh the box price ranges:", e); }
  };

  const menuTagsFillBtn = () => {
    const b = menuEl("menu-tags-fill");
    if (!b) return;
    const n = menuRows.filter((r) => !menuHasTags(r.data) && menuSuggestedFor(r.id).length).length;
    b.style.display = n ? "" : "none";
    b.textContent = "Add suggested tags to " + n + " item" + (n > 1 ? "s" : "") + " without tags";
  };

  const menuResetForm = () => {
    const f = menuEl("menu-form");
    if (f) f.reset();
    menuEl("menu-edit-id").value = "";
    menuEl("menu-form-title").textContent = "Add a new item";
    menuEl("menu-cancel").style.display = "none";
    const pv = menuEl("menu-img-preview"); pv.style.display = "none"; pv.removeAttribute("src");
    menuEl("menu-available").checked = true;
    menuTagList = [];
    const ti = menuEl("menu-tags-input"); if (ti) ti.value = "";
    menuTagsRender();
  };

  const initMenuManager = () => {
    if (!menuEl("menu-pane")) return;
    if (menuEl("menu-pane").dataset.bound !== "1") {
      menuEl("menu-pane").dataset.bound = "1";

      menuEl("menu-image-file").addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const url = await menuResize(file);
          const pv = menuEl("menu-img-preview"); pv.src = url; pv.style.display = "";
          menuSay("");
        } catch (err) { menuSay("That photo could not be used: " + err.message, true); e.target.value = ""; }
      });

      const tin = menuEl("menu-tags-input");
      tin.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === ",") { e.preventDefault(); if (menuTagAdd(tin.value)) tin.value = ""; }
        else if (e.key === "Backspace" && !tin.value && menuTagList.length) { menuTagList.pop(); menuTagsRender(); }
      });
      tin.addEventListener("blur", () => { if (tin.value.trim() && menuTagAdd(tin.value)) tin.value = ""; });
      menuEl("menu-tags-box").addEventListener("click", (e) => {
        const d = e.target.closest("[data-tag-del]");
        if (d) { const t = d.getAttribute("data-tag-del"); menuTagList = menuTagList.filter((x) => x !== t); menuTagsRender(); }
        else tin.focus();
      });
      menuEl("menu-tags-suggest").addEventListener("click", (e) => {
        const a = e.target.closest("[data-tag-add]");
        if (a) menuTagAdd(a.getAttribute("data-tag-add"));
      });
      const mfHost = menuEl("menu-features");
      if (mfHost) mfHost.addEventListener("change", featChange);
      const bpHost = menuEl("box-prices");
      if (bpHost) {
        bpHost.addEventListener("input", boxDirty);
        bpHost.addEventListener("change", (e) => { if (e.target.classList.contains("bo-in-mode")) boxModeChanged(e.target.closest(".bo-row")); boxDirty(); });
        bpHost.addEventListener("click", (e) => {
          if (e.target.closest(".bo-save")) boxSave();
          else if (e.target.closest(".bo-add")) boxAddRow();
          else if (e.target.closest(".bo-del")) boxToggleDelete(e.target.closest(".bo-row"));
        });
      }
      menuEl("menu-boxes-add").addEventListener("click", async () => {
        const todo = menuBoxesMissing();
        if (!todo.length) return;
        const ok = await askConfirm({ title: "Add the Build-a-Box sizes?", message: `Adds ${todo.length} box sizes (${todo.map((d) => d.name + " " + d.price + " DH").join(", ")}). Customers fill them with the cookies they like on the menu page. You can change the prices any time in this tab.`, confirmText: "Add boxes", cancelText: "Cancel" });
        if (!ok) return;
        const btn = menuEl("menu-boxes-add"); btn.disabled = true;
        try {
          const batch = writeBatch(db);
          todo.forEach((m) => batch.set(doc(db, "menu_items", m.id), {
            name: m.name, price: m.price, category: m.category, desc: m.desc || "", image: m.image || "",
            badge: "", badgeStyle: "", available: true, tags: [], sortOrder: m.sortOrder || 0, updatedAt: serverTimestamp(),
            boxSize: m.boxSize || parseInt(String(m.id).slice(10), 10) || 5, pricing: "fixed"
          }));
          await batch.commit();
          menuSay("Build-a-Box sizes added.");
          await menuLoad();
        } catch (err) {
          console.error("Adding the boxes failed:", err);
          menuSay("Could not add the boxes. Check your connection and try again.", true);
        } finally { btn.disabled = false; }
      });
      menuEl("menu-tags-fill").addEventListener("click", async () => {
        const todo = menuRows.filter((r) => !menuHasTags(r.data) && menuSuggestedFor(r.id).length);
        if (!todo.length) return;
        const ok = await askConfirm({ title: "Add suggested tags?", message: `${todo.length} item${todo.length > 1 ? "s" : ""} will get tags like chocolate, classic or new. You can change them any time with Edit.`, confirmText: "Add tags", cancelText: "Cancel" });
        if (!ok) return;
        const btn = menuEl("menu-tags-fill"); btn.disabled = true;
        try {
          const batch = writeBatch(db);
          todo.forEach((r) => batch.update(doc(db, "menu_items", r.id), { tags: menuSuggestedFor(r.id), updatedAt: serverTimestamp() }));
          await batch.commit();
          menuSay("Tags added.");
          await menuLoad();
        } catch (err) {
          console.error("Adding tags failed:", err);
          menuSay("Could not add the tags. Publish the new firestore.rules (they now allow tags) and try again.", true);
        } finally { btn.disabled = false; }
      });

      menuEl("menu-cancel").addEventListener("click", menuResetForm);

      menuEl("menu-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = menuEl("menu-name").value.trim();
        const price = Number(menuEl("menu-price").value);
        if (!name || !(price > 0) || price > 1000) { menuSay("Enter a name and a price between 1 and 1000 DH.", true); return; }
        const pendingTag = menuEl("menu-tags-input");
        if (pendingTag.value.trim()) { menuTagAdd(pendingTag.value); pendingTag.value = ""; }
        const editId = menuEl("menu-edit-id").value;
        const existing = editId ? (menuRows.find((r) => r.id === editId) || {}).data : null;
        const pv = menuEl("menu-img-preview");
        const newImg = pv.style.display !== "none" && /^data:image\//.test(pv.getAttribute("src") || "") ? pv.getAttribute("src") : "";
        const data = {
          name, price,
          category: ["boxes", "brownies"].includes(menuEl("menu-category").value) ? menuEl("menu-category").value : "cookies",
          desc: menuEl("menu-desc").value.trim().slice(0, 300),
          badge: menuEl("menu-badge").value.trim().slice(0, 30),
          nameFr: menuEl("menu-name-fr").value.trim().slice(0, 60),
          nameAr: menuEl("menu-name-ar").value.trim().slice(0, 60),
          descFr: menuEl("menu-desc-fr").value.trim().slice(0, 300),
          descAr: menuEl("menu-desc-ar").value.trim().slice(0, 300),
          badgeStyle: menuEl("menu-badge-style").value === "box-badge" ? "box-badge" : "",
          available: menuEl("menu-available").checked,
          tags: menuTagList.slice(0, 8),
          image: newImg || (existing && existing.image) || "",
          sortOrder: existing ? (Number(existing.sortOrder) || 0) : (menuRows.reduce((m, r) => Math.max(m, Number(r.data.sortOrder) || 0), 0) + 10),
          updatedAt: serverTimestamp()
        };
        if (!data.image) delete data.image;
        const btn = menuEl("menu-save"); btn.disabled = true;
        try {
          let id = editId;
          if (!id) {
            id = menuSlug(name);
            if (menuRows.some((r) => r.id === id)) id = id + "-" + Math.random().toString(36).slice(2, 6);
          }
          await setDoc(doc(db, "menu_items", id), data);
          menuSay(editId ? "Saved." : "Added to the menu.");
          menuResetForm();
          await menuLoad();
        } catch (err) {
          console.error("Menu save failed:", err);
          menuSay("Could not save. Check that the new firestore.rules are published and you are logged in as the admin.", true);
        } finally { btn.disabled = false; }
      });

      menuEl("menu-admin-list").addEventListener("click", async (e) => {
        const b = e.target.closest("[data-menu-act]");
        if (!b || b.disabled) return;
        const id = b.getAttribute("data-id");
        const act = b.getAttribute("data-menu-act");
        const idx = menuRows.findIndex((r) => r.id === id);
        if (idx < 0) return;
        const row = menuRows[idx];
        try {
          if (act === "edit") {
            const m = row.data;
            menuEl("menu-edit-id").value = id;
            menuEl("menu-name").value = m.name || "";
            menuEl("menu-price").value = m.price;
            menuEl("menu-category").value = ["boxes", "brownies"].includes(m.category) ? m.category : "cookies";
            menuEl("menu-desc").value = m.desc || "";
            menuEl("menu-badge").value = m.badge || "";
            menuEl("menu-name-fr").value = m.nameFr || "";
            menuEl("menu-name-ar").value = m.nameAr || "";
            menuEl("menu-desc-fr").value = m.descFr || "";
            menuEl("menu-desc-ar").value = m.descAr || "";
            menuEl("menu-badge-style").value = m.badgeStyle === "box-badge" ? "box-badge" : "";
            menuEl("menu-available").checked = m.available !== false;
            menuTagList = Array.isArray(m.tags) ? m.tags.slice(0, 8) : [];
            menuTagsRender();
            const pv = menuEl("menu-img-preview");
            if (menuImgOk(m.image)) { pv.src = m.image; pv.style.display = ""; } else { pv.style.display = "none"; pv.removeAttribute("src"); }
            menuEl("menu-image-file").value = "";
            menuEl("menu-form-title").textContent = "Edit: " + (m.name || "");
            menuEl("menu-cancel").style.display = "";
            menuEl("menu-form").scrollIntoView({ behavior: "smooth", block: "start" });
          } else if (act === "toggle") {
            await updateDoc(doc(db, "menu_items", id), { available: row.data.available === false, updatedAt: serverTimestamp() });
            await menuLoad();
          } else if (act === "delete") {
            const ok = await askConfirm({ title: "Remove this item?", message: `"${row.data.name}" will disappear from the menu. Past orders keep their details.`, confirmText: "Remove", cancelText: "Cancel", danger: true });
            if (!ok) return;
            await deleteDoc(doc(db, "menu_items", id));
            await menuLoad();
          } else if (act === "up" || act === "down") {
            const visible = menuRows.filter((r) => !isBoxId(r.id));
            const vi = visible.findIndex((r) => r.id === id);
            const other = visible[act === "up" ? vi - 1 : vi + 1];
            if (!other) return;
            // renumber everything so positions are always 10, 20, 30 ... and swap the two neighbours
            const order = menuRows.map((r) => r.id);
            const ia = order.indexOf(id), j = order.indexOf(other.id);
            [order[ia], order[j]] = [order[j], order[ia]];
            const batch = writeBatch(db);
            order.forEach((rid, n) => batch.update(doc(db, "menu_items", rid), { sortOrder: (n + 1) * 10 }));
            await batch.commit();
            await menuLoad();
          }
        } catch (err) {
          console.error("Menu action failed:", err);
          menuSay("That did not work. Check your connection and the Firestore rules.", true);
        }
      });

      menuEl("menu-import").addEventListener("click", async () => {
        const defaults = window.YYMenuDefaults || [];
        if (!defaults.length) { menuSay("The built-in menu list was not found. Reload the page.", true); return; }
        const ok = await askConfirm({ title: "Import the current menu?", message: `This copies the ${defaults.length} items your website has today into the database and turns the price lock ON.`, confirmText: "Import", cancelText: "Cancel" });
        if (!ok) return;
        const btn = menuEl("menu-import"); btn.disabled = true;
        try {
          const batch = writeBatch(db);
          defaults.forEach((m) => {
            batch.set(doc(db, "menu_items", m.id), {
              name: m.name, price: m.price, category: m.category, desc: m.desc || "", image: m.image || "",
              badge: m.badge || "", badgeStyle: m.badgeStyle || "", available: true, tags: Array.isArray(m.tags) ? m.tags : [], sortOrder: m.sortOrder || 0, updatedAt: serverTimestamp(), ...(m.boxSize ? { boxSize: m.boxSize, pricing: "fixed" } : {})
            });
          });
          await batch.commit();
          await setDoc(doc(db, "settings", "menu_lock"), { on: true, at: serverTimestamp() });
          menuSay("Menu imported and price lock turned ON.");
          await menuLoad();
        } catch (err) {
          console.error("Menu import failed:", err);
          menuSay("Import failed. Publish the new firestore.rules and try again.", true);
        } finally { btn.disabled = false; }
      });

      menuEl("menu-lock-toggle").addEventListener("click", async () => {
        const btn = menuEl("menu-lock-toggle"); btn.disabled = true;
        try {
          if (menuLocked) {
            const ok = await askConfirm({ title: "Turn the price lock OFF?", message: "Orders will no longer be checked against this menu. Use this only if customers cannot order.", confirmText: "Turn OFF", cancelText: "Keep ON", danger: true });
            if (ok) await deleteDoc(doc(db, "settings", "menu_lock"));
          } else {
            await setDoc(doc(db, "settings", "menu_lock"), { on: true, at: serverTimestamp() });
          }
          await menuReadLock();
          boxPanel();
        } catch (err) { console.error(err); menuSay("Could not change the lock.", true); }
        finally { btn.disabled = false; }
      });
    }
    menuLoad();
  };

  // ---------- PRIVACY POLICY EDITOR (site_content/privacy, only the admin can write) ----------
  let policyDoc = null;          // what is saved in the database (null = nothing saved yet)
  let policyLang = "en";
  const pEl = (id) => document.getElementById(id);
  const policySay = (msg, bad) => { const f = pEl("policy-feedback"); if (f) { f.textContent = msg || ""; f.style.color = bad ? "#b3261e" : "#2e7d32"; } };

  const policyFill = () => {
    const defs = (window.YYPolicy && window.YYPolicy.defaults) || {};
    ["en", "fr", "ar"].forEach((l) => {
      const el = pEl("policy-text-" + l);
      if (el) el.value = (policyDoc && typeof policyDoc[l] === "string" && policyDoc[l]) || (policyDoc ? "" : (defs[l] || ""));
    });
    const meta = pEl("policy-meta");
    if (meta) {
      meta.textContent = policyDoc
        ? "Published version: " + (policyDoc.version || POLICY_VERSION) + (policyDoc.updatedAt && policyDoc.updatedAt.toDate ? " · last saved " + policyDoc.updatedAt.toDate().toLocaleString() : "")
        : "Nothing saved yet: this is the text your site shows today. Edit it and press Save & publish.";
    }
  };

  let policyPreviewing = false;
  const policyApplyView = () => {
    ["en", "fr", "ar"].forEach((x) => { const el = pEl("policy-text-" + x); if (el) el.style.display = (!policyPreviewing && x === policyLang) ? "" : "none"; });
    document.querySelectorAll("[data-policy-lang]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-policy-lang") === policyLang));
    const pv = pEl("policy-preview");
    if (pv) pv.style.display = policyPreviewing ? "block" : "none";
    const pb = pEl("policy-preview-btn");
    if (pb) pb.textContent = policyPreviewing ? "Back to editing" : "Preview";
    if (policyPreviewing) policyPreview();
  };
  const policyShowLang = (l) => { policyLang = l; policyApplyView(); };

  const policyPreview = () => {
    const pv = pEl("policy-preview");
    if (!pv || !window.YYPolicy) return;
    pv.setAttribute("dir", policyLang === "ar" ? "rtl" : "ltr");
    pv.innerHTML = window.YYPolicy.render(pEl("policy-text-" + policyLang).value, policyLang, new Date().toISOString());
  };

  const policyLoad = async () => {
    try {
      const snap = await getDoc(doc(db, "site_content", "privacy"));
      policyDoc = snap.exists() ? snap.data() : null;
    } catch (e) {
      console.warn("Policy load failed (publish the new firestore.rules):", e);
      policyDoc = null;
      policySay("Could not read the saved policy. Publish the new firestore.rules.", true);
    }
    policyFill();
  };

  // ---- Announcement line: the moving text on the home page. Saved in site_content/announcement (public read, admin-only write) ----
  const ANN_DEFAULT = ["Today's Special #CookieOfTheDay: Kinder Cookie · Freshly Baked", "Weekend exclusive flavors now available to pre-order", "Freshly baked in small batches daily"];
  const initAnnouncement = async () => {
    const pane = document.getElementById("announcement-pane");
    if (!pane || pane.dataset.bound) return;
    pane.dataset.bound = "1";
    const $ = (id) => document.getElementById(id);
    let state = { enabled: true, speed: "normal", items: ANN_DEFAULT.slice() };
    try {
      const snap = await getDoc(doc(db, "site_content", "announcement"));
      if (snap.exists()) {
        const d = snap.data();
        state = {
          enabled: d.enabled !== false,
          speed: ["slow", "normal", "fast"].includes(d.speed) ? d.speed : "normal",
          items: Array.isArray(d.items) ? d.items.filter((x) => typeof x === "string").slice(0, 8) : ANN_DEFAULT.slice()
        };
      }
    } catch (e) { console.warn("Could not read the announcement:", e); }

    const say = (t, bad) => { const m = $("ann-msg"); m.textContent = t; m.style.color = bad ? "#b3261e" : "#2e7d32"; };
    const markDirty = () => { $("ann-save").disabled = false; $("ann-msg").textContent = ""; };

    const preview = () => {
      const bar = $("ann-preview");
      bar.classList.toggle("off", !state.enabled);
      const lines = state.items.map((t) => t.trim()).filter(Boolean);
      if (window.YYTicker && lines.length) window.YYTicker.render($("ann-preview-track"), lines, state.speed);
      else $("ann-preview-track").innerHTML = "<li>Add a line to see the preview</li>";
    };
    const rows = () => {
      $("ann-lines").innerHTML = state.items.length ? state.items.map((t, i) => `
        <div class="ann-row" data-i="${i}">
          <span class="ann-n">${i + 1}</span>
          <input type="text" maxlength="120" value="${esc(t)}" placeholder="Write an announcement..." aria-label="Line ${i + 1}">
          <button type="button" class="ann-btn" data-act="up" ${i === 0 ? "disabled" : ""} aria-label="Move up">▲</button>
          <button type="button" class="ann-btn" data-act="down" ${i === state.items.length - 1 ? "disabled" : ""} aria-label="Move down">▼</button>
          <button type="button" class="ann-btn del" data-act="del">Remove</button>
        </div>`).join("") : '<p class="news-hint">No lines yet. Add one below.</p>';
      $("ann-add").disabled = state.items.length >= 8;
      $("ann-count").textContent = "(" + state.items.length + " of 8)";
    };
    const sync = () => {
      $("ann-enabled").checked = state.enabled;
      $("ann-state").textContent = state.enabled ? "On" : "Off";
      $("ann-switch-row").classList.toggle("off", !state.enabled);
      pane.querySelectorAll("#ann-speed button").forEach((b) => b.classList.toggle("active", b.dataset.speed === state.speed));
    };
    sync(); rows(); preview();

    $("ann-enabled").addEventListener("change", (e) => { state.enabled = e.target.checked; sync(); preview(); markDirty(); });
    $("ann-speed").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-speed]");
      if (!b) return;
      state.speed = b.dataset.speed; sync(); preview(); markDirty();
    });
    let timer;
    $("ann-lines").addEventListener("input", (e) => {
      const row = e.target.closest(".ann-row");
      if (!row) return;
      state.items[Number(row.dataset.i)] = e.target.value;
      markDirty();
      clearTimeout(timer); timer = setTimeout(preview, 350);
    });
    $("ann-lines").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-act]");
      const row = e.target.closest(".ann-row");
      if (!b || !row) return;
      const i = Number(row.dataset.i), act = b.dataset.act;
      if (act === "del") state.items.splice(i, 1);
      else { const j = act === "up" ? i - 1 : i + 1; [state.items[i], state.items[j]] = [state.items[j], state.items[i]]; }
      rows(); preview(); markDirty();
    });
    $("ann-add").addEventListener("click", () => {
      if (state.items.length >= 8) return;
      state.items.push(""); rows(); markDirty();
      const last = $("ann-lines").querySelector(".ann-row:last-child input");
      if (last) last.focus();
    });
    $("ann-save").addEventListener("click", async () => {
      const items = state.items.map((t) => t.trim()).filter(Boolean).slice(0, 8);
      if (state.enabled && !items.length) { say("Add at least one line, or turn the announcement off.", true); return; }
      const btn = $("ann-save");
      btn.disabled = true;
      try {
        await setDoc(doc(db, "site_content", "announcement"), { enabled: state.enabled, speed: state.speed, items, updatedAt: serverTimestamp() });
        state.items = items; rows(); preview();
        say("Saved. The home page shows it the next time it loads.");
      } catch (err) {
        console.error("Saving the announcement failed:", err);
        say("Could not save. Check you are signed in as the admin and that the new firestore.rules are published.", true);
        btn.disabled = false;
      }
    });
  };

  const initPolicyEditor = () => {
    const pane = pEl("policy-pane");
    if (!pane) return;
    if (pane.dataset.bound !== "1") {
      pane.dataset.bound = "1";
      document.querySelectorAll("[data-policy-lang]").forEach((b) => b.addEventListener("click", () => policyShowLang(b.getAttribute("data-policy-lang"))));
      pEl("policy-preview-btn").addEventListener("click", () => { policyPreviewing = !policyPreviewing; policyApplyView(); });
      pEl("policy-reset").addEventListener("click", async () => { await policyLoad(); policySay("Reloaded the saved text."); });
      pEl("policy-save").addEventListener("click", async () => {
        const en = pEl("policy-text-en").value.trim();
        const fr = pEl("policy-text-fr").value.trim();
        const ar = pEl("policy-text-ar").value.trim();
        if (en.length < 50) { policySay("The English text is required (at least a few lines).", true); return; }
        if ([en, fr, ar].some((t) => t.length > 30000)) { policySay("One of the texts is too long (maximum 30,000 characters).", true); return; }
        const again = pEl("policy-ask-again").checked;
        const ok = await askConfirm({
          title: again ? "Publish and ask everyone to accept again?" : "Publish this policy?",
          message: again ? "Every customer will see the acceptance pop-up the next time they log in." : "The Privacy Policy page changes immediately. Customers are not asked to accept it again.",
          confirmText: "Publish", cancelText: "Cancel"
        });
        if (!ok) return;
        const btn = pEl("policy-save"); btn.disabled = true;
        const prevVersion = (policyDoc && policyDoc.version) || POLICY_VERSION;
        const version = again ? new Date().toISOString().slice(0, 16) : prevVersion;
        try {
          await setDoc(doc(db, "site_content", "privacy"), { en, fr, ar, version, updatedAt: serverTimestamp() });
          pEl("policy-ask-again").checked = false;
          await policyLoad();
          policySay(again ? "Published. Everyone will be asked to accept it again." : "Published.");
        } catch (err) {
          console.error("Policy save failed:", err);
          policySay("Could not save. Publish the new firestore.rules and make sure you are logged in as the admin.", true);
        } finally { btn.disabled = false; }
      });
    }
    policyLoad();
  };

  // ---------- LOAD ----------
  (async () => {
    try {
      const snap = await getDocs(collection(db, "orders"));
      orderDocs = sortNewestFirst(snap.docs).map((d) => ({ id: d.id, data: d.data() }));
      renderOrders();
    } catch (err) {
      console.error("Orders load failed:", err);
      errorLine(ordersBox, "Could not load orders. Check that the Firestore rules are published.");
    }
    try {
      const snap = await getDocs(collection(db, "users"));
      userDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }))
        .filter((u) => u.data.role !== "admin" && u.data.email !== ADMIN_EMAIL);
      renderUsers();
    } catch (err) {
      console.error("Users load failed:", err);
      errorLine(usersBox, "Could not load users.");
    }
    initNewsletter();
    initMenuManager();
    initAnnouncement();
    initPolicyEditor();
    loadBlacklist();
    recomputeStats();
    renderOrders();
    renderUsers();
    try {
      const snap = await getDocs(collection(db, "reviews"));
      reviewDocs = sortNewestFirst(snap.docs).map((d) => ({ id: d.id, data: d.data() }));
      renderReviews();
    } catch (err) {
      console.error("Reviews load failed:", err);
      errorLine(reviewsBox, "Could not load reviews.");
    }
    window.dispatchEvent(new Event("admin-ready")); // removes the loading screen
  })().catch((err) => { console.error("Dashboard start failed:", err); window.dispatchEvent(new Event("admin-ready")); });

  // ---------- REFRESH BUTTON ----------
  const refreshBtn = document.getElementById("admin-refresh-btn");
  if (refreshBtn) {
    let refreshing = false;
    refreshBtn.addEventListener("click", async () => {
      if (refreshing) return;
      refreshing = true;
      const label = document.getElementById("admin-refresh-label");
      const note = document.getElementById("admin-refresh-note");
      refreshBtn.disabled = true;
      refreshBtn.classList.add("spinning");
      if (label) label.textContent = "Refreshing…";
      let failed = false;
      try {
        try {
          const snap = await getDocs(collection(db, "orders"));
          orderDocs = sortNewestFirst(snap.docs).map((d) => ({ id: d.id, data: d.data() }));
        } catch (err) { failed = true; console.error("Refresh orders failed:", err); }
        try {
          const snap = await getDocs(collection(db, "users"));
          userDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }))
            .filter((u) => u.data.role !== "admin" && u.data.email !== ADMIN_EMAIL);
        } catch (err) { failed = true; console.error("Refresh users failed:", err); }
        try {
          const snap = await getDocs(collection(db, "reviews"));
          reviewDocs = sortNewestFirst(snap.docs).map((d) => ({ id: d.id, data: d.data() }));
        } catch (err) { failed = true; console.error("Refresh reviews failed:", err); }
        recomputeStats();
        renderOrders();
        renderUsers();
        renderReviews();
        try { await loadBlacklist(); } catch (err) { failed = true; console.error("Refresh blacklist failed:", err); }
        try { await menuLoad(); } catch (err) { failed = true; console.error("Refresh menu failed:", err); }
        // promo codes update live by themselves; the policy editor is left alone so unsaved edits are never lost
      } finally {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove("spinning");
        if (label) label.textContent = "Refresh";
        if (note) note.textContent = failed ? "Some parts could not refresh" : "Updated " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        refreshing = false;
      }
    });
  }
}
