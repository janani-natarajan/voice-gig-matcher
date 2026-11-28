# Voice-First Blue-Collar & Gig Work Matcher

A voice-first web application that lets informal sector workers (plumbers, carpenters, electricians, painters, etc.) register their availability by speaking naturally in English, Tamil, or Hindi—no typing or form-filling required. Spoken audio is transcribed and parsed into structured micro-profiles so local contractors can immediately filter and hire nearby workers.

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript, Browser Web Speech API
- **Backend:** Python (Flask), SQLite
- **AI Parsing:** NVIDIA NIM API (`meta/llama-3.1-8b-instruct`)
- **Containerization:** Docker & Docker Compose

## Environment Variables
Copy `.env.example` to `.env` and add your NVIDIA API key:
```env
NVIDIA_API_KEY=your_nvidia_api_key_here