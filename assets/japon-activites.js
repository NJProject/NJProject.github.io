import { db } from "./firebase-config.js";
import {
  ACTIVITIES,
  CITIES,
  PARTICIPANTS
} from "./data/activities.js";

import {
  collection,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

"use strict";

const EXCHANGE_RATE = 173;
const MAX_PARTICIPANTS = 6;
const COLLECTION_NAME = "activityParticipants";

const counts = {};
let selectedCity = "Toutes";
let evening = false;
let unsubscribe = null;

const $ = id => document.getElementById(id);

const statusElement = $("firebaseStatus");
const activitiesElement = $("activities");
const filtersElement = $("cityFilters");

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function euro(value) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR"
  }).format(value);
}

function getPrice(activity) {
  if (activity.yen !== undefined) {
    return activity.yen / EXCHANGE_RATE;
  }

  if (evening && activity.eveningEuro !== undefined) {
    return activity.eveningEuro;
  }

  return activity.euro || 0;
}

function getIndividualPriceText(activity) {
  if (activity.yen !== undefined) {
    if (activity.yen === 0) {
      return "Réservation gratuite";
    }

    const yen = new Intl.NumberFormat("fr-FR").format(activity.yen);

    return `¥${yen} · environ ${euro(activity.yen / EXCHANGE_RATE)} / personne`;
  }

  if (activity.euro !== undefined) {
    const period = activity.eveningEuro !== undefined
      ? (evening ? "Soirée" : "Journée")
      : "";

    return `${period ? period + " · " : ""}${euro(getPrice(activity))} / personne`;
  }

  return "Prix à définir";
}

function setStatus(message, type = "") {
  statusElement.textContent = message;
  statusElement.className = "status " + type;
}

// Création des documents uniquement s'ils n'existent pas.
async function initializeActivityDocuments() {
  await Promise.all(
    ACTIVITIES.map(activity => {
      const ref = doc(db, COLLECTION_NAME, activity.id);

      return runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);

        if (!snapshot.exists()) {
          transaction.set(ref, {
            participants: [],
            reserved: false,
            updatedAt: serverTimestamp()
          });
        } else {
          const data = snapshot.data();

          // Migration des anciens compteurs numériques
          // vers la nouvelle liste de prénoms.
          if (!Array.isArray(data.participants)) {
            transaction.update(ref, {
              participants: [],
              reserved: false,
              updatedAt: serverTimestamp()
            });
          } else if (typeof data.reserved !== "boolean") {
            transaction.update(ref, {
              reserved: false,
              updatedAt: serverTimestamp()
            });
          }
        }
      });
    })
  );
}

// Écoute les changements Firestore et actualise l'affichage.
function listenToActivityDocuments() {
  const activitiesRef = collection(db, COLLECTION_NAME);

  unsubscribe = onSnapshot(
    activitiesRef,
    snapshot => {
      snapshot.forEach(document => {
        const data = document.data();
      
        counts[document.id] = {
          participants: Array.isArray(data.participants)
            ? data.participants
            : [],
          reserved: data.reserved === true,
          date: typeof data.date === "string" ? data.date : "",
          time: typeof data.time === "string" ? data.time : "",
          durationHours: Number(data.durationHours) || 0,
          durationMinutes: Number(data.durationMinutes) || 0
        };
      });

      render();
      setStatus("Compteurs synchronisés en temps réel.", "success");
    },
    error => {
      console.error("Erreur Firestore :", error);
      setStatus("Impossible de synchroniser les compteurs : " + error.message, "error");
    }
  );
}

// Modifie un compteur de manière transactionnelle.
// Deux clics simultanés ne peuvent pas écraser la modification de l'autre.
async function toggleParticipant(activityId, name) {
  if (!ACTIVITIES.some(activity => activity.id === activityId)) return;
  if (!PARTICIPANTS.includes(name)) return;

  const ref = doc(db, COLLECTION_NAME, activityId);

  try {
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);

      if (!snapshot.exists()) {
        throw new Error("Activité non initialisée.");
      }

      const current = snapshot.data().participants;

      if (!Array.isArray(current)) {
        throw new Error("Format de participants invalide.");
      }

      const updated = current.includes(name)
        ? current.filter(participant => participant !== name)
        : [...current, name];

      transaction.update(ref, {
        participants: updated,
        updatedAt: serverTimestamp()
      });
    });
  } catch (error) {
    console.error("Erreur de modification :", error);
    setStatus("Impossible de modifier la sélection : " + error.message, "error");
  }
}

async function toggleReservation(activityId) {
  if (!ACTIVITIES.some(activity => activity.id === activityId)) return;

  const ref = doc(db, COLLECTION_NAME, activityId);

  try {
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);

      if (!snapshot.exists()) {
        throw new Error("Activité non initialisée.");
      }

      const current = snapshot.data().reserved === true;

      transaction.update(ref, {
        reserved: !current,
        updatedAt: serverTimestamp()
      });
    });
  } catch (error) {
    console.error("Erreur de réservation :", error);
    setStatus("Impossible de modifier la réservation : " + error.message, "error");
  }
}

async function updateActivitySchedule(activityId, field, value) {
  if (!ACTIVITIES.some(activity => activity.id === activityId)) return;

  if (!["date", "time", "durationHours", "durationMinutes"].includes(field)) return;

if (field === "durationHours" || field === "durationMinutes") {
  value = Math.max(0, Math.min(
    field === "durationHours" ? 24 : 59,
    Number(value) || 0
  ));
}

  const ref = doc(db, COLLECTION_NAME, activityId);

  try {
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);

      if (!snapshot.exists()) {
        throw new Error("Activité non initialisée.");
      }

      transaction.update(ref, {
        [field]: value,
        updatedAt: serverTimestamp()
      });
    });
  } catch (error) {
    console.error("Erreur de planning :", error);
    setStatus("Impossible d'enregistrer la date : " + error.message, "error");
  }
}

function renderFilters() {
  filtersElement.innerHTML = CITIES.map(city => `
    <button
      type="button"
      class="filter-button"
      data-city="${escapeHTML(city)}"
      aria-pressed="${selectedCity === city}"
    >${escapeHTML(city)}</button>
  `).join("");
}


function renderActivities() {
  const visibleCities = CITIES.slice(1).filter(
    city => selectedCity === "Toutes" || selectedCity === city
  );

  activitiesElement.innerHTML = visibleCities.map(city => {
    const cityActivities = ACTIVITIES.filter(
      activity => activity.city === city
    );

    if (!cityActivities.length) return "";

    return `
      <h2 class="city-heading">${escapeHTML(city)}</h2>

      ${cityActivities.map(activity => {
        const selected = counts[activity.id]?.participants || [];
        const reserved = counts[activity.id]?.reserved === true;
        const hasPrice = activity.yen !== undefined || activity.euro !== undefined;
        const price = getPrice(activity);
        const total = price * selected.length;
        const individualPrice = getIndividualPriceText(activity);

        return `
          <article class="activity-card">

            <div class="activity-status ${activity.pending ? "wait" : ""}">
              ${activity.pending ? "⏳" : "✓"}
              ${escapeHTML(activity.status)}
            </div>

            <h3>${escapeHTML(activity.name)}</h3>

            <div class="activity-description">
              ${escapeHTML(activity.description)}
            </div>

            ${activity.eveningEuro !== undefined ? `
              <div class="activity-bottom">
                <div class="counter">
                  <button type="button" data-evening="false"
                    aria-pressed="${!evening}">Journée</button>
                  <button type="button" data-evening="true"
                    aria-pressed="${evening}">Soirée</button>
                </div>
              </div>
            ` : ""}

            <div class="participants-section">
              <div class="participants-heading">
                <strong>Qui est intéressé ?</strong>
                <span>${selected.length}/6 participants</span>
              </div>

              <div class="participants-grid">
                ${PARTICIPANTS.map(name => `
                  <label class="participant-option">
                    <input
                      type="checkbox"
                      data-activity="${activity.id}"
                      data-participant="${escapeHTML(name)}"
                      ${selected.includes(name) ? "checked" : ""}
                    >
                    <span>${escapeHTML(name)}</span>
                  </label>
                `).join("")}
              </div>
            </div>

<div class="activity-price">
  <div class="individual-price">
    <span>Prix du billet individuel</span>
    <strong>${individualPrice}</strong>
  </div>

  <div class="activity-total">
    <span>Coût estimé pour ${selected.length} participant${selected.length > 1 ? "s" : ""}</span>
    <strong>${hasPrice ? euro(total) : "Non disponible"}</strong>
  </div>
</div>

            
<div class="activity-schedule">
  <label>
    <span>Date prévue</span>
    <input
      type="date"
      data-schedule-date="${activity.id}"
      value="${counts[activity.id]?.date || ""}"
    >
  </label>

  <label>
    <span>Heure de début</span>
    <input
      type="time"
      data-schedule-time="${activity.id}"
      value="${counts[activity.id]?.time || ""}"
    >
  </label>

  <label>
    <span>Durée – heures</span>
    <input
      type="number"
      min="0"
      max="24"
      step="1"
      placeholder="0"
      data-duration-hours="${activity.id}"
      value="${counts[activity.id]?.durationHours || 0}"
    >
  </label>

  <label>
    <span>Durée – minutes</span>
    <input
      type="number"
      min="0"
      max="59"
      step="5"
      placeholder="0"
      data-duration-minutes="${activity.id}"
      value="${counts[activity.id]?.durationMinutes || 0}"
    >
  </label>
</div>


            <div class="reservation-section">
              <label class="reservation-option">
                <input
                type="checkbox"
                data-reservation="${activity.id}"
                ${reserved ? "checked" : ""}
                >
                <span>Réservation confirmée</span>
              </label>

              <span class="reservation-status ${reserved ? "confirmed" : ""}">
                ${reserved ? "✓ Réservation confirmée" : "À réserver"}
              </span>
            </div>

            ${activity.url ? `
              <div class="activity-bottom">
                <a class="booking-link"
                  href="${escapeHTML(activity.url)}"
                  target="_blank"
                  rel="noopener noreferrer">
                  Voir / réserver ↗
                </a>
              </div>
            ` : ""}

          </article>
        `;
      }).join("")}
    `;
  }).join("");
}

function renderParticipantCosts() {
  const container = $("participantCostsList");

  container.innerHTML = PARTICIPANTS.map(name => {
    let total = 0;
    let activityCount = 0;
    let unknownCount = 0;

    ACTIVITIES.forEach(activity => {
      const selected = counts[activity.id]?.participants || [];

      if (!selected.includes(name)) return;

      const hasPrice =
        typeof activity.yen === "number" ||
        typeof activity.euro === "number";

      if (!hasPrice) {
        unknownCount++;
        return;
      }

      total += getPrice(activity);
      activityCount++;
    });

    return `
      <div class="participant-cost-row">
        <div class="participant-cost-info">
          <strong>${escapeHTML(name)}</strong>
          <span>
            ${activityCount} activité${activityCount > 1 ? "s" : ""}
          </span>
          ${unknownCount > 0 ? `
            <small>
              + ${unknownCount} tarif${unknownCount > 1 ? "s" : ""} à confirmer
            </small>
          ` : ""}
        </div>

        <strong class="participant-cost-value">
          ${euro(total)}
        </strong>
      </div>
    `;
  }).join("");
}

function renderTotals() {
  let groupTotal = 0;

  ACTIVITIES.forEach(activity => {
    const selected = counts[activity.id]?.participants || [];
    const price = getPrice(activity);

    groupTotal += price * selected.length;
  });

  $("totalPerPerson").textContent = euro(
    groupTotal / MAX_PARTICIPANTS
  );

  $("totalGroup").textContent = euro(groupTotal);
}

function render() {
  renderFilters();
  renderActivities();
  renderParticipantCosts();
  renderTotals();
}

// Gestion des clics sur les filtres et les compteurs.
document.addEventListener("click", event => {
  const filter = event.target.closest("[data-city]");

  if (filter) {
    selectedCity = filter.dataset.city;
    render();
    return;
  }

  const eveningButton = event.target.closest("[data-evening]");

  if (eveningButton) {
    evening = eveningButton.dataset.evening === "true";
    render();
  }
});

document.addEventListener("change", event => {
  const participant = event.target.closest("[data-participant]");

  if (participant) {
    toggleParticipant(
      participant.dataset.activity,
      participant.dataset.participant
    );
    return;
  }

  const scheduleDate = event.target.closest("[data-schedule-date]");

  if (scheduleDate) {
    updateActivitySchedule(
      scheduleDate.dataset.scheduleDate,
      "date",
      scheduleDate.value
    );
    return;
  }

  const scheduleTime = event.target.closest("[data-schedule-time]");

  if (scheduleTime) {
    updateActivitySchedule(
      scheduleTime.dataset.scheduleTime,
      "time",
      scheduleTime.value
    );
    return;
  }

  const durationHours = event.target.closest("[data-duration-hours]");

if (durationHours) {
  updateActivitySchedule(
    durationHours.dataset.durationHours,
    "durationHours",
    durationHours.value
  );
  return;
}

const durationMinutes = event.target.closest("[data-duration-minutes]");

if (durationMinutes) {
  updateActivitySchedule(
    durationMinutes.dataset.durationMinutes,
    "durationMinutes",
    durationMinutes.value
  );
  return;
}

  const reservation = event.target.closest("[data-reservation]");

  if (reservation) {
    toggleReservation(reservation.dataset.reservation);
  }
});

// Thème partagé avec la page shopping.
const themeButton = $("theme");

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.textContent =
    theme === "dark" ? "☀️ Mode clair" : "🌙 Mode sombre";
}

let savedTheme = null;

try {
  savedTheme = localStorage.getItem("japon-theme");
} catch (error) {
  console.warn("Impossible de lire le thème sauvegardé.");
}

const initialTheme = savedTheme ||
  (window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light");

setTheme(initialTheme);

themeButton.addEventListener("click", () => {
  const nextTheme =
    document.documentElement.dataset.theme === "dark"
      ? "light"
      : "dark";

  setTheme(nextTheme);

  try {
    localStorage.setItem("japon-theme", nextTheme);
  } catch (error) {
    console.warn("Impossible de sauvegarder le thème.");
  }
});

// Démarrage Firebase.
async function start() {
  setStatus("Initialisation des compteurs partagés...");

  try {
    await initializeActivityDocuments();
    listenToActivityDocuments();
  } catch (error) {
    console.error("Initialisation Firebase impossible :", error);
    setStatus(
      "Erreur Firebase : " + error.message +
      ". Vérifie les règles Firestore et ta connexion.",
      "error"
    );
  }
}

render();
start();