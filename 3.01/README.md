# Sri Sai Enterprises (ಶ್ರೀ ಸಾಯಿ ಎಂಟರ್ ಪ್ರೈಸಸ್) - Version 3.01

## Overview
Version 3.01 is the dynamic, user-enabled architectural and civil drafting web application for Sri Sai Enterprises (`srisaienterprises.net`), built on the clean 2.04/2.05 design and connected to the Flask + SQLite backend (`/api/*`).

### Key Architecture & Features:
1. **5-Tab Single-Page Application (SPA)**:
   - `#services`: Interactive service tiles, search/category filtering, Live Bengaluru Bylaw & Fee Estimator (`/api/jurisdictions`, `/api/jurisdictions/check`, `/api/calculator/estimate`), and Dynamic Zoning Updates (`/api/blogs`).
   - `#about`: Founder profile (S M Thyagaraja, Draftsman Civil) & Structural Engineer (Er. Prasanna Kumar), 37+ years heritage, and registration credentials.
   - `#locate-us`: Office address in Gayathrinagar (Opp. More Retail Store), Namma Metro access, and interactive Google Maps.
   - `#enquiry`: Direct contact channels + Online Enquiry submission (`/api/leads`) with Email & Clipboard fallbacks.
   - `#portal`: **Client Portal** — Account Registration (`/api/auth/register`), Login (`/api/auth/login`), New Project Setup (service type, location, authority, Khata type, plot size, description, and rough sketch/CAD upload via `POST /api/client/projects`), and My Submitted Projects tracker (`/api/client/projects`).
2. **Simple English & Familiar Bengaluru Terms**:
   - Everyday terms (e-Khata / e-Aasthi, Nambike Nakshe, PreDCR CAD blueprints, bank loan cost estimation, BBMP/BDA bylaws).
   - Clear layman explanations on every service tile.
3. **No WhatsApp Requirement**:
   - Replaced entirely with direct click-to-call phone buttons (`94480 54185` / `080 23325509`), direct email (`smthyagaraj@gmail.com`), and an enquiry form.
4. **Local Development**:
   - Running locally at `http://localhost:8085`.
5. **GitHub Pages Ready**:
   - Completely standalone static HTML, CSS, and JS with zero server build dependencies.
