# Jimmy's 3D Profit Calculator

A 100% client-side web application for calculating costs, pricing products, tracking printer payback (ROI), and managing 3D printing projects — built for both **pure 3D printed goods** (utilities and decor with minimal post-processing) and **3D printing + hardware + software prototypes** (ESP32, Raspberry Pi, sensors, M3 heat-set inserts, etc.).

Designed to run completely in the browser with zero backend required and easy static deployment (such as **GitHub Pages**).

---

## Key Features

- **Financial Dashboard & Printer Payback (ROI)** (always visible at the top):
  - KPI cards for **Custo Realizado**, **Faturamento**, **Lucro Líquido**, and **Saldo de Caixa** (including capital tied up in in-progress builds).
  - **Printer Payback (ROI)** progress bar tracking recovered profit + hourly amortization against your printer purchase value (paid in cash or installments), plus estimated print hours left to break even.
- **100% Local Slicer & 3D Mesh Importer**:
  - **`.gcode`**: Reads header/footer metadata locally from **Bambu Studio**, **OrcaSlicer**, **PrusaSlicer**, and **Cura** to extract print time, printer model, layer height, multi-color filament weights/types/colors, and flush/purge weight.
  - **`.gcode.3mf`**: Unzips locally with **JSZip** to read `Metadata/slice_info.config` or embedded `.gcode`.
  - **Unsliced `.3mf` & `.stl` (binary/ASCII)**: Calculates exact 3D mesh volume via signed tetrahedra and automatically estimates filament weight and print time with a clear estimate badge.
- **4 Main Tabs**:
  1. **Calculadora / Simulador**: Multi-color filaments + AMS purge, print time, failure buffer, labor time, hardware/packaging extras, bidirectional **Margin (%) ↔ Final Price (R$)** pricing, sales channel / marketplace fees (Direto/Pix, Cartão, Mercado Livre, Shopee, or custom), sticky live cost breakdown, and **WhatsApp quote copy**.
  2. **Meus Projetos**: Filter by status, search by name/category/notes, sort by date/profit/profit-per-hour/cost, inline status switcher, edit, duplicate, delete, and quick quote copy.
  3. **Análises & ROI**: Profitability ranking (`R$/h` of printer time), category cost vs. revenue breakdown, and material usage totals.
  4. **Configurações & Filamentos**: Printer acquisition settings (`À Vista` or `Parcelado` with paid installment count), lifespan hours, power consumption (Watts), electricity rate (`R$/kWh`), default failure rate, labor rate (`R$/h`), fixed maintenance (`R$/h`), default marketplace fee, and a color-coded filament catalog synced live with the calculator.
- **Local Persistence & Manual JSON Backup**:
  - Automatic saving in `localStorage` (`makercalc3d_state_v1`) and Light/Dark mode (`makercalc3d_theme`).
  - Manual **Exportar JSON** / **Importar JSON** backups compatible with the v1 single-file HTML schema.

---

## Financial Business Rules

Each project's `status` controls how it impacts the top Financial Dashboard and Printer Payback:

| Status | Custo Realizado | Faturamento | Lucro Líquido | Saldo de Caixa | Payback (ROI) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`Ideia`** *(planning)* | No | No | No | No | No |
| **`A Fazer`** *(to-do)* | No | No | No | No | No |
| **`Em Andamento`** *(in progress)* | **Yes** | No | No | **Yes** *(tied-up capital)* | No |
| **`Vendido`** *(sold)* | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** |

### Cost & Payback Formulas

- **Filament**: $\sum (\text{grams} \times \text{price/kg} / 1000) + \text{purge}$ (purge priced using the 1st filament)
- **Energy**: $(\text{Watts} / 1000) \times \text{hours} \times \text{tariff (R\$/kWh)}$
- **Wear / Amortization**: $(\text{Total Printer Value} / \text{Lifespan Hours} + \text{Fixed Maintenance/h}) \times \text{hours}$
- **Failure Buffer**: $(\text{Filament} + \text{Energy} + \text{Wear}) \times (\text{Failure Rate \%} / 100)$
- **Labor**: $(\text{minutes} / 60) \times \text{hourly labor rate}$
- **Hardware / Extras**: Dynamic list of components & packaging (ESP32, M3 inserts, screws, LEDs, shipping box)
- **Marketplace Fee (Optional)**: Grosses up the suggested sale price by $1 / (1 - \text{fee \%})$ so your net profit preserves your target margin after platform commissions
- **Payback (ROI)**: Sum of `Net Profit` + `Wear/Amortization` recovered exclusively from **`Vendido`** projects, compared against the total printer investment

---

## Tech Stack & Project Structure

- **UI & Build**: React 19, TypeScript, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide Icons
- **3MF Local Unzipping**: JSZip (`3.10.1`)
- **Testing**: Vitest

```text
3d-profit-calc/
├── index.html                   # App HTML entry point
├── package.json                 # Dependencies & scripts
├── vite.config.ts               # Vite + React + Tailwind v4 config
├── GEMINI.md                    # Project context, business rules & guidelines
├── src/
│   ├── main.tsx                 # React bootstrap
│   ├── App.tsx                  # Root state, tabs, persistence & modals
│   ├── index.css                # Tailwind v4 & dark-mode styling
│   ├── types.ts                 # TypeScript interfaces
│   ├── lib/
│   │   ├── calculations.ts      # Cost, pricing, ROI & WhatsApp quote engine
│   │   ├── slicerParser.ts      # .gcode, .gcode.3mf, .3mf & .stl local parser
│   │   ├── defaults.ts          # Default state & v1-compatible normalization
│   │   ├── storage.ts           # localStorage & JSON export/import helpers
│   │   └── __tests__/           # Vitest unit tests
│   └── components/
│       ├── Header.tsx           # Sticky top bar (JSON backup, reset, theme)
│       ├── Dashboard.tsx        # Top KPI cards & Printer Payback (ROI) bar
│       ├── CalculatorTab.tsx    # Cost simulator & sticky financial summary
│       ├── SlicerDropzone.tsx   # Local drag-and-drop slicer importer
│       ├── ProjectsTab.tsx      # Project manager with filters, search & sort
│       ├── AnalyticsTab.tsx     # Profit/hour ranking & category/material stats
│       ├── SettingsTab.tsx      # Printer config & filament catalog
│       ├── ConfirmModal.tsx     # Accessible confirmation dialog
│       └── ToastContainer.tsx   # Toast notifications
└── calculadora_3d_pro_gest_o_de_custos_lucros_e_projetos.html  # Legacy single-file prototype (reference)
```

---

## How to Run Locally

### Prerequisites

- **Node.js** `v18+` (verified on `v22.x`)
- **npm** `v9+`

### 1. Install Dependencies

```bash
npm install
```

### 2. Start the Development Server

```bash
npm run dev
```

The app will be available locally at **http://localhost:5173/** with hot module replacement (HMR).

### 3. Run Unit Tests

```bash
npm test
```

Runs the Vitest suite covering cost/ROI calculations, marketplace fee math, G-code parsing, and STL mesh volume estimation.

### 4. Build & Preview for Production (Static / GitHub Pages)

```bash
npm run build
npm run preview
```

`npm run build` outputs a static bundle to `dist/` ready to deploy to **GitHub Pages** or any static host.

---

## JSON State Structure (`makercalc3d_state_v1`)

Backups exported via **Exportar JSON** follow this schema:

```json
{
  "settings": {
    "printerName": "Bambu Lab A1 Combo",
    "paymentType": "installments",
    "cashPrice": 3800,
    "installmentsCount": 12,
    "installmentValue": 349.90,
    "installmentsPaid": 2,
    "lifespanHours": 3000,
    "watts": 150,
    "energyPrice": 0.95,
    "defaultFailureRate": 10,
    "laborRate": 30.00,
    "maintenancePerHour": 0.50,
    "defaultMarketplaceFee": 0
  },
  "filaments": [
    { "id": "fil_pla", "name": "PLA", "type": "PLA", "color": "#6366f1", "pricePerKg": 110 }
  ],
  "projects": [
    {
      "id": "proj_123",
      "name": "Case ESP32",
      "category": "Protótipo Hardware + Software",
      "qty": 1,
      "status": "Ideia",
      "notes": "",
      "filaments": [{ "filamentId": "fil_pla", "name": "PLA", "pricePerKg": 110, "grams": 50 }],
      "purgeGrams": 0,
      "printHours": 2,
      "printMinutes": 30,
      "failureRate": 10,
      "laborMinutes": 20,
      "extras": [{ "name": "ESP32", "value": 35 }],
      "marginPercent": 100,
      "marketplaceFeePercent": 0,
      "finalPriceOverride": null,
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

---

## Roadmap

- [x] **Marketplace Fees**: Optional commission calculation for direct sales, card, Mercado Livre, and Shopee.
- [x] **Analytics & Profitability Ranking**: Profit-per-hour ranking, category performance, and filament usage breakdown.
- [ ] **Serverless Cloud Sync**: Read/save JSON backups via a **Private GitHub Gist** (PAT with `gist` scope) or the **File System Access API** synced to Google Drive/OneDrive.
- [ ] **PWA (Progressive Web App)**: Add `manifest.json` and Service Worker for installable desktop/mobile offline usage.
- [ ] **Advanced Reports & PDF Quotes**: Monthly profit charts and customer-ready PDF quote exports.
- [ ] **First-Session Onboarding Modal**: Prompt on new browser sessions (`sessionStorage`) to resume local data, import a JSON backup, or start fresh.
