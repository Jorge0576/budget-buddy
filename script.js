// ------- Utilities -------
const currency = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
const id = () => crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());

// Storage keys
const K = {
  TXS: "bb.transactions",
  BUDGETS: "bb.categoryBudgets",
  OVERALL: "bb.overallBudget"
};

// Load / Save helpers
const load = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// ------- State -------
let transactions = load(K.TXS, []); // [{id,type,category,amount,date,note}]
let categoryBudgets = load(K.BUDGETS, {}); // { "Groceries": 300, ... }
let overallBudget = load(K.OVERALL, 0);

// DOM refs
const els = {
  year: document.getElementById("year"),
  monthSelect: document.getElementById("monthSelect"),
  monthYear: document.getElementById("monthYear"),
  resetDataBtn: document.getElementById("resetDataBtn"),

  overallBudget: document.getElementById("overallBudget"),
  saveBudgetsBtn: document.getElementById("saveBudgetsBtn"),
  categoryList: document.getElementById("categoryList"),
  newCategoryName: document.getElementById("newCategoryName"),
  newCategoryBudget: document.getElementById("newCategoryBudget"),
  addCategoryBtn: document.getElementById("addCategoryBtn"),

  sumIncome: document.getElementById("sumIncome"),
  sumExpense: document.getElementById("sumExpense"),
  sumNet: document.getElementById("sumNet"),
  sumRemaining: document.getElementById("sumRemaining"),

  txType: document.getElementById("txType"),
  txCategory: document.getElementById("txCategory"),
  txAmount: document.getElementById("txAmount"),
  txDate: document.getElementById("txDate"),
  txNote: document.getElementById("txNote"),
  addTxBtn: document.getElementById("addTxBtn"),

  categorySpend: document.getElementById("categorySpend"),
  txTableBody: document.getElementById("txTableBody"),
};

function init() {
  els.year.textContent = new Date().getFullYear();
  // default month = current month
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  // initialize new controls
  if (els.monthSelect) els.monthSelect.value = mm;
  if (els.monthYear) els.monthYear.value = String(yyyy);
  els.txDate.valueAsDate = new Date();

  els.overallBudget.value = overallBudget || "";

  attachEvents();
  renderAll();
}

function attachEvents() {
  els.saveBudgetsBtn.addEventListener("click", onSaveBudgets);
  els.addCategoryBtn.addEventListener("click", onAddCategory);
  els.resetDataBtn.addEventListener("click", onResetAll);
  els.addTxBtn.addEventListener("click", onAddTx);
  // When month controls change, rerender
  if (els.monthSelect) els.monthSelect.addEventListener("change", () => { syncHiddenPicker(); renderAll(); });
  if (els.monthYear) els.monthYear.addEventListener("input", () => { syncHiddenPicker(); renderAll(); });
  if (els.monthPicker) els.monthPicker.addEventListener("change", renderAll);
}

function onResetAll() {
  if (!confirm("This will delete ALL budgets and transactions. Continue?")) return;
  transactions = [];
  categoryBudgets = {};
  overallBudget = 0;
  save(K.TXS, transactions);
  save(K.BUDGETS, categoryBudgets);
  save(K.OVERALL, overallBudget);
  renderAll();
}

function onSaveBudgets() {
  overallBudget = Number(els.overallBudget.value || 0);
  save(K.OVERALL, overallBudget);
  // read category rows inputs
  [...document.querySelectorAll(".cat-row")].forEach(row => {
    const name = row.querySelector("input[data-type='name']").value.trim();
    const amt = Number(row.querySelector("input[data-type='amt']").value || 0);
    if (name) categoryBudgets[name] = amt;
  });
  save(K.BUDGETS, categoryBudgets);
  renderAll();
}

function onAddCategory() {
  const name = els.newCategoryName.value.trim();
  const amt = Number(els.newCategoryBudget.value || 0);
  if (!name) { alert("Please enter a category name."); return; }
  categoryBudgets[name] = amt;
  save(K.BUDGETS, categoryBudgets);
  els.newCategoryName.value = "";
  els.newCategoryBudget.value = "";
  renderCategories();
}

function onDeleteCategory(name) {
  if (!confirm(`Delete category "${name}"? (Does not delete transactions)`)) return;
  delete categoryBudgets[name];
  save(K.BUDGETS, categoryBudgets);
  renderAll();
}

function onAddTx() {
  const type = els.txType.value;
  const category = els.txCategory.value.trim();
  const amount = Number(els.txAmount.value);
  const date = els.txDate.value;
  const note = els.txNote.value.trim();

  if (!category) return alert("Please enter a category.");
  if (!amount || amount <= 0) return alert("Please enter a valid amount.");
  if (!date) return alert("Please pick a date.");

  transactions.push({ id: id(), type, category, amount, date, note });
  save(K.TXS, transactions);

  // Prime category input for speed
  if (!categoryBudgets[category]) {
    // add unseen category with zero budget
    categoryBudgets[category] = categoryBudgets[category] ?? 0;
    save(K.BUDGETS, categoryBudgets);
  }

  // reset form
  els.txAmount.value = "";
  els.txNote.value = "";
  els.txCategory.value = category; // keep last category
  renderAll();
}

function onDeleteTx(txid) {
  transactions = transactions.filter(t => t.id !== txid);
  save(K.TXS, transactions);
  renderAll();
}

// ------- Rendering -------
function monthBounds(yyyyMm) {
  const [y, m] = yyyyMm.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 1, 0, 0, 0)); // exclusive
  return { start, end };
}

function filterByMonth(list, yyyyMm) {
  const { start, end } = monthBounds(yyyyMm);
  return list.filter(t => {
    const d = new Date(t.date + "T00:00:00");
    return d >= start && d < end;
  });
}

function renderCategories() {
  const container = els.categoryList;
  container.innerHTML = "";

  const names = Object.keys(categoryBudgets).sort((a,b)=>a.localeCompare(b));
  if (!names.length) {
    container.innerHTML = `<p class="muted">No categories yet. Add one below.</p>`;
    return;
  }

  names.forEach(name => {
    const amt = categoryBudgets[name] ?? 0;
    const row = document.createElement("div");
    row.className = "cat-row";
    row.innerHTML = `
      <input data-type="name" value="${name}" placeholder="Category name"/>
      <input data-type="amt" type="number" min="0" step="0.01" value="${amt}"/>
      <button class="danger" data-del="${name}">Delete</button>
    `;
    row.querySelector("button[data-del]").addEventListener("click", () => onDeleteCategory(name));
    container.appendChild(row);
  });
}

function renderSummary(monthTxs) {
  const income = monthTxs.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
  const expense = monthTxs.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  const net = income - expense;

  // Remaining = (overallBudget || sum of category budgets) - expense
  const catTotalBudget = Object.values(categoryBudgets).reduce((s,v)=>s+(Number(v)||0),0);
  const budgetBase = overallBudget > 0 ? overallBudget : catTotalBudget;
  const remaining = budgetBase - expense;

  els.sumIncome.textContent = currency.format(income);
  els.sumExpense.textContent = currency.format(expense);
  els.sumNet.textContent = currency.format(net);
  els.sumRemaining.textContent = currency.format(remaining);
}

function renderCategorySpend(monthTxs) {
  const byCat = {};
  monthTxs.filter(t=>t.type==="expense").forEach(t => {
    byCat[t.category] = (byCat[t.category] || 0) + t.amount;
  });

  const container = els.categorySpend;
  container.innerHTML = "";

  const names = [...new Set([...Object.keys(categoryBudgets), ...Object.keys(byCat)])]
    .sort((a,b)=>a.localeCompare(b));

  if (!names.length) {
    container.innerHTML = `<p class="muted">No categories yet.</p>`;
    return;
  }

  names.forEach(name => {
    const spent = byCat[name] || 0;
    const budget = Number(categoryBudgets[name] || 0);
    const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;

    const row = document.createElement("div");
    row.style.marginBottom = "10px";
    row.innerHTML = `
      <div class="row" style="justify-content:space-between">
        <strong>${name}</strong>
        <span>${currency.format(spent)} / ${currency.format(budget)}</span>
      </div>
      <div class="progress ${spent > budget ? "over" : ""}">
        <span style="width:${pct}%"></span>
      </div>
    `;
    container.appendChild(row);
  });
}

function renderTable(monthTxs) {
  els.txTableBody.innerHTML = "";
  const sorted = [...monthTxs].sort((a,b)=> new Date(b.date) - new Date(a.date));

  for (const t of sorted) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${t.date}</td>
      <td><span class="badge ${t.type}">${t.type}</span></td>
      <td>${t.category}</td>
      <td>${currency.format(t.amount)}</td>
      <td>${t.note || ""}</td>
      <td><button class="danger" data-del="${t.id}">Delete</button></td>
    `;
    tr.querySelector("button[data-del]").addEventListener("click", () => onDeleteTx(t.id));
    els.txTableBody.appendChild(tr);
  }
}

function renderAll() {
  renderCategories();

  const month = els.monthPicker.value;
  const monthTxs = filterByMonth(transactions, month);

  renderSummary(monthTxs);
  renderCategorySpend(monthTxs);
  renderTable(monthTxs);

  // Autofill category input with last used category for speed
  if (transactions.length) {
    els.txCategory.value ||= transactions[transactions.length - 1].category;
  }
}

document.addEventListener("DOMContentLoaded", init);
