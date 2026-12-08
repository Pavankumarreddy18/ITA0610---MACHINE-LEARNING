# CourseAllot — AI-Powered Course Selection & Seat Allotment

A modular, responsive web application built from `courseallot (4).html` that predicts student course eligibility using a dual client-side Random Forest Classifier (100 CART trees) and automates preference-based seat allotment.

## Project Structure

- `index.html` — Application shell, header navigation, and decision-support footer
- `css/styles.css` — Responsive design system and dashboard layouts
- `js/ml.js` — Random Forest engine (`synth`, `build`, `pr`, `train`, `trainAsync`) with group-aware splits and dual full / no-CS forests
- `js/store.js` — Persistent `localStorage` state, SHA-256 hashing, CSV dataset parser, allotment engine, and CSV report exporters
- `js/views.js` — HTML view renderers for Home, Student Auth, Student Dashboard, and Admin Console
- `js/app.js` — Hash router, event controller, drag-and-drop CSV upload, and asynchronous training orchestration

## Running the Website

Because the app uses standard script loading with zero build steps, you can run it in either of two ways:

1. **Direct Open:** Open `index.html` directly in any modern browser.
2. **Local Static Server:**
   ```bash
   npx serve .
   ```
   or
   ```bash
   python -m http.server 8080
   ```

## Default Admin Credentials

- **Username:** `admin`
- **Password:** `Admin@12345`
