# LoginLens

**Adaptive Identity Threat Intelligence & Digital Twin**

[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-4.x-lightgrey.svg)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6.x-2D374B.svg)](https://prisma.io/)
[![SQLite](https://img.shields.io/badge/SQLite-3-blue.svg)](https://sqlite.org/)
[![Python](https://img.shields.io/badge/Python-3.11+-yellow.svg)](https://python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110-009688.svg)](https://fastapi.tiangolo.com/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

---

## 🎯 Project Overview

**LoginLens** is an AI-powered identity security platform designed for Security Operations Center (SOC) analysts. It implements a complete **Detect → Explain → Experiment → Recommend** workflow for authentication threat intelligence.

### Core Problem

Organizations face increasing identity-based attacks (credential stuffing, password spraying, account takeover). Traditional SIEMs generate alerts but lack:
- **Explainability** – Why is this login suspicious?
- **Counterfactual reasoning** – What if the device was familiar? What if the time was normal?
- **Investigation workflow** – From alert to decision with full audit trail
- **Reproducible assessments** – Same evidence + same engine = same score, always

### Solution

LoginLens provides:
1. **Rule-based Detection Engine** – Transparent, configurable, deterministic scoring
2. **Explainable Risk Analysis** – Evidence breakdown, missing evidence, legitimate explanations
3. **Counterfactual Identity Risk Engine** – Isolated simulations on deep-copied evidence
4. **Recommendation Engine** – Proportionate, advisory next steps
5. **Investigation Management** – Full case lifecycle with timeline and audit logs
6. **ML Enrichment** – Optional Isolation Forest anomaly detection (never replaces rules)

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        LoginLens Platform                       │
├─────────────────┬─────────────────┬─────────────────────────────┤
│    Frontend     │    Backend      │       ML Service            │
│   (React 18)    │  (Express.js)   │      (FastAPI)              │
│                 │                 │                             │
│ • Dashboard     │ • REST API      │ • Isolation Forest          │
│ • Events        │ • Auth (JWT)    │ • Anomaly Scoring           │
│ • Detections    │ • RBAC          │ • Model Versioning          │
│ • Risk Explain  │ • Rate Limit    │ • Health/Info Endpoints     │
│ • Counterfactual│ • Audit Log     │                             │
│ • Investigations│ • Prisma ORM    │                             │
│ • Analytics     │ • SQLite        │                             │
└─────────────────┴─────────────────┴─────────────────────────────┘
```

### Data Flow

```
Login Event → Ingestion → Context Building → Rule Engine → Risk Assessment
                                                    ↓
                              ┌─────────────────────┼─────────────────────┐
                              ↓                     ↓                     ↓
                        Explanation           Counterfactual          Recommendations
                        (Evidence,            Simulation Lab          (Advisory)
                         Missing,              (What-if Analysis)      
                         Legitimate)                                         
                              ↓                     ↓                     ↓
                        Investigation ──────────────────────────────────────→
                        (Case Management, Timeline, Decisions, Audit)
```

---

## ✨ Core Features

### 1. Detection Engine (Rules v1.0.0)
| Signal | Weight | Description |
|--------|--------|-------------|
| Repeated Failed Attempts | +30 | ≥3 failures in 30 min |
| Success After Failures | +20 | Successful login after ≥3 failures |
| Unfamiliar Device | +20 | Device not seen for user |
| Unfamiliar Location | +15 | Location outside user history |
| Unusual Login Time | +12 | Outside 06:00–22:00 UTC |
| Unusual Frequency | +10 | ≥6 events in 60 min |
| Verified Identity | -20 | Independent verification |
| Strong Authentication | -8 | MFA/WebAuthn used |
| Familiar Device | -10 | Known, trusted device |

**Classification**: LOW (0–24) • MODERATE (25–49) • HIGH (50–74) • CRITICAL (75–100)

### 2. Explainable Risk Analysis
- **Positive Evidence** – Risk-increasing signals with contributions
- **Negative Evidence** – Risk-reducing signals
- **Missing Evidence** – What we don't know (explicitly not proof of compromise)
- **Legitimate Explanations** – Benign reasons for suspicious patterns
- **Triggered Rules** – Detection rules with evidence
- **Reproducibility Proof** – Recomputed score matches stored score

### 3. Counterfactual Lab
- Select any risk assessment
- Modify evidence fields (failures, device, location, time, MFA, etc.)
- Run isolated simulation on deep-copied evidence
- Compare original vs simulated scores side-by-side
- View changed signals and interpretation
- Link simulations to investigations
- **Guarantee**: Original events and assessments never modified

### 4. Investigation Management
- Case creation from assessments
- Status workflow: OPEN → UNDER_INVESTIGATION → ESCALATED/RESOLVED/CLOSED
- Analyst notes with timestamps
- Recommendations linked to case
- Simulations linked to case
- Full audit timeline (ALERT_DETECTED, ASSESSMENT_GENERATED, NOTE_ADDED, DECISION_RECORDED, SIMULATION_PERFORMED)
- Final decisions: BENIGN_CONFIRMED, COMPROMISE_CONFIRMED, INCONCLUSIVE, ESCALATED

### 5. Analytics & Reporting
- Authentication trends (daily)
- Risk distribution
- Detection frequency by rule
- Device familiarity statistics
- Investigation outcomes
- Simulation statistics
- **Detection Performance** – Rule baseline vs ML model vs synthetic ground truth
- CSV/PDF export

---

## 🛠️ Technology Stack

### Frontend
- **React 18** with **Vite**
- **Tailwind CSS** – Dark SOC theme (#0B1120 background, blue/cyan accents)
- **React Router DOM** – SPA navigation
- **Axios** – API client with interceptors
- **Recharts** – Responsive visualizations
- **Lucide React** – Consistent iconography

### Backend
- **Node.js 18+** / **Express 4**
- **Prisma 6** ORM with **SQLite**
- **JWT** authentication with bcrypt
- **Zod** request validation
- **Helmet** + **CORS** + **Rate Limiting**
- **PDFKit** for report generation

### ML Service (Optional)
- **Python 3.11+** / **FastAPI**
- **scikit-learn** Isolation Forest
- **pandas** / **numpy** for feature engineering
- **joblib** for model persistence

### Testing
- **Jest** + **Supertest** (backend)
- **Vitest** (frontend)

---

## 📁 Project Structure

```
LoginLens/
├── frontend/                    # React application
│   ├── src/
│   │   ├── components/         # Reusable UI components
│   │   │   ├── common/         # Button, Card, Table, Modal, Badges, Forms
│   │   │   └── Layout.jsx      # Sidebar + top bar layout
│   │   ├── pages/              # Page components
│   │   │   ├── LoginPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── EventsPage.jsx
│   │   │   ├── DetectionsPage.jsx
│   │   │   ├── RiskExplanationPage.jsx
│   │   │   ├── CounterfactualLabPage.jsx
│   │   │   ├── RecommendationsPage.jsx
│   │   │   ├── InvestigationsPage.jsx
│   │   │   ├── AnalyticsPage.jsx
│   │   │   └── SettingsPage.jsx
│   │   ├── context/            # React context (Auth)
│   │   ├── services/           # API client
│   │   ├── utils/              # Helpers (formatters, classNames)
│   │   ├── App.jsx             # Routes + ProtectedRoute
│   │   ├── main.jsx            # Entry point
│   │   └── index.css           # Tailwind + custom styles
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── package.json
│
├── backend/                     # Express API
│   ├── prisma/
│   │   ├── schema.prisma       # 13 models
│   │   ├── seed.js             # 3,056 synthetic events, 72 users
│   │   └── dev.db              # SQLite database
│   ├── src/
│   │   ├── config/             # env, prisma, scoringConfig
│   │   ├── controllers/        # Route handlers
│   │   ├── middleware/         # auth, rateLimit, errorHandler, validate
│   │   ├── routes/             # API route definitions
│   │   ├── services/           # Business logic
│   │   │   ├── scoringEngine.js      # Pure rule engine
│   │   │   ├── explanationService.js # Explainability
│   │   │   ├── simulationService.js  # Counterfactual engine
│   │   │   ├── recommendationService.js
│   │   │   ├── investigationService.js
│   │   │   ├── analyticsService.js
│   │   │   ├── contextService.js     # Evidence building
│   │   │   ├── eventService.js       # Event ingestion
│   │   │   ├── riskService.js        # Assessment persistence
│   │   │   ├── authService.js        # JWT auth
│   │   │   ├── auditService.js       # Audit logging
│   │   │   └── mlClient.js           # ML service client
│   │   ├── utils/              # asyncHandler, errors, query
│   │   ├── app.js              # Express app setup
│   │   └── server.js           # Entry point
│   ├── tests/                  # Jest + Supertest
│   │   ├── scoringEngine.test.js
│   │   ├── explanationService.test.js
│   │   ├── simulationService.test.js
│   │   └── api.test.js
│   ├── package.json
│   ├── jest.config.js
│   └── .env
│
├── ml-service/                  # Python FastAPI service
│   ├── app/
│   │   ├── main.py             # FastAPI app
│   │   ├── config.py           # Pydantic settings
│   │   ├── features.py         # Feature engineering
│   │   ├── train.py            # Model training
│   │   └── predict.py          # Inference
│   ├── models/                 # Saved model + metrics
│   ├── datasets/
│   │   └── training_data.csv   # 3,056 feature rows
│   ├── requirements.txt
│   └── .env.example
│
├── docs/                        # Documentation (to be added)
└── README.md                    # This file
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js 18+**
- **Python 3.11+** (for ML service)
- **npm** or **yarn**

### 1. Backend Setup

```bash
cd backend
npm install

# Copy environment file
cp .env.example .env
# Edit .env with your secrets (JWT_SECRET, etc.)

# Generate Prisma client & push schema
npx prisma generate
npx prisma db push

# Seed synthetic data (72 users, 3,056 events, assessments, simulations)
npm run seed

# Start development server
npm run dev
# → http://localhost:4000
```

### 2. Frontend Setup

```bash
cd frontend
npm install

# Start Vite dev server (proxies /api to backend)
npm run dev
# → http://localhost:5173
```

### 3. ML Service (Optional)

```bash
cd ml-service

# Create virtual environment
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Copy environment
cp .env.example .env

# Train model on synthetic data
python -m app.train
# → Creates models/isolation_forest.joblib + metrics.json

# Start service
python -m app.main
# → http://localhost:8000

# Enable in backend .env:
# ML_ENABLED=true
# ML_SERVICE_URL=http://127.0.0.1:8000
```

### 4. Login Credentials (Seeded)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@loginlens.io | Admin@12345 |
| Analyst | analyst@loginlens.io | Analyst@12345 |
| Viewer | viewer@loginlens.io | Viewer@12345 |

---

## 🔌 API Reference

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Analyst login (returns JWT) |
| POST | `/api/auth/logout` | Logout (audit only) |
| GET | `/api/auth/me` | Current analyst info |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/summary` | KPIs, charts, recent alerts/investigations |

### Events
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/events` | Paginated, filterable event list |
| GET | `/api/events/:id` | Event detail + assessment + related events |
| POST | `/api/events` | Ingest new event (Admin/Analyst) |

### Detections
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/detections` | Paginated detection list |
| GET | `/api/detections/:id` | Detection detail |

### Risk & Explanation
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/risk/:eventId` | Risk assessment + reproducibility proof |
| GET | `/api/risk/:eventId/explanation` | Full explainable analysis |

### Simulations
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/simulations` | Create counterfactual simulation |
| GET | `/api/simulations` | List simulations |
| GET | `/api/simulations/:id` | Simulation detail + evidence comparison |

### Recommendations
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/recommendations` | List with filters |
| PATCH | `/api/recommendations/:id` | Update status (accept/reject/complete) |

### Investigations
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/investigations` | List with filters |
| POST | `/api/investigations` | Create from assessment |
| GET | `/api/investigations/:id` | Full case detail + timeline |
| POST | `/api/investigations/:id/notes` | Add analyst note |
| PATCH | `/api/investigations/:id` | Update status/assignment |
| POST | `/api/investigations/:id/decision` | Record final decision |

### Analytics & Reports
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/analytics/summary` | All analytics data |
| GET | `/api/reports/summary` | Summary for reporting |
| GET | `/api/reports/export` | CSV/PDF export |

### Settings
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/settings/scoring` | Scoring configuration |
| GET | `/api/settings/audit` | Audit log (Admin) |
| GET | `/api/system/health` | System health + counts |
| GET | `/api/users` | User directory |
| GET | `/api/analysts` | Analyst accounts |

---

## 🧪 Testing

### Backend Tests
```bash
cd backend
npm test
# Runs Jest with Supertest against test database
```

### Test Coverage
- ✅ Scoring engine (classification, weights, determinism, clamping)
- ✅ Explanation service (missing evidence, legitimate explanations, reproducibility)
- ✅ Simulation service (validation, isolation guarantee, interpretation)
- ✅ API integration (auth, RBAC, all endpoints, rate limiting)

### Frontend Tests
```bash
cd frontend
npm test
# Runs Vitest
```

---

## 📊 Synthetic Data

The seed script generates a realistic demonstration dataset:

- **72 users** across 10 departments
- **180 devices** (mix of familiar/unfamiliar)
- **3,056 authentication events** over 45 days
- **6 scenarios** with ground-truth labels:
  - NORMAL (2,834) – Routine authentications
  - REPEATED_FAILURE_ATTACK (70) – Credential stuffing
  - SUSPICIOUS_SEQUENCE (83) – Failures + success + device/location change
  - FORGOTTEN_PASSWORD (53) – Legitimate retry pattern
  - NEW_DEVICE (9) – New laptop/phone
  - UNUSUAL_TIME (7) – After-hours login

**Labels are stored for evaluation only** – never exposed to detection engine.

### Evaluation Metrics (Synthetic)
| Detector | Precision | Recall | F1 | FPR | Threshold |
|----------|-----------|--------|-----|-----|-----------|
| Rule Engine | ~0.85 | ~0.78 | ~0.81 | ~0.08 | Score ≥ 50 |
| Isolation Forest | varies | varies | varies | varies | Anomaly flag |

> ⚠️ **Disclaimer**: Metrics computed on synthetic data. Not production performance claims.

---

## 🔒 Security

- **Password Hashing**: bcryptjs (12 rounds)
- **JWT**: HS256, 8h expiry, issuer validation
- **RBAC**: ADMIN / ANALYST / VIEWER roles
- **Rate Limiting**: 300 req/min general, 10/min auth
- **Headers**: Helmet (CSP, HSTS, X-Frame-Options)
- **CORS**: Allow-list from env
- **Input Validation**: Zod schemas on all endpoints
- **Error Handling**: No stack traces in production
- **Audit Logging**: All analyst actions recorded
- **Data Minimization**: Synthetic data only, no real accounts

---

## 🎓 Academic Context

This project was developed as a **final-year capstone project** demonstrating:

1. **Full-stack development** – React, Express, database, ML service
2. **Cybersecurity engineering** – Identity threat detection, investigation workflow
3. **AI/ML engineering** – Anomaly detection, feature engineering, model evaluation
4. **Database architecture** – Prisma ORM, relational design, migrations
5. **UI/UX design** – SOC dashboard, accessibility, responsive design
6. **Explainable AI** – Evidence-based reasoning, missing evidence, counterfactuals
7. **Software engineering** – Modular architecture, testing, documentation

### Key Innovations

| Innovation | Description |
|------------|-------------|
| **Reproducible Scoring** | Stored `contextJson` + version = exact recomputation |
| **Counterfactual Engine** | Deep-copied evidence, isolated simulations, audit trail |
| **Missing Evidence Framework** | Explicit "not proof of compromise" labeling |
| **Legitimate Explanation Generation** | Benign hypotheses from evidence patterns |
| **Rule/ML Separation** | Rules authoritative; ML enrichment only |

---

## 📝 Known Limitations

1. **ML Service Optional** – Rules work independently; ML requires Python service
2. **SQLite Only** – Production would use PostgreSQL
3. **No Real IdP Integration** – Synthetic events only
4. **Single-Tenant** – No organization hierarchy
5. **No Real-time Streaming** – Polling-based UI updates
6. **English Only** – No i18n
7. **Evaluation on Synthetic Data** – Metrics not representative of production

---

## 🛣️ Future Work

- [ ] PostgreSQL migration
- [ ] Real-time WebSocket updates
- [ ] Multi-tenant architecture
- [ ] IdP connectors (Azure AD, Okta, Auth0)
- [ ] Advanced ML (LSTM for sequence modeling)
- [ ] MITRE ATT&CK mapping
- [ ] Automated response playbooks
- [ ] API versioning
- [ ] Comprehensive i18n

---

## 📄 License

MIT License – see [LICENSE](LICENSE) for details.

---

## 🙏 Acknowledgments

- **scikit-learn** for Isolation Forest implementation
- **Prisma** for excellent ORM experience
- **Tailwind CSS** for rapid UI development
- **Recharts** for beautiful visualizations
- **Lucide** for clean icons

---

## 📞 Contact

**Project**: LoginLens – Adaptive Identity Threat Intelligence & Digital Twin  
**Author**: [Your Name] – Final Year Project  
**Institution**: [Your University]  
**Year**: 2026

---

> **DETECT → EXPLAIN → EXPERIMENT → RECOMMEND**  
> *The central differentiating feature is the Counterfactual Identity Risk Engine – enabling analysts to understand how changing individual evidence signals affects an authentication risk assessment without modifying actual login events or affecting real accounts.*