
import { db } from "./firebase-config.js";

import {
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const activities = [
  { id: "usj", name: "Universal Studios Japan", city: "Osaka" },
  { id: "osaka-haunted-castle", name: "Visite hantée du château d'Osaka", city: "Osaka" },
  { id: "umeda-sky", name: "Umeda Sky Building", city: "Osaka" },
  { id: "ebisu-wheel", name: "Grande roue Ebisu Tower", city: "Osaka" },
  { id: "uzumasa", name: "Uzumasa Kyoto Village", city: "Kyoto" },
  { id: "fuji-music-forest", name: "Kawaguchiko Music Forest Museum", city: "Mont Fuji" },
  { id: "chopsticks", name: "Atelier de baguettes", city: "Tokyo" },
  { id: "kyudo", name: "Kyūdō", city: "Tokyo" },
  { id: "vintage-ring", name: "Fabriquer une bague", city: "Tokyo" },
  { id: "sumo", name: "Spectacle de sumo", city: "Tokyo" },
  { id: "yakatabune", name: "Dîner-croisière Yakatabune", city: "Tokyo" },
  { id: "shibuya-sky", name: "Shibuya Sky", city: "Tokyo" },
  { id: "ghibli", name: "Musée Ghibli", city: "Tokyo" },
  { id: "pokemon-cafe", name: "Pokémon Café", city: "Tokyo" },
  { id: "teamlab", name: "teamLab", city: "Tokyo" }
];

const grid = document.getElementById("activityCalendarGrid");
const monthLabel = document.getElementById("activityMonth");
const detail = document.getElementById("activityCalendarDetail");

let confirmedActivities = [];
let currentMonth = new Date(2027, 1, 1);
let selectedDate = null;

const monthFormatter = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric"
});

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function formatDateKey(year, month, day) {
  return [
    year,
    String(month + 1).padStart(2, "0"),
    String(day).padStart(2, "0")
  ].join("-");
}

function renderDetail(date) {
  const events = confirmedActivities.filter(
    activity => activity.date === date
  );

  if (!events.length) {
    detail.innerHTML = "<p>Aucune activité confirmée ce jour.</p>";
    return;
  }

  detail.innerHTML = `
    <h4>
      ${new Intl.DateTimeFormat("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long"
      }).format(new Date(date + "T12:00:00"))}
    </h4>

    ${events.map(activity => `
      <article class="activity-calendar-event">
        <strong>${escapeHTML(activity.name)}</strong>
        <span>${escapeHTML(activity.city)}</span>
        ${activity.time
          ? `<span>🕒 ${escapeHTML(activity.time)}</span>`
          : ""}
        <span>
          👥 ${activity.participants.length} participant(s)
        </span>
      </article>
    `).join("")}
  `;
}

function renderCalendar() {
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  monthLabel.textContent = monthFormatter.format(currentMonth);

  const firstDay = new Date(year, month, 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let html = "";

  for (let i = 0; i < offset; i++) {
    html += `<div class="activity-calendar-day empty"></div>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = formatDateKey(year, month, day);

    const events = confirmedActivities.filter(
      activity => activity.date === date
    );

    html += `
      <button
        type="button"
        class="activity-calendar-day
          ${events.length ? "has-events" : ""}
          ${selectedDate === date ? "selected" : ""}"
        data-calendar-date="${date}"
      >
        <span>${day}</span>
        ${events.length
          ? `<small>${events.length} activité(s)</small>`
          : ""}
      </button>
    `;
  }

  grid.innerHTML = html;
}

function refreshCalendar() {
  renderCalendar();

  if (selectedDate) {
    renderDetail(selectedDate);
  }
}

grid.addEventListener("click", event => {
  const button = event.target.closest("[data-calendar-date]");

  if (!button) return;

  selectedDate = button.dataset.calendarDate;
  refreshCalendar();
});

document.getElementById("activityPrev").addEventListener("click", () => {
  currentMonth = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth() - 1,
    1
  );

  refreshCalendar();
});

document.getElementById("activityNext").addEventListener("click", () => {
  currentMonth = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth() + 1,
    1
  );

  refreshCalendar();
});

onSnapshot(
  collection(db, "activityParticipants"),
  snapshot => {
    confirmedActivities = [];

    snapshot.forEach(document => {
      const data = document.data();

      if (data.reserved !== true || !data.date) return;

      const activity = activities.find(
        item => item.id === document.id
      );

      if (!activity) return;

      confirmedActivities.push({
        ...activity,
        date: data.date,
        time: data.time || "",
        participants: Array.isArray(data.participants)
          ? data.participants
          : []
      });
    });

    confirmedActivities.sort((a, b) =>
      a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time)
    );

    refreshCalendar();
  },
  error => {
    console.error("Erreur calendrier :", error);
    detail.textContent = "Impossible de charger le planning.";
  }
);

renderCalendar();