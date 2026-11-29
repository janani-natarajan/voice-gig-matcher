const micBtn = document.getElementById("micBtn");
const micLabel = document.getElementById("micLabel");
const statusBox = document.getElementById("statusBox");
const statusEl = document.getElementById("status");
const extractedCard = document.getElementById("extractedCard");
const extRole = document.getElementById("extRole");
const extLoc = document.getElementById("extLoc");
const extAvail = document.getElementById("extAvail");
const samplePhrase = document.getElementById("samplePhrase");

const searchEl = document.getElementById("search");
const workerList = document.getElementById("workerList");
const workerCount = document.getElementById("workerCount");
const toastEl = document.getElementById("toast");

const langPills = document.querySelectorAll(".lang-pill");
const filterChips = document.querySelectorAll(".chip");

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

let selectedLang = "en-IN";

const SAMPLES = {
  "en-IN": '"I am a plumber available for the next 2 days in Velachery"',
  "ta-IN": '"நான் வேளச்சேரியில் எலக்ட்ரீஷியன், நாளை வேலைக்கு வர முடியும்"',
  "hi-IN": '"मैं एक बढ़ई हूँ, अगले 3 दिन के लिए उपलब्ध हूँ"'
};

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  setTimeout(() => toastEl.classList.add("hidden"), 3200);
}

function setStatus(message, isError = false) {
  statusBox.classList.remove("hidden");
  statusBox.classList.toggle("error", isError);
  statusEl.textContent = message;
}

// Language selector
langPills.forEach((pill) => {
  pill.addEventListener("click", () => {
    langPills.forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    selectedLang = pill.dataset.lang;
    samplePhrase.textContent = SAMPLES[selectedLang];
  });
});

// Contractor quick-filter chips
filterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    filterChips.forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    searchEl.value = chip.dataset.filter;
    loadWorkers();
  });
});

function renderWorkerCard(w) {
  return `
    <div class="worker-card">
      <div class="card-top">
        <span class="role-badge">${w.role}</span>
        <span class="lang-tag">${w.language}</span>
      </div>
      <div class="card-meta">
        <span><strong>Location:</strong> ${w.location}</span>
        <span><strong>Available:</strong> ${w.availability}</span>
      </div>
      <div class="transcript-quote">"${w.transcript}"</div>
      <button class="hire-btn" onclick="hireWorker('${w.role.replace(/'/g, "\\'")}', '${w.location.replace(/'/g, "\\'")}')">
        Call &amp; Hire Now
      </button>
    </div>
  `;
}

window.hireWorker = (role, location) => {
  showToast(`Connecting you to ${role} in ${location}...`);
};

async function loadWorkers() {
  const q = encodeURIComponent(searchEl.value.trim());
  const res = await fetch(`/api/workers?role=${q}`);
  const workers = await res.json();

  workerCount.textContent = workers.length;

  if (!workers.length) {
    workerList.innerHTML = `
      <div class="empty-state">
        No matching workers yet.<br/>Use the voice button on the left to register one!
      </div>
    `;
    return;
  }
  workerList.innerHTML = workers.map(renderWorkerCard).join("");
}

micBtn.addEventListener("click", () => {
  if (!SpeechRecognition) {
    setStatus("Web Speech API is not supported in this browser. Please open in Google Chrome.", true);
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = selectedLang;
  recognition.interimResults = false;

  micBtn.classList.add("recording");
  micLabel.textContent = "Listening... Speak now";
  extractedCard.classList.add("hidden");
  setStatus("Listening to your voice...");

  recognition.onresult = async (event) => {
    const transcript = event.results[0][0].transcript;
    setStatus(`Heard: "${transcript}" — Structuring with AI...`);

    try {
      const res = await fetch("/api/voice-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript, language: selectedLang })
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus(data.error || "Could not process voice profile.", true);
        return;
      }

      setStatus("Profile registered and live for contractors!");
      extRole.textContent = data.role;
      extLoc.textContent = data.location;
      extAvail.textContent = data.availability;
      extractedCard.classList.remove("hidden");

      showToast(`Registered ${data.role} in ${data.location}`);
      loadWorkers();
    } catch (err) {
      setStatus("Network error while contacting backend.", true);
    }
  };

  recognition.onerror = (e) => {
    setStatus(`Microphone error: ${e.error}. Please try again.`, true);
  };

  recognition.onend = () => {
    micBtn.classList.remove("recording");
    micLabel.textContent = "Tap & Speak";
  };

  recognition.start();
});

searchEl.addEventListener("input", () => {
  filterChips.forEach((c) => c.classList.remove("active"));
  loadWorkers();
});

loadWorkers();