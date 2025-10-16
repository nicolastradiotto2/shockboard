// ShockBoard – Macro → Margine Simulator
// Solo Node + Express, nessun DB. Dati mock realistici e logica di calcolo chiara.

const express = require("express");
const path = require("path");
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
const cors = require("cors");


//
// === Dataset fittizio ma realistico ===
// price: prezzo listino, cost: costo base
// shares: quanto del costo è esposto a energia, trasporto (petrolio) e import in USD
// elasticity: sensibilità della domanda alla variazione % del prezzo (valore positivo, usato come coefficiente)
const CATALOG = [
  { sku: "ELEC-001", name: "Action Cam 4K", category: "Elettronica", price: 299, cost: 195, baseUnits: 7, elasticity: 1.1,
    shares: { energy: 0.10, transport: 0.25, usd: 0.50 } },
  { sku: "ELEC-002", name: "Cuffie Wireless", category: "Elettronica", price: 119, cost: 68, baseUnits: 12, elasticity: 1.2,
    shares: { energy: 0.08, transport: 0.20, usd: 0.40 } },
  { sku: "HOME-001", name: "Lampada LED", category: "Casa",        price: 24,  cost: 11, baseUnits: 40, elasticity: 0.9,
    shares: { energy: 0.20, transport: 0.15, usd: 0.25 } },
  { sku: "FOOD-001", name: "Caffè Arabica 1kg", category: "Food",   price: 18,  cost: 9.5, baseUnits: 55, elasticity: 0.7,
    shares: { energy: 0.05, transport: 0.30, usd: 0.60 } },
  { sku: "AUTO-001", name: "Catene da Neve", category: "Auto",      price: 59,  cost: 34, baseUnits: 9, elasticity: 0.8,
    shares: { energy: 0.10, transport: 0.35, usd: 0.20 } },
  { sku: "SPORT-001", name: "Cintura Sollevamento", category: "Sport", price: 39, cost: 17, baseUnits: 15, elasticity: 1.0,
    shares: { energy: 0.07, transport: 0.25, usd: 0.30 } },
  { sku: "APP-001", name: "Felpa Tecnica", category: "Apparel",     price: 49,  cost: 22, baseUnits: 18, elasticity: 1.3,
    shares: { energy: 0.12, transport: 0.20, usd: 0.35 } },
];

// Target di margine lordo “sano” per segnalazioni
const TARGET_MARGIN_RATE = 0.25;

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

// Calcolo effetti macro sui costi e domanda
function simulate(payload) {
  const {
    oilPct = 0,         // variazione % costo trasporto/petrolio
    energyPct = 0,      // variazione % costo energia
    eurusdPct = 0,      // +% = USD più caro vs EUR → importa da USD costa di più
    globalDiscountPct = 0, // sconto promozionale globale su prezzo
    categoryDiscounts = {} // { "Elettronica": 5, "Food": 0, ... }
  } = payload || {};

  const rows = [];
  let totalRevenue = 0;
  let totalGrossProfit = 0;

  for (const p of CATALOG) {
    const catDisc = Number(categoryDiscounts[p.category] || 0);
    const totalDiscPct = clamp(globalDiscountPct + catDisc, 0, 90); // sicurezza

    // nuovo costo: aumento proporzionale alle quote
    const costDelta =
      p.cost * (
        p.shares.energy    * (energyPct / 100) +
        p.shares.transport * (oilPct / 100) +
        p.shares.usd       * (eurusdPct / 100)
      );
    const newCost = p.cost + costDelta;

    // nuovo prezzo: applico sconto commerciale
    const newPrice = p.price * (1 - totalDiscPct / 100);

    // variazione relativa di prezzo
    const priceRelChange = (newPrice - p.price) / p.price; // negativo se scontato

    // stima domanda con elasticità
    const units = Math.max(
      0,
      p.baseUnits * (1 - (p.elasticity * priceRelChange)) // se priceRelChange < 0 → units aumenta
    );

    const revenue = newPrice * units;
    const grossProfit = (newPrice - newCost) * units;
    const marginRate = newPrice > 0 ? (newPrice - newCost) / newPrice : -1;

    // suggerimento semplice per rientrare nel target
    let suggestion = "";
    if (marginRate < 0) {
      suggestion = "CRITICO: prezzo sotto costo. Riduci sconto o alza prezzo.";
    } else if (marginRate < TARGET_MARGIN_RATE) {
      // di quanto alzare il prezzo per tornare al 25% a parità di costo
      const targetPrice = newCost / (1 - TARGET_MARGIN_RATE);
      const needed = ((targetPrice - newPrice) / newPrice) * 100;
      suggestion = `Margine basso: +${needed.toFixed(1)}% prezzo o riduci sconto ${totalDiscPct > 0 ? "di qualche punto" : ""}.`;
    } else {
      suggestion = "OK";
    }

    rows.push({
      sku: p.sku,
      name: p.name,
      category: p.category,
      basePrice: p.price,
      baseCost: p.cost,
      newPrice: Number(newPrice.toFixed(2)),
      newCost: Number(newCost.toFixed(2)),
      units: Number(units.toFixed(1)),
      revenue: Number(revenue.toFixed(2)),
      marginRate: Number((marginRate * 100).toFixed(1)), // %
      suggestion
    });

    totalRevenue += revenue;
    totalGrossProfit += grossProfit;
  }

  const overallMarginRate = totalRevenue > 0 ? (totalGrossProfit / totalRevenue) : 0;

  return {
    totals: {
      revenue: Number(totalRevenue.toFixed(2)),
      grossProfit: Number(totalGrossProfit.toFixed(2)),
      marginRatePct: Number((overallMarginRate * 100).toFixed(1))
    },
    rows
  };
}
app.use(cors());
app.post("/simulate", (req, res) => {
  try {
    const result = simulate(req.body || {});
    res.json(result);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Errore durante la simulazione" });
  }
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ShockBoard running on http://localhost:${PORT}`);
});
