# Architecture

MaintAI uses SAP CAP with CDS for its data and service layer, SQLite for local development, deterministic JavaScript engines for analysis, and SAPUI5 for the dashboard.

## Data Flow

Industrial entities -> Maintenance orders and items -> Availability calculation -> Risk classification -> Explanation and recommendations -> Dashboard

## Modules

- `db/schema.cds`: CDS entities and relationships, including supplier metrics, purchase orders, and order reservations
- `srv/maintenance-service.cds`: OData service projections and action contract
- `srv/maintenance-service.js`: CAP handlers and database orchestration
- `srv/engine/availability-calculator.js`: Free, reserved, and missing quantities plus supplier-adjusted delivery dates
- `srv/engine/conflict-detector.js`: Non-mutating reservation-transfer eligibility checks
- `srv/engine/risk-classifier.js`: Deterministic score, bands, and structured factors
- `srv/engine/recommendation-engine.js`: Human-approved planner recommendations
- `srv/engine/risk.engine.js`: Order and portfolio orchestration, including material-offender ranking
- `srv/engine/date-utils.js`: UTC date-only operations shared by the engine
- `srv/maintenance-service.js`: Loads CAP data and exposes order and portfolio analysis actions
- `db/schema.cds` / `AnalysisResults`: Stores each local analysis run as an auditable result; the service projection is read-only
- `app/fiori/webapp`: SAPUI5 dashboard
- `app/fiori/webapp/i18n/messages.js`: Portuguese and English text bundles for the operational web interface
- `srv/engine/i18n.js`: Locale-aware risk explanations, recommendations, and CAP validation messages

The dashboard requests portfolio analysis once and displays order risk and the ranked materials blocking active work. Live SAP integration is intentionally excluded from the MVP; SAP adapter and mapper files remain future integration placeholders.