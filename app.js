const STORAGE_KEY = "odocare_data_v1";

// Default Initial State (Data Contoh Awal)
function createDefaultData() {
  const defaultVehId = "veh_" + Date.now();
  const initialOdo = 18450;
  const parts = VEHICLE_PRESETS.motor_matic.map((p, i) => {
    // Simulasi pemakaian bervariasi agar dashboard langsung informatif
    const offset = [2650, 5200, 9100, 12500, 4000, 10200, 16000, 12000, 14000][i] || 1000;
    const lastKm = Math.max(0, initialOdo - offset);
    return {
      id: "part_" + i + "_" + Date.now(),
      vehicleId: defaultVehId,
      name: p.name,
      intervalKm: p.intervalKm,
      lastReplacedKm: lastKm,
      lastReplacedDate: "2026-10-15",
      estCost: p.estCost
    };
  });

  return {
    activeVehicleId: defaultVehId,
    vehicles: [
      {
        id: defaultVehId,
        name: "Honda Vario 125",
        type: "motor_matic",
        plate: "AB 1234 XY",
        currentOdo: initialOdo,
        dailyAvgKm: 42
      }
    ],
    parts: parts,
    logs: [
      {
        id: "log_init_1",
        vehicleId: defaultVehId,
        partName: "Oli Mesin",
        replacedKm: 15800,
        date: "2026-10-15",
        cost: 68000,
        notes: "Motul Scooter Expert LE 10W-40"
      }
    ]
  };
}

let appState = JSON.parse(localStorage.getItem(STORAGE_KEY)) || createDefaultData();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
}

function formatNumber(num) {
  return Number(num).toLocaleString("id-ID");
}

function formatRupiah(num) {
  return "Rp " + Number(num || 0).toLocaleString("id-ID");
}

function getActiveVehicle() {
  return appState.vehicles.find(v => v.id === appState.activeVehicleId) || appState.vehicles[0];
}

// Render All UI Components
function renderApp() {
  const vehicle = getActiveVehicle();
  if (!vehicle) return;

  // Populate vehicle dropdown
  const select = document.getElementById("vehicleSelect");
  select.innerHTML = appState.vehicles
    .map(v => `<option value="${v.id}" ${v.id === vehicle.id ? "selected" : ""}>${v.name} (${v.plate || "Tanpa Plat"})</option>`)
    .join("");

  // Hero section
  const typeLabelMap = { motor_matic: "MOTOR MATIC", motor_manual: "MOTOR MANUAL", mobil: "MOBIL" };
  document.getElementById("vehicleTypeBadge").textContent = typeLabelMap[vehicle.type] || "KENDARAAN";
  document.getElementById("vehicleNameTitle").textContent = vehicle.name;
  document.getElementById("vehiclePlateText").innerHTML =
    `${vehicle.plate || "Plat belum diisi"} • Rata-rata pemakaian: <strong>${vehicle.dailyAvgKm} km/hari</strong>`;
  document.getElementById("currentOdoDisplay").textContent = formatNumber(vehicle.currentOdo);

  // Filter parts & logs for active vehicle
  const vehParts = appState.parts.filter(p => p.vehicleId === vehicle.id);
  const vehLogs = appState.logs.filter(l => l.vehicleId === vehicle.id);

  let overdueCount = 0;
  let warningCount = 0;
  let estBudget = 0;

  // Sort parts by highest wear percentage first
  const enrichedParts = vehParts.map(p => {
    const usedKm = Math.max(0, vehicle.currentOdo - p.lastReplacedKm);
    const pct = Math.round((usedKm / p.intervalKm) * 100);
    const nextDueKm = p.lastReplacedKm + p.intervalKm;
    const remainingKm = nextDueKm - vehicle.currentOdo;
    const estDaysLeft = vehicle.dailyAvgKm > 0 ? Math.round(remainingKm / vehicle.dailyAvgKm) : null;

    if (pct >= 100) {
      overdueCount++;
      estBudget += Number(p.estCost || 0);
    } else if (pct >= 80) {
      warningCount++;
      estBudget += Number(p.estCost || 0);
    }

    return { ...p, usedKm, pct, nextDueKm, remainingKm, estDaysLeft };
  }).sort((a, b) => b.pct - a.pct);

  // Render Parts Cards
  const partsGrid = document.getElementById("partsGrid");
  partsGrid.innerHTML = enrichedParts.map(p => {
    let statusClass = "status-safe";
    let fillClass = "fill-safe";
    let statusText = "Aman";

    if (p.pct >= 100) {
      statusClass = "status-danger";
      fillClass = "fill-danger";
      statusText = "Wajib Ganti";
    } else if (p.pct >= 80) {
      statusClass = "status-warn";
      fillClass = "fill-warn";
      statusText = "Segera Ganti";
    }

    const barWidth = Math.min(100, p.pct);
    const sisaInfo = p.remainingKm >= 0
      ? `Sisa <strong>${formatNumber(p.remainingKm)} km</strong> (~${p.estDaysLeft} hari lagi)`
      : `Lewat <strong>${formatNumber(Math.abs(p.remainingKm))} km</strong> dari jadwal!`;

    return `
      <div class="glass-card part-card">
        <div>
          <div class="part-header">
            <h4 class="part-title">${p.name}</h4>
            <span class="status-pill ${statusClass}">${statusText} (${p.pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${fillClass}" style="width: ${barWidth}%"></div>
          </div>
          <div class="part-meta">
            <span>Terpakai: <strong>${formatNumber(p.usedKm)}</strong> / ${formatNumber(p.intervalKm)} km</span>
            <span>Jadwal Ganti: KM ${formatNumber(p.nextDueKm)}</span>
            <span>${sisaInfo}</span>
          </div>
        </div>
        <div class="part-footer">
          <span class="muted">Est. ${formatRupiah(p.estCost)}</span>
          <button class="btn btn-primary btn-sm" onclick="openReplaceModal('${p.id}')">Catat Ganti</button>
        </div>
      </div>
    `;
  }).join("");

  // Render Logs Table
  const totalSpent = vehLogs.reduce((sum, item) => sum + Number(item.cost || 0), 0);
  const logsBody = document.getElementById("logsTableBody");
  if (vehLogs.length === 0) {
    logsBody.innerHTML = `<tr><td colspan="5" class="muted">Belum ada riwayat penggantian sparepart.</td></tr>`;
  } else {
    logsBody.innerHTML = vehLogs
      .slice()
      .reverse()
      .map(l => `
        <tr>
          <td>${l.date}</td>
          <td><strong>${l.partName}</strong></td>
          <td>${formatNumber(l.replacedKm)} km</td>
          <td>${formatRupiah(l.cost)}</td>
          <td>${l.notes || "-"}</td>
        </tr>
      `).join("");
  }

  // Update Summary Metrics
  document.getElementById("statOverdue").textContent = `${overdueCount} Part`;
  document.getElementById("statWarning").textContent = `${warningCount} Part`;
  document.getElementById("statEstBudget").textContent = formatRupiah(estBudget);
  document.getElementById("statTotalSpent").textContent = formatRupiah(totalSpent);

  saveState();
}

// Update Odometer Helper
function updateOdometer(newKm) {
  const vehicle = getActiveVehicle();
  if (newKm < vehicle.currentOdo) {
    alert("Angka odometer baru tidak boleh lebih kecil dari odometer saat ini!");
    return;
  }
  vehicle.currentOdo = Number(newKm);
  renderApp();
}

// Quick +KM Buttons
document.querySelectorAll(".btn-chip").forEach(btn => {
  btn.addEventListener("click", () => {
    const addVal = Number(btn.dataset.add);
    const vehicle = getActiveVehicle();
    updateOdometer(vehicle.currentOdo + addVal);
  });
});

// Vehicle Switcher
document.getElementById("vehicleSelect").addEventListener("change", (e) => {
  appState.activeVehicleId = e.target.value;
  renderApp();
});

// Tabs Switcher
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

// Modal Controls
function closeAllModals() {
  document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.add("hidden"));
}
document.querySelectorAll(".close-modal").forEach(btn => btn.addEventListener("click", closeAllModals));

// Custom Odometer Modal
document.getElementById("btnCustomOdo").addEventListener("click", () => {
  const v = getActiveVehicle();
  document.getElementById("inputNewOdo").value = v.currentOdo;
  document.getElementById("odoModal").classList.remove("hidden");
});

document.getElementById("odoForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const val = Number(document.getElementById("inputNewOdo").value);
  updateOdometer(val);
  closeAllModals();
});

// Replace Part Modal
window.openReplaceModal = function(partId) {
  const part = appState.parts.find(p => p.id === partId);
  const vehicle = getActiveVehicle();
  if (!part) return;

  document.getElementById("replacePartId").value = part.id;
  document.getElementById("replacePartSubtitle").textContent = `Komponen: ${part.name}`;
  document.getElementById("inputReplaceKm").value = vehicle.currentOdo;
  document.getElementById("inputReplaceDate").value = new Date().toISOString().split("T")[0];
  document.getElementById("inputReplaceCost").value = part.estCost || 0;
  document.getElementById("inputReplaceNotes").value = "";
  document.getElementById("replaceModal").classList.remove("hidden");
};

document.getElementById("replaceForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const partId = document.getElementById("replacePartId").value;
  const km = Number(document.getElementById("inputReplaceKm").value);
  const date = document.getElementById("inputReplaceDate").value;
  const cost = Number(document.getElementById("inputReplaceCost").value);
  const notes = document.getElementById("inputReplaceNotes").value.trim();

  const part = appState.parts.find(p => p.id === partId);
  const vehicle = getActiveVehicle();
  if (!part) return;

  if (km > vehicle.currentOdo) {
    vehicle.currentOdo = km;
  }

  part.lastReplacedKm = km;
  part.lastReplacedDate = date;
  if (cost > 0) part.estCost = cost;

  appState.logs.push({
    id: "log_" + Date.now(),
    vehicleId: vehicle.id,
    partName: part.name,
    replacedKm: km,
    date: date,
    cost: cost,
    notes: notes
  });

  closeAllModals();
  renderApp();
});

// Add New Vehicle Modal
document.getElementById("btnAddVehicle").addEventListener("click", () => {
  document.getElementById("vehicleModal").classList.remove("hidden");
});

document.getElementById("vehicleForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("inputVehName").value.trim();
  const type = document.getElementById("inputVehType").value;
  const plate = document.getElementById("inputVehPlate").value.trim().toUpperCase();
  const odo = Number(document.getElementById("inputVehOdo").value);

  const newVehId = "veh_" + Date.now();
  appState.vehicles.push({
    id: newVehId,
    name,
    type,
    plate,
    currentOdo: odo,
    dailyAvgKm: type === "mobil" ? 30 : 40
  });

  const presets = VEHICLE_PRESETS[type] || [];
  presets.forEach((p, idx) => {
    appState.parts.push({
      id: `part_${newVehId}_${idx}`,
      vehicleId: newVehId,
      name: p.name,
      intervalKm: p.intervalKm,
      lastReplacedKm: odo,
      lastReplacedDate: new Date().toISOString().split("T")[0],
      estCost: p.estCost
    });
  });

  appState.activeVehicleId = newVehId;
  e.target.reset();
  closeAllModals();
  renderApp();
});

// Add Custom Part Modal
document.getElementById("btnAddPart").addEventListener("click", () => {
  const v = getActiveVehicle();
  document.getElementById("inputPartLastKm").value = v.currentOdo;
  document.getElementById("addPartModal").classList.remove("hidden");
});

document.getElementById("addPartForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = getActiveVehicle();
  appState.parts.push({
    id: "part_custom_" + Date.now(),
    vehicleId: v.id,
    name: document.getElementById("inputPartName").value.trim(),
    intervalKm: Number(document.getElementById("inputPartInterval").value),
    lastReplacedKm: Number(document.getElementById("inputPartLastKm").value),
    lastReplacedDate: new Date().toISOString().split("T")[0],
    estCost: Number(document.getElementById("inputPartEstCost").value)
  });

  e.target.reset();
  closeAllModals();
  renderApp();
});

// Export JSON Backup
document.getElementById("btnExportData").addEventListener("click", () => {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(appState, null, 2));
  const a = document.createElement("a");
  a.setAttribute("href", dataStr);
  a.setAttribute("download", `odocare-backup-${new Date().toISOString().split("T")[0]}.json`);
  document.body.appendChild(a);
  a.click();
  a.remove();
});

// Initial Render
renderApp();
