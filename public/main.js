const oil = document.getElementById("oil");
const energy = document.getElementById("energy");
const fx = document.getElementById("fx");
const globalDisc = document.getElementById("globalDisc");

const oilVal = document.getElementById("oilVal");
const energyVal = document.getElementById("energyVal");
const fxVal = document.getElementById("fxVal");
const globalDiscVal = document.getElementById("globalDiscVal");

const runBtn = document.getElementById("run");

function fmtEUR(n) {
  return "€ " + (n ?? 0).toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
function fmtEUR2(n) {
  return "€ " + (n ?? 0).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function readCategoryDiscounts() {
  const ids = ["Elettronica","Casa","Food","Auto","Sport","Apparel"];
  const res = {};
  ids.forEach(cat => {
    const el = document.getElementById(`disc-${cat}`);
    res[cat] = Number(el?.value || 0);
  });
  return res;
}

function syncOutputs() {
  oilVal.textContent = `${oil.value}%`;
  energyVal.textContent = `${energy.value}%`;
  fxVal.textContent = `${fx.value}%`;
  globalDiscVal.textContent = `${globalDisc.value}%`;
}

async function run() {
  syncOutputs();
  const payload = {
    oilPct: Number(oil.value),
    energyPct: Number(energy.value),
    eurusdPct: Number(fx.value),
    globalDiscountPct: Number(globalDisc.value),
    categoryDiscounts: readCategoryDiscounts()
  };

  const res = await fetch("/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  render(data);
}

function render(data) {
  const { totals, rows } = data;
  document.getElementById("kpiRevenue").textContent = fmtEUR(totals.revenue);
  document.getElementById("kpiGP").textContent = fmtEUR(totals.grossProfit);
  document.getElementById("kpiMR").textContent = (totals.marginRatePct ?? 0) + "%";

  const tbody = document.querySelector("#tbl tbody");
  tbody.innerHTML = "";

  rows.forEach(r => {
    const tr = document.createElement("tr");
    // colorazione semplice per margini
    const cls = r.marginRate < 0 ? "bad" : (r.marginRate < 25 ? "warn" : "ok");
    tr.innerHTML = `
      <td>${r.sku}</td>
      <td>${r.name}</td>
      <td>${r.category}</td>
      <td>${fmtEUR2(r.newPrice)}</td>
      <td>${fmtEUR2(r.newCost)}</td>
      <td>${r.units}</td>
      <td>${fmtEUR2(r.revenue)}</td>
      <td class="${cls}">${r.marginRate}%</td>
      <td>${r.suggestion}</td>
    `;
    tbody.appendChild(tr);
  });
}

[oilm=oil, energy, fx, globalDisc].forEach(inp => inp.addEventListener("input", syncOutputs));
runBtn.addEventListener("click", run);

// prima simulazione
syncOutputs();
run();
