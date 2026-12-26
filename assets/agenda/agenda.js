import { db } from "../firebase-config.js";

import {
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const TRIP_START = "2027-02-18";
const TRIP_END = "2027-03-10";

// Correspondance avec les identifiants de japon-activites.js.
const ACTIVITIES = {
  "usj": {
    name: "Universal Studios Japan (1 jour)",
    city: "Osaka"
  },
  "osaka-haunted-castle": {
    name: "Visite hantée du château d'Osaka",
    city: "Osaka"
  },
  "umeda-sky": {
    name: "Umeda Sky Building",
    city: "Osaka"
  },
  "ebisu-wheel": {
    name: "Grande roue Ebisu Tower",
    city: "Osaka"
  },
  "uzumasa": {
    name: "Uzumasa Kyoto Village",
    city: "Kyoto"
  },
  "fuji-music-forest": {
    name: "Kawaguchiko Music Forest Museum",
    city: "Mont Fuji"
  },
  "chopsticks": {
    name: "Atelier de baguettes et découvertes culturelles",
    city: "Tokyo"
  },
  "kyudo": {
    name: "Kyūdō : tir à l'arc japonais",
    city: "Tokyo"
  },
  "vintage-ring": {
    name: "Fabriquer une bague avec une pièce vintage",
    city: "Tokyo"
  },
  "sumo": {
    name: "Spectacle de sumo",
    city: "Tokyo"
  },
  "yakatabune": {
    name: "Dîner-croisière Yakatabune sur la Sumida",
    city: "Tokyo"
  },
  "shibuya-sky": {
    name: "Shibuya Sky",
    city: "Tokyo"
  },
  "ghibli": {
    name: "Musée Ghibli",
    city: "Tokyo"
  },
  "pokemon-cafe": {
    name: "Pokémon Café",
    city: "Tokyo"
  },
  "teamlab": {
    name: "teamLab",
    city: "Tokyo"
  }
};

const root = document.getElementById("travelAgendaRoot");

if (root) {
  let confirmedActivities = [];
  let selectedDate = TRIP_START;

  const dates = makeDates();

  function makeDates() {
    const result = [];
    const current = new Date(2027, 1, 18);
    const end = new Date(2027, 2, 10);

    while (current <= end) {
      const year = current.getFullYear();
      const month = String(current.getMonth() + 1).padStart(2, "0");
      const day = String(current.getDate()).padStart(2, "0");

      result.push(`${year}-${month}-${day}`);
      current.setDate(current.getDate() + 1);
    }

    return result;
  }

  function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function formatDate(date, options = {}) {
    return new Date(`${date}T12:00:00`).toLocaleDateString(
      "fr-FR",
      options
    );
  }

  function formatEndTime(activity) {
    if (!activity.time) return "";
  
    const duration =
      activity.durationHours * 60 + activity.durationMinutes;
  
    if (duration <= 0) return "";
  
    const [hours, minutes] = activity.time.split(":").map(Number);
  
    if (
      !Number.isInteger(hours) ||
      !Number.isInteger(minutes) ||
      hours < 0 ||
      hours > 23 ||
      minutes < 0 ||
      minutes > 59
    ) {
      return "";
    }
  
    const totalMinutes = hours * 60 + minutes + duration;
  
    const endHours = Math.floor((totalMinutes % 1440) / 60);
    const endMinutes = totalMinutes % 60;
    const nextDay = Math.floor(totalMinutes / 1440);
  
    const formattedTime =
      `${String(endHours).padStart(2, "0")}:` +
      `${String(endMinutes).padStart(2, "0")}`;
  
    return nextDay > 0
      ? `${formattedTime} (+${nextDay} jour${nextDay > 1 ? "s" : ""})`
      : formattedTime;
  }

  function getDayActivities() {
    return confirmedActivities
      .filter(activity => activity.date === selectedDate)
      .sort((a, b) => {
        return (a.time || "99:99").localeCompare(b.time || "99:99");
      });
  }

  function render() {
    const dayActivities = getDayActivities();
    const selectedIndex = dates.indexOf(selectedDate);

    root.innerHTML = `
      <div class="ta-heading">
        <div>
          <p class="ta-eyebrow">六人の旅 · JAPON 2027</p>
          <h2>Agenda du voyage</h2>
          <p>
            Du 18 février au 10 mars 2027
            · Activités avec réservation confirmée
          </p>
        </div>

        <span class="ta-confirmed-count">
          ${confirmedActivities.length} activité(s) confirmée(s)
        </span>
      </div>

      <div class="ta-date-strip">
        ${dates.map(date => {
          const count = confirmedActivities.filter(
            activity => activity.date === date
          ).length;

          return `
            <button
              type="button"
              class="ta-date ${date === selectedDate ? "active" : ""}"
              data-date="${date}"
              aria-pressed="${date === selectedDate}"
            >
              <span>
                ${formatDate(date, { weekday: "short" })}
              </span>

              <strong>
                ${formatDate(date, { day: "numeric" })}
              </strong>

              <small>
                ${date.slice(5, 7) === "02" ? "FÉV." : "MARS"}
              </small>

              ${count ? `<i>${count}</i>` : ""}
            </button>
          `;
        }).join("")}
      </div>

      <div class="ta-day-nav">
        <button
          type="button"
          data-action="previous"
          ${selectedIndex === 0 ? "disabled" : ""}
        >
          ← Précédent
        </button>

        <h3>
          ${formatDate(selectedDate, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
          })}
        </h3>

        <button
          type="button"
          data-action="next"
          ${selectedIndex === dates.length - 1 ? "disabled" : ""}
        >
          Suivant →
        </button>
      </div>

      <div class="ta-timeline">
        <div class="ta-list-heading">
          <strong>Activités de la journée</strong>
          <span>${dayActivities.length} confirmée(s)</span>
        </div>

        ${
          dayActivities.length
            ? `
              <div class="ta-events">
                ${dayActivities.map(activity => `
                  <article class="ta-event type-activity">
<div class="ta-time">
  <strong>
    ${activity.time
      ? escapeHTML(activity.time)
      : "— —"}
  </strong>

  <span>
    ${activity.time ? "Heure de début" : "Horaire à définir"}
  </span>

  ${
    formatEndTime(activity)
      ? `
        <span class="ta-end-time">
          Fin : ${escapeHTML(formatEndTime(activity))}
        </span>
      `
      : ""
  }
</div>

                    <div class="ta-event-card">
                      <span class="ta-event-meta">
                        ${escapeHTML(activity.city)}
                        · Réservation confirmée
                      </span>

                      <strong>${escapeHTML(activity.name)}</strong>

                      <p>
  Durée :
  ${
    activity.durationHours || activity.durationMinutes
      ? [
          activity.durationHours
            ? `${activity.durationHours} h`
            : "",
          activity.durationMinutes
            ? `${activity.durationMinutes} min`
            : ""
        ].filter(Boolean).join(" ")
      : "Non renseignée"
  }
</p>

<p>
  ${activity.participants.length}/6 participants :
  ${activity.participants.length
    ? escapeHTML(activity.participants.join(", "))
    : "aucun participant renseigné"}
</p>
                    </div>
                  </article>
                `).join("")}
              </div>
            `
            : `
              <div class="ta-empty">
                <strong>Aucune réservation confirmée</strong>
                <p>
                  Les activités apparaîtront ici dès que leur réservation
                  sera confirmée sur la page des activités à réserver.
                </p>
              </div>
            `
        }
      </div>

      <p class="ta-source-note">
        Agenda synchronisé automatiquement avec la page
        <a href="/japon-activites.html">Activités à réserver</a>.
        Seules les réservations confirmées sont affichées.
      </p>
    `;
  }

  root.addEventListener("click", event => {
    const dateButton = event.target.closest("[data-date]");

    if (dateButton) {
      selectedDate = dateButton.dataset.date;
      render();
      return;
    }

    const actionButton = event.target.closest("[data-action]");

    if (!actionButton) return;

    const index = dates.indexOf(selectedDate);

    if (actionButton.dataset.action === "previous" && index > 0) {
      selectedDate = dates[index - 1];
      render();
    }

    if (
      actionButton.dataset.action === "next" &&
      index < dates.length - 1
    ) {
      selectedDate = dates[index + 1];
      render();
    }
  });

  // Écoute directement les réservations de la page d'activités.
  onSnapshot(
    collection(db, "activityParticipants"),
    snapshot => {
      confirmedActivities = [];

      snapshot.forEach(document => {
        const data = document.data();
        const activity = ACTIVITIES[document.id];

        // Une activité doit être confirmée et avoir une date.
        if (data.reserved !== true || !data.date || !activity) {
          return;
        }

        // L'agenda ne couvre que les dates du voyage.
        if (data.date < TRIP_START || data.date > TRIP_END) {
          return;
        }

        confirmedActivities.push({
          id: document.id,
          name: activity.name,
          city: activity.city,
          date: data.date,
          time: typeof data.time === "string" ? data.time : "",
          durationHours: Number(data.durationHours) || 0,
          durationMinutes: Number(data.durationMinutes) || 0,
          participants: Array.isArray(data.participants)
            ? data.participants
            : []
        });
      });

      confirmedActivities.sort((a, b) =>
        a.date.localeCompare(b.date) ||
        (a.time || "99:99").localeCompare(b.time || "99:99")
      );

      render();
    },
    error => {
      console.error("Erreur de synchronisation de l'agenda :", error);

      root.innerHTML = `
        <p class="ta-error">
          Impossible de charger les réservations confirmées.
          Vérifie la connexion Firebase.
        </p>
      `;
    }
  );

  render();
}