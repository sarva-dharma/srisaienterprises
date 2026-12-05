# Sri Sai Enterprises (ಶ್ರೀ ಸಾಯಿ ಎಂಟರ್ ಪ್ರೈಸಸ್) - Version 3.01

## Overview
Version 3.01 is the dynamic, client-enabled architectural and civil drafting web application for Sri Sai Enterprises, backed by the Flask + SQLite API (`/api/*`).

### Key Architecture & Features
1. **5-Tab Single-Page Application (SPA)**:
   - `#services`: Interactive service tiles with search, category filtering, live Bengaluru Bylaw & Scrutiny Fee Estimator (`/api/jurisdictions`, `/api/jurisdictions/check`, `/api/calculator/estimate`), and published Zoning Updates (`/api/blogs`).
   - `#about`: Founder profile (S M Thyagaraja, Draftsman Civil) & Er. Prasanna Kumar, 37+ years heritage, and registration credentials.
   - `#locate-us`: Office address in Gayathrinagar (Opp. More Retail Store) and interactive Google Maps.
   - `#enquiry`: Online lead submission (`/api/leads`) + direct email and clipboard summary.
   - `#portal`: **Client Portal** — account registration (`/api/auth/register`), login (`/api/auth/login`), project intake form with rough sketch/site plan upload (`POST /api/client/projects`), and project status tracking (`GET /api/client/projects`).
2. **Simple English & Familiar Bengaluru Terms**:
   - e-Khata / e-Aasthi, Nambike Nakshe, PreDCR CAD blueprints, bank loan cost estimation, BBMP/GBA/BDA bylaws.
3. **Graceful Standalone Fallback**:
   - Works dynamically with the Flask backend on `srisaienterprises.net` / `portal.srisaienterprises.net`, and degrades cleanly in static preview mode.
