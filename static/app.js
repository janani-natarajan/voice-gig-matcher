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

const openSignInBtn = document.getElementById("openSignInBtn");
const signOutBtn = document.getElementById("signOutBtn");
const signInModal = document.getElementById("signInModal");
const closeSignInBtn = document.getElementById("closeSignInBtn");
const signInForm = document.getElementById("signInForm");
const userNameInput = document.getElementById("userNameInput");
const userPhoneInput = document.getElementById("userPhoneInput");
const signInError = document.getElementById("signInError");

const langPills = document.querySelectorAll(".lang-pill");
const filterChips = document.querySelectorAll(".chip");

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

let selectedLang = "en-IN";
let currentUser = JSON.parse(localStorage.getItem("niraUser") || "null");

const SAMPLES = {
  "en-IN": '"I am a plumber available for the next 2 days in Velachery"',
  "ta-IN": '"நான் வேளச்சேரியில் எலக்ட்ரீஷியன், நாளை வேலைக்கு வர முடியும்"',
  "hi-IN": '"मैं एक बढ़ई हूँ, अगले 3 दिन के लिए उपलब्ध हूँ"'
};

function updateSignInUI() {
  if (currentUser) {
    openSignInBtn.textContent = `${currentUser.name} (${currentUser.phone})`;
    signOutBtn.classList.remove("hidden");
  } else {
    openSignInBtn.textContent = "Sign In";
    signOutBtn.classList.add("hidden");
  }
}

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

// Sign-In Modal handlers
openSignInBtn.addEventListener("click", () => {
  if (currentUser) {
    userNameInput.value = currentUser.name;
    userPhoneInput.value = currentUser.phone;
  }
  signInError.classList.add("hidden");
  signInModal.classList.remove("hidden");
});

signOutBtn.addEventListener("click", () => {
  localStorage.removeItem("niraUser");
  currentUser = null;
  userNameInput.value = "";
  userPhoneInput.value = "";
  updateSignInUI();
  showToast("Signed out successfully.");
});

closeSignInBtn.addEventListener("click", () => {
  signInModal.classList.add("hidden");
});

signInModal.addEventListener("click", (e) => {
  if (e.target === signInModal) {
    signInModal.classList.add("hidden");
  }
});

signInForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  signInError.classList.add("hidden");

  const name = userNameInput.value.trim();
  const phone = userPhoneInput.value.trim();

  try {
    const res = await fetch("/api/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone })
    });
    const data = await res.json();

    if (!res.ok) {
      signInError.textContent = data.error || "Sign-in failed.";
      signInError.classList.remove("hidden");
      return;
    }

    currentUser = data;
    localStorage.setItem("niraUser", JSON.stringify(currentUser));
    updateSignInUI();
    signInModal.classList.add("hidden");
    showToast(`Signed in as ${currentUser.name}`);
  } catch {
    signInError.textContent = "Network error. Please try again.";
    signInError.classList.remove("hidden");
  }
});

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
  const safeName = (w.name || "Anonymous").replace(/'/g, "\\'");
  const safePhone = (w.phone || "Not provided").replace(/'/g, "\\'");
  return `
    <div class="worker-card">
      <div class="card-top">
        <span class="role-badge">${w.role}</span>
        <span class="lang-tag">${w.language}</span>
      </div>
      <div class="card-meta">
        <span><strong>Name:</strong> ${w.name || "Anonymous"}</span>
        <span><strong>Phone:</strong> ${w.phone || "Not provided"}</span>
        <span><strong>Location:</strong> ${w.location}</span>
        <span><strong>Available:</strong> ${w.availability}</span>
      </div>
      <div class="transcript-quote">"${w.transcript}"</div>
      <button class="hire-btn" onclick="hireWorker('${safeName}', '${safePhone}')">
        Call &amp; Hire Now (${w.phone || "No phone"})
      </button>
    </div>
  `;
}

window.hireWorker = (name, phone) => {
  if (phone && phone !== "Not provided") {
    showToast(`Calling ${name} at ${phone}...`);
    window.location.href = `tel:${phone}`;
  } else {
    showToast(`${name} has not added a phone number yet.`);
  }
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
  if (!currentUser) {
    showToast("Please sign in with your name & mobile number first.");
    signInModal.classList.remove("hidden");
    return;
  }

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
        body: JSON.stringify({
          transcript,
          language: selectedLang,
          name: currentUser.name,
          phone: currentUser.phone
        })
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

      showToast(`Registered ${data.name} (${data.role}) in ${data.location}`);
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

updateSignInUI();
loadWorkers();