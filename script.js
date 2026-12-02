// ===== PENGATURAN: UBAH DI SINI =====
const SUDUT = { maghrib: -1, isya: -18, subuh: -20, terbit: -1, dhuha: 4.5 }; // tinggi matahari (derajat)
const IHTIYAT = 2; // menit
const KOREKSI_DZUHUR = 1; // menit, di luar ihtiyat
const JEDA_IMSAK = 10; // menit sebelum Subuh
const BAYANGAN_ASHAR = 1; // 1 = Syafi'i, 2 = Hanafi
const AWAL_RAMADAN = [2027, 2, 8]; // [tahun, bulan, tanggal], perkiraan
const HARI_RAMADAN = 30;
const GPS_OTOMATIS = true; // false = GPS hanya lewat tombol
// ====================================

// ----- 1. Fungsi trigonometri dalam derajat -----
const R_ = Math.PI / 180,
  sin = (x) => Math.sin(x * R_),
  cos = (x) => Math.cos(x * R_),
  tan = (x) => Math.tan(x * R_),
  asin = (x) => Math.asin(x) / R_,
  acos = (x) => Math.acos(x) / R_,
  atan = (x) => Math.atan(x) / R_,
  mod = (x) => ((x % 360) + 360) % 360;

// ----- 2. Posisi matahari (Meeus Bab 7, 25, 28) -----
function solar(Y, M, D) {
  const UT = 5;
  let y = Y,
    m = M;
  if (m <= 2) {
    y--;
    m += 12;
  }
  const Dh = D + UT / 24,
    A = Math.trunc(y / 100),
    B = 2 - A + Math.trunc(A / 4);
  const JD =
    Math.trunc(365.25 * (y + 4716)) +
    Math.trunc(30.6001 * (m + 1)) +
    Dh +
    B -
    1524.5;
  const T = (JD - 2451545) / 36525;
  const L0 = mod(280.46646 + 36000.76983 * T + 0.0003032 * T ** 2);
  const Ms = mod(357.52911 + 35999.05029 * T - 0.0001537 * T ** 2);
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T ** 2;
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T ** 2) * sin(Ms) +
    (0.019993 - 0.000101 * T) * sin(2 * Ms) +
    0.000289 * sin(3 * Ms);
  const O = L0 + C,
    v = Ms + C,
    Rs = (1.000001018 * (1 - e ** 2)) / (1 + e * cos(v));
  const Om = mod(125.04 - 1934.136 * T),
    Lam = mod(O - 0.00569 - 0.00478 * sin(Om));
  const e0 =
    23 +
    26 / 60 +
    21.448 / 3600 -
    (46.815 / 3600) * T -
    (0.00059 / 3600) * T ** 2 +
    (0.001813 / 3600) * T ** 3;
  const Eps = e0 + 0.00256 * cos(Om);
  const Alpha = mod(Math.atan2(cos(Eps) * sin(Lam), cos(Lam)) / R_);
  const dec = asin(sin(e0) * sin(Lam));
  const Om1 = mod(
    125.04452 - 1934.136261 * T + 0.0020708 * T ** 2 + T ** 3 / 4500000,
  );
  const L = mod(280.4665 + 36000.7698 * T),
    L1 = mod(218.3165 + 481267.8813 * T);
  const nut =
    (-17.2 / 3600) * sin(Om1) +
    (-1.32 / 3600) * sin(2 * L) +
    (-0.23 / 3600) * sin(2 * L1) +
    (0.21 / 3600) * sin(2 * Om1);
  const tau = T / 10;
  const L2 = mod(
    280.4664567 +
      360007.6982779 * tau +
      0.03032028 * tau ** 2 +
      tau ** 3 / 49931 -
      tau ** 4 / 15300 -
      tau ** 5 / 2000000,
  );
  const E1 = L2 - 0.0057183 - Alpha + nut * cos(Eps),
    E2 = mod(E1 + 180) - 180;
  return {
    Dh,
    A,
    B,
    JD,
    T,
    L0,
    Ms,
    e,
    C,
    O,
    v,
    Rs,
    Om,
    Lam,
    e0,
    Eps,
    Alpha,
    dec,
    Om1,
    L,
    L1,
    nut,
    tau,
    L2,
    E1,
    E2,
    eot: E2 / 15,
  };
}
// ----- 3. Waktu shalat -----
function prayer(Y, M, D, lat, lon, tz) {
  const s = solar(Y, M, D),
    mp = 12 - s.eot + (tz * 15 - lon) / 15;
  const ha = (h) =>
    acos(-tan(lat) * tan(s.dec) + sin(h) / cos(lat) / cos(s.dec));
  const ZM = Math.abs(s.dec - lat),
    hA = atan(1 / (tan(ZM) + BAYANGAN_ASHAR));
  const H = { ashar: hA, ...SUDUT },
    P = {},
    t = {};
  for (const k in H) {
    P[k] = ha(H[k]);
    t[k] = P[k] / 15;
  }
  const i = IHTIYAT / 60;
  const w = {
    subuh: mp - t.subuh + i,
    terbit: mp - t.terbit - i,
    dhuha: mp - t.dhuha + i,
    dzuhur: mp + KOREKSI_DZUHUR / 60 + i,
    ashar: mp + t.ashar + i,
    maghrib: mp + t.maghrib + i,
    isya: mp + t.isya + i,
  };
  w.imsak = w.subuh - JEDA_IMSAK / 60;
  return { s, mp, ZM, H, P, t, w };
}

// ----- 4. Format jam dan sudut -----
const p2 = (n) => String(n).padStart(2, "0");
function hm(j, down) {
  if (!isFinite(j)) return "—";
  let m = down ? Math.floor(j * 60 + 1e-9) : Math.ceil(j * 60 - 1e-9);
  m = ((m % 1440) + 1440) % 1440;
  return p2((m / 60) | 0) + ":" + p2(m % 60);
}
function hms(j) {
  if (!isFinite(j)) return "—";
  const t = Math.round(Math.abs(j) * 3600);
  return (
    (j < 0 ? "-" : "") +
    p2((t / 3600) | 0) +
    ":" +
    p2(((t / 60) | 0) % 60) +
    ":" +
    p2(t % 60)
  );
}
function dms(x) {
  if (!isFinite(x)) return "—";
  const t = Math.round(Math.abs(x) * 360000);
  return (
    (x < 0 ? "-" : "") +
    Math.floor(t / 360000) +
    "° " +
    (Math.floor(t / 6000) % 60) +
    "' " +
    ((t % 6000) / 100).toFixed(2) +
    '"'
  );
}
function mds(m) {
  const a = Math.abs(m);
  return (
    (m < 0 ? "-" : "+") + Math.floor(a) + "m " + ((a % 1) * 60).toFixed(2) + "s"
  );
}

const ORDER = [
  ["imsak", "Imsak"],
  ["subuh", "Subuh"],
  ["terbit", "Terbit"],
  ["dhuha", "Dhuha"],
  ["dzuhur", "Dzuhur"],
  ["ashar", "Ashar"],
  ["maghrib", "Maghrib"],
  ["isya", "Isya"],
];
// UBAH: daftar kota [nama, lintang, bujur, zona]. Baris pertama = lokasi awal.
const CITIES = [
  ["Titik awal perhitungan (Kota Semarang di Jawa Tengah)", -7.13505, 110.40876388889, 7],
  ["Jakarta", -6.2, 106.816666, 7],
  ["Bandung", -6.9175, 107.6191, 7],
  ["Semarang", -6.9932, 110.4203, 7],
  ["Surabaya", -7.2575, 112.7521, 7],
  ["Banda Aceh", 5.54829, 95.323753, 7],
  ["Denpasar", -8.6705, 115.2126, 8],
  ["Jayapura", -2.5916, 140.669, 9],
  ["Pamekasan", -7.161367, 113.482498, 7],
  ["Ambon", -3.654703, 128.190643, 9],
  ["Palopo", -2.994494, 120.195465, 8],
  ["Soreang", -7.025253, 107.51976, 7],
  ["Dumai", 1.694394, 101.445007, 7],
  ["Kota Pematang Siantar", 2.970042, 99.068169, 7],
  ["Banjarsari", -7.550676, 110.828316, 7],
  ["Lhoksukon", 5.051701, 97.318123, 7],
  ["Bireuën", 5.20139, 96.702644, 7],
  ["Trenggalek", -8.08641, 111.713127, 7],
  ["Ponorogo", -7.866688, 111.466614, 7],
  ["Stabat", 3.750531, 98.470528, 7],
  ["Pangkal Pinang", -2.133333, 106.116669, 7],
  ["Kota Makassar", -5.135399, 119.42379, 8],
  ["Kota Banjar Baru", -3.457242, 114.810318, 8],
  ["Pamulang", -6.347891, 106.741158, 7],
  ["Kota Jepara", -6.574958, 110.670525, 7],
  ["Kota Manado", 1.47483, 124.842079, 8],
  ["Kota Pontianak", 0.0, 109.333336, 7],
  ["Kota Tegal", -6.879704, 109.125595, 7],
  ["Cibinong", -6.497641, 106.828224, 7],
  ["Kota Kendari", -3.972201, 122.5149, 8],
  ["Tangerang", -6.178306, 106.631889, 7],
  ["Semarang", -6.966667, 110.416664, 7],
  ["Amuntai", -2.423779, 115.250832, 8],
  ["Batam", 1.045626, 104.030457, 7],
  ["Banjarmasin", -3.316694, 114.590111, 8],
  ["Kota Jambi", -1.609972, 103.607254, 7],
  ["Serang", -6.12, 106.150276, 7],
  ["Sampit", -2.539465, 112.958687, 7],
  ["Kota Kupang", -10.178757, 123.597603, 8],
  ["Banjar", -7.374585, 108.558189, 7],
  ["Samarinda", -0.502106, 117.153709, 8],
  ["Subang", -6.571589, 107.758736, 7],
  ["Jember", -8.184486, 113.668076, 7],
  ["Denpasar", -8.65, 115.216667, 8],
  ["Bogor", -6.595038, 106.816635, 7],
  ["Kota Yogyakarta", -7.797068, 110.370529, 7],
  ["Kuta", -8.739184, 115.171127, 8],
  ["Bontang", 0.133333, 117.5, 8],
  ["Cirebon", -6.737246, 108.550659, 7],
  ["Palembang", -2.990934, 104.756554, 7],
  ["Bengkulu", -3.788892, 102.266579, 7],
  ["Medan", 3.597031, 98.678513, 7],
  ["Kediri", -7.82284, 112.011864, 7],
  ["Bekasi", -6.241586, 106.992416, 7],
  ["Surabaya", -7.250445, 112.768845, 7],
  ["Kanigoro", -8.121262, 112.205429, 7],
  ["Blitar", -8.1, 112.150002, 7],
  ["Purwokerto", -7.431391, 109.247833, 7],
  ["Gorontalo", -0.556174, 123.058548, 8],
  ["Pekanbaru", 0.533505, 101.447403, 7],
  ["Purwokerto", -7.797068, 110.370529, 7],
  ["Malang", -7.983908, 112.621391, 7],
  ["Pariaman", -0.626439, 100.117958, 7],
  ["Bandung", -6.914864, 107.608238, 7],
  ["Jakarta Utara", -6.145138, 106.899452, 7],
  ["Probolinggo", -7.756928, 113.211502, 7],
  ["Bandar Lampung", -5.45, 105.26667, 7],
  ["Kota Depok", -6.402905, 106.778419, 7],
  ["Bandung", -6.905977, 107.613144, 7],
  ["Tasikmalaya", -7.319563, 108.202972, 7],
  ["Sibolga", 1.749987, 98.776703, 7],
  ["Bandung", -6.914744, 107.60981, 7],
  ["Sukabumi", -6.9237, 106.928726, 7],
  ["Kota Batam", 1.054507, 104.00412, 7],
  ["Binjai", 3.598401, 98.489166, 7],
  ["Pekanbaru", 0.51044, 101.438309, 7],
  ["Martapura", -3.409927, 114.847298, 8],
  ["Balikpapan", -1.26916, 116.825264, 8],
  ["Pekalongan", -6.888701, 109.668289, 7],
];

const $ = (id) => document.getElementById(id);
const store = {
  get() {
    try {
      return JSON.parse(localStorage.getItem("zfm"));
    } catch (e) {
      return null;
    }
  },
  set(v) {
    try {
      localStorage.setItem("zfm", JSON.stringify(v));
    } catch (e) {}
  },
};
let loc = {
  name: CITIES[0][0],
  lat: CITIES[0][1],
  lon: CITIES[0][2],
  zone: "auto",
};
const saved = store.get();
if (saved && isFinite(saved.lat) && isFinite(saved.lon)) loc = saved;

const tzOf = () =>
  loc.zone === "auto"
    ? loc.lon < 112.5
      ? 7
      : loc.lon < 127.5
        ? 8
        : 9
    : +loc.zone;
const zn = () => ({ 7: "WIB", 8: "WITA", 9: "WIT" })[tzOf()];
const parts = (d) => [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
const iso = (d) => d.toISOString().slice(0, 10);
const nowLocal = () => new Date(Date.now() + tzOf() * 3600000);
const long = (d) =>
  d.toLocaleDateString("id-ID", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
let date = new Date(iso(nowLocal()) + "T00:00:00Z");
const calc = (d) => prayer(...parts(d), loc.lat, loc.lon, tzOf());

// ----- 5. Diagram matahari -----
function diagram(r) {
  const alt = (h) =>
    asin(
      sin(loc.lat) * sin(r.s.dec) +
        cos(loc.lat) * cos(r.s.dec) * cos(15 * (h - r.mp)),
    );
  const X = (h) => 20 + (h / 24) * 960,
    Y = (a) => 115 - a * 1.05;
  let d = "";
  for (let i = 0; i <= 192; i++) {
    const h = i / 8;
    d += (i ? "L" : "M") + X(h).toFixed(1) + " " + Y(alt(h)).toFixed(1);
  }
  let o = `<line x1="20" x2="980" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--skymute)" stroke-opacity=".5"/><text x="20" y="${Y(0) - 6}">ufuk</text><path d="${d}" fill="none" stroke="var(--gold)" stroke-width="1.6"/>`;
  [
    ["subuh", "Subuh"],
    ["terbit", "Terbit"],
    ["dzuhur", "Dzuhur"],
    ["ashar", "Ashar"],
    ["maghrib", "Maghrib"],
    ["isya", "Isya"],
  ].forEach(([k, n]) => {
    const h = r.w[k];
    if (!isFinite(h)) return;
    const x = X(h),
      y = Y(alt(h)),
      up = k === "dzuhur" || k === "ashar";
    const ty = up
        ? y - 12
        : k === "terbit" || k === "maghrib"
          ? y - 12
          : y + 20,
      dx = k === "terbit" ? -24 : k === "maghrib" ? 24 : 0;
    o += `<circle cx="${x}" cy="${y}" r="4" fill="var(--skyink)"/><text x="${x + dx}" y="${Math.max(11, ty)}" text-anchor="middle">${n}</text>`;
  });
  $("sun").innerHTML = o;
}
// ----- 6. Menampilkan data ke halaman -----
function monthDays() {
  if ($("period").value === "ramadan")
    return Array.from(
      { length: HARI_RAMADAN },
      (_, i) =>
        new Date(
          Date.UTC(AWAL_RAMADAN[0], AWAL_RAMADAN[1] - 1, AWAL_RAMADAN[2] + i),
        ),
    );
  const [y, m] = parts(date),
    n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from(
    { length: n },
    (_, i) => new Date(Date.UTC(y, m - 1, i + 1)),
  );
}
function dl(el, rows) {
  el.textContent = "";
  rows.forEach(([k, v]) => {
    const a = document.createElement("dt"),
      b = document.createElement("dd");
    a.textContent = k;
    b.textContent = v;
    el.append(a, b);
  });
}

function render() {
  const r = calc(date),
    s = r.s,
    z = zn();
  $("date").value = iso(date);
  $("meta").textContent =
    `${loc.name} · ${dms(loc.lat)}, ${dms(loc.lon)} · ${z}`;
  diagram(r);
  $("hTitle").textContent = long(date);
  $("hNote").textContent = `Waktu dalam ${z}, sudah termasuk ihtiyat.`;
  const n = nowLocal(),
    isToday = iso(n) === iso(date),
    h = n.getUTCHours() + n.getUTCMinutes() / 60;
  const nx = isToday ? ORDER.find(([k]) => r.w[k] > h) : null;
  $("times").innerHTML = ORDER.map(
    ([k, l]) =>
      `<li class="${nx && nx[0] === k ? "next" : ""}"><span>${l}${nx && nx[0] === k ? "<small>berikutnya</small>" : ""}</span><b>${hm(r.w[k], k === "terbit")}</b></li>`,
  ).join("");

  const ram = $("period").value === "ramadan";
  $("iTitle").textContent = ram
    ? "Imsakiyah Ramadan 1448 H"
    : "Imsakiyah " +
      date.toLocaleDateString("id-ID", {
        timeZone: "UTC",
        month: "long",
        year: "numeric",
      });
  $("iNote").textContent =
    `${loc.name}, ${z}.` +
    (ram
      ? " Tanggal Ramadan di sini adalah perkiraan. Awal dan akhir Ramadan mengikuti penetapan resmi."
      : "");
  $("tbl").innerHTML =
    `<thead><tr><th>${ram ? "Ramadan / Tanggal" : "Tanggal"}</th>${ORDER.map((o) => `<th>${o[1]}</th>`).join("")}</tr></thead><tbody>` +
    monthDays()
      .map((d, i) => {
        const w = calc(d).w;
        return `<tr class="${iso(d) === iso(date) ? "sel" : ""}"><td>${ram ? i + 1 + " · " : ""}${d.toLocaleDateString("id-ID", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "short" })}</td>${ORDER.map(([k]) => `<td>${hm(w[k], k === "terbit")}</td>`).join("")}</tr>`;
      })
      .join("") +
    "</tbody>";

  $("pNote").textContent =
    `Algoritma Jean Meeus, Buku Astronomical Algorithms. Data matahari untuk ${long(date)} pukul 05:00 UT.`;
  const groups = [
    [
      "Julian Day (Bab 7)",
      [
        ["D + UT/24", s.Dh.toFixed(6)],
        ["A", s.A],
        ["B", s.B],
        ["JD pukul 05:00 UT", s.JD.toFixed(6)],
        ["T (abad Julian)", s.T.toFixed(12)],
      ],
    ],
    [
      "Deklinasi matahari (Bab 25)",
      [
        ["L0", dms(s.L0)],
        ["Anomali rata-rata M", dms(s.Ms)],
        ["Eksentrisitas e", s.e.toFixed(9)],
        ["Persamaan pusat C", dms(s.C)],
        ["Bujur geometris", dms(mod(s.O))],
        ["Anomali sejati v", dms(mod(s.v))],
        ["Jarak R (AU)", s.Rs.toFixed(9)],
        ["Omega", dms(s.Om)],
        ["Bujur tampak λ", dms(s.Lam)],
        ["ε0", dms(s.e0)],
        ["ε terkoreksi", dms(s.Eps)],
        ["Asensio rekta α", dms(s.Alpha)],
        ["Deklinasi tampak δ", dms(s.dec)],
      ],
    ],
    [
      "Equation of Time (Bab 28)",
      [
        ["Omega 1", dms(s.Om1)],
        ["L", dms(s.L)],
        ["L'", dms(s.L1)],
        ["Nutasi Δψ", dms(s.nut)],
        ["τ", s.tau.toFixed(12)],
        ["L2", dms(s.L2)],
        ["EoT 1", dms(s.E1)],
        ["EoT 2", dms(s.E2)],
        ["EoT", mds(s.E2 * 4)],
      ],
    ],
    [
      "Dzuhur",
      [
        ["Meridian Pass", hms(r.mp)],
        ["Koreksi", `+${KOREKSI_DZUHUR}m, ihtiyat +${IHTIYAT}m`],
        ["Waktu", hms(r.w.dzuhur)],
      ],
    ],
  ];
  [
    ["ashar", "Ashar"],
    ["maghrib", "Maghrib"],
    ["isya", "Isya"],
    ["subuh", "Subuh"],
    ["terbit", "Terbit"],
    ["dhuha", "Dhuha"],
  ].forEach(([k, l]) => {
    const rows = k === "ashar" ? [["ZM", dms(r.ZM)]] : [];
    rows.push(
      ["Tinggi matahari h", dms(r.H[k])],
      ["Sudut waktu", dms(r.P[k])],
      ["t (jam)", hms(r.t[k])],
      ["Ihtiyat", (k === "terbit" ? "-" : "+") + IHTIYAT + "m"],
      ["Waktu", hms(r.w[k])],
    );
    groups.push([l, rows]);
  });
  groups.push([
    "Imsak",
    [
      ["Rumus", `Subuh − ${JEDA_IMSAK}m`],
      ["Waktu", hms(r.w.imsak)],
    ],
  ]);
  $("calc").innerHTML = "";
  groups.forEach(([t, rows]) => {
    const b = document.createElement("div");
    b.className = "box";
    b.innerHTML = `<h3>${t}</h3><dl></dl>`;
    dl(b.lastChild, rows);
    $("calc").append(b);
  });

  dl($("coord"), [
    ["Lokasi", loc.name],
    ["Lintang", `${loc.lat} (${dms(loc.lat)})`],
    ["Bujur", `${loc.lon} (${dms(loc.lon)})`],
    ["Zona", `${z}, UTC+${tzOf()}`],
    ["Bujur Daerah", tzOf() * 15 + "°"],
  ]);
}
function fill() {
  $("name").value = loc.name;
  $("lat").value = loc.lat;
  $("lon").value = loc.lon;
  $("zone").value = loc.zone;
  $("city").value = CITIES.findIndex((c) => c[0] === loc.name);
}
$("city").innerHTML =
  '<option value="-1">Isi sendiri</option>' +
  CITIES.map((c, i) => `<option value="${i}">${c[0]}</option>`).join("");
$("city").onchange = (e) => {
  const c = CITIES[e.target.value];
  if (!c) return;
  loc = { name: c[0], lat: c[1], lon: c[2], zone: String(c[3]) };
  fill();
  $("err").textContent = "";
  chooseManual();
  render();
};
// ----- 7. Tombol dan isian -----
["name", "lat", "lon", "zone"].forEach(
  (id) =>
    ($(id).onchange = () => {
      const a = parseFloat($("lat").value),
        o = parseFloat($("lon").value);
      if (!(Math.abs(a) <= 60 && o >= 95 && o <= 141.1)) {
        $("err").textContent =
          "Isi lintang antara -60 dan 60, bujur antara 95 dan 141 (wilayah zona WIB, WITA, WIT).";
        return;
      }
      $("err").textContent = "";
      loc = {
        name: $("name").value.trim().replace(/[<>&]/g, "") || "Lokasi saya",
        lat: a,
        lon: o,
        zone: $("zone").value,
      };
      $("city").value = -1;
      chooseManual();
      render();
    }),
);
$("date").onchange = (e) => {
  const d = new Date(e.target.value + "T00:00:00Z");
  if (!isNaN(d) && d.getUTCFullYear() >= 1900 && d.getUTCFullYear() <= 2100) {
    date = d;
    render();
  }
};
const shift = (n) => {
  date = new Date(+date + n * 86400000);
  render();
};
$("prev").onclick = () => shift(-1);
$("next").onclick = () => shift(1);
$("today").onclick = () => {
  date = new Date(iso(nowLocal()) + "T00:00:00Z");
  render();
};
$("period").onchange = render;
$("copy").onclick = () => {
  const t =
    $("iTitle").textContent +
    "\n" +
    $("iNote").textContent +
    "\n" +
    [...$("tbl").rows]
      .map((r) => [...r.cells].map((c) => c.textContent).join("\t"))
      .join("\n");
  const fail = () => {
    const g = getSelection();
    g.selectAllChildren($("tbl"));
    $("copied").textContent = "Tabel sudah dipilih, salin manual.";
  };
  try {
    navigator.clipboard
      .writeText(t)
      .then(() => ($("copied").textContent = "Tabel disalin"), fail);
  } catch (e) {
    fail();
  }
};
function tab(t) {
  document.querySelectorAll("nav button").forEach((b) => {
    const on = b.dataset.t === t;
    b.setAttribute("aria-selected", on);
    $(b.dataset.t).hidden = !on;
  });
}
document
  .querySelectorAll("nav button")
  .forEach((b) => (b.onclick = () => tab(b.dataset.t)));
// ----- 8. Hitung mundur -----
function tick() {
  const n = nowLocal(),
    today = new Date(iso(n) + "T00:00:00Z");
  const h = n.getUTCHours() + n.getUTCMinutes() / 60 + n.getUTCSeconds() / 3600;
  // Memakai waktu yang sudah dibulatkan, sama dengan yang tampil di jadwal
  const at = (w, k) =>
    k === "terbit"
      ? Math.floor(w[k] * 60 + 1e-9) / 60
      : Math.ceil(w[k] * 60 - 1e-9) / 60;
  let w = calc(today).w,
    item = ORDER.find(([k]) => at(w, k) > h),
    add = 0;
  if (!item) {
    w = calc(new Date(+today + 86400000)).w;
    item = ORDER[0];
    add = 24;
  }
  const sisa = at(w, item[0]) + add - h;
  $("nextName").textContent =
    `Menuju ${item[1]} · ${hm(w[item[0]], item[0] === "terbit")} ${zn()}`;
  $("countdown").textContent = hms(sisa);
  $("clock").textContent =
    `${p2(n.getUTCHours())}:${p2(n.getUTCMinutes())}:${p2(n.getUTCSeconds())} ${zn()}`;
}

// ----- 9. Deteksi lokasi otomatis (GPS) -----
// Hanya berjalan di alamat https atau localhost, dan setelah pengguna mengizinkan.
let request = 0;
function chooseManual() {
  request++;
  loc.manual = true;
  store.set(loc);
  $("gpsStatus").textContent = "Memakai lokasi pilihan Anda.";
  tick();
}
function detect() {
  const status = (t) => ($("gpsStatus").textContent = t);
  const gagal = "GPS tidak tersedia. Pilih kota di menu Data Koordinat.";
  if (!navigator.geolocation) {
    status(gagal);
    return;
  }
  const id = ++request;
  status("Mencari lokasi...");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (id !== request) return; // pengguna sudah memilih lokasi lain
      const lat = +pos.coords.latitude.toFixed(6),
        lon = +pos.coords.longitude.toFixed(6);
      if (!(lat >= -11.5 && lat <= 6.5 && lon >= 95 && lon <= 141.1)) {
        status("Lokasi di luar Indonesia. Jadwal tidak diubah.");
        return;
      }
      // Pakai zona perangkat jika WIB/WITA/WIT, selain itu tebak dari bujur
      const dev = -new Date().getTimezoneOffset() / 60;
      loc = {
        name: "Gunakan Lokasi Anda Saat Ini",
        lat,
        lon,
        zone: [7, 8, 9].includes(dev) ? String(dev) : "auto",
      };
      store.set(loc);
      fill();
      render();
      tick();
      status(
        `Lokasi terdeteksi, akurasi sekitar ${Math.round(pos.coords.accuracy)} m.`,
      );
    },
    (err) => {
      if (id === request)
        status(
          err.code === 1
            ? "Izin lokasi ditolak atau diblokir. Pilih kota di menu Data Koordinat."
            : gagal,
        );
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 },
  );
}
$("gps").onclick = detect;

tab("harian");
fill();
render();
tick();
setInterval(tick, 1000);
setInterval(render, 60000);
if (GPS_OTOMATIS && !loc.manual) detect();

// ----- 10. Unduh jadwal imsakiyah -----
const barisTabel = () => [...$("tbl").rows].map((r) => [...r.cells].map((c) => c.textContent));
const namaFile = (ext) => $("iTitle").textContent.replace(/[^a-z0-9]+/gi, "-") + "." + ext;
function simpan(blob, nama) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function gambarJadwal() {
  const rows = barisTabel(), W = 1240, tinggi = 36, atas = 160, H = atas + rows.length * tinggi + 70;
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = W * 2;
  c.height = H * 2;
  g.scale(2, 2);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#1d1533";
  g.fillRect(0, 0, W, 126);
  g.fillStyle = "#c9a063";
  g.fillRect(0, 126, W, 4);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#e6c48c";
  g.font = "600 32px Spectral, Georgia, serif";
  g.fillText($("iTitle").textContent, W / 2, 48);
  g.fillStyle = "#fff";
  g.font = "16px system-ui, sans-serif";
  g.fillText($("iNote").textContent, W / 2, 92, W - 60);
  rows.forEach((r, i) => {
    const y = atas + i * tinggi;
    if (i === 0 || i % 2 === 0) {
      g.fillStyle = i === 0 ? "#e9e1d2" : "#f7f4ee";
      g.fillRect(40, y, W - 80, tinggi);
    }
    g.fillStyle = "#221a35";
    g.font = (i === 0 ? "bold " : "") + "16px system-ui, sans-serif";
    r.forEach((teks, k) => g.fillText(teks, k === 0 ? 140 : 300 + (k - 1) * 120, y + tinggi / 2));
  });
  g.fillStyle = "#6a6076";
  g.font = "14px system-ui, sans-serif";
  g.fillText("ZIJFUADY × MEEUS · Supported by OLIA", W / 2, H - 30);
  return c;
}
function unduh(jenis) {
  const status = (t) => ($("copied").textContent = t);
  if (jenis === "csv") {
    const isi = [[$("iTitle").textContent], [$("iNote").textContent], ...barisTabel()]
      .map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");
    simpan(new Blob(["\ufeff" + isi], { type: "text/csv;charset=utf-8" }), namaFile("csv"));
  } else {
    const c = gambarJadwal();
    if (jenis === "pdf") {
      if (!window.jspdf) return status("Pustaka PDF gagal dimuat. Periksa internet.");
      const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
      const skala = Math.min(190 / c.width, 277 / c.height), w = c.width * skala, h = c.height * skala;
      pdf.addImage(c.toDataURL("image/jpeg", 0.95), "JPEG", (210 - w) / 2, 10, w, h);
      pdf.save(namaFile("pdf"));
    } else {
      c.toBlob((b) => simpan(b, namaFile(jenis)), jenis === "jpg" ? "image/jpeg" : "image/png", 0.95);
    }
  }
  status("Unduhan dimulai.");
}
document.querySelectorAll("[data-unduh]").forEach((b) => (b.onclick = () => unduh(b.dataset.unduh)));

// ----- 11. Langit tampilan utama mengikuti waktu shalat -----
function langit() {
  const n = nowLocal(),
    w = calc(new Date(iso(n) + "T00:00:00Z")).w,
    h = n.getUTCHours() + n.getUTCMinutes() / 60 + n.getUTCSeconds() / 3600;
  // dibulatkan sama seperti jadwal yang tampil
  const masuk = (k) =>
    (k === "terbit" ? Math.floor(w[k] * 60 + 1e-9) : Math.ceil(w[k] * 60 - 1e-9)) / 60;
  let fase = "isya"; // sebelum Imsak masih langit malam
  ORDER.forEach(([k]) => {
    if (h >= masuk(k)) fase = k;
  });
  document.querySelector("header").dataset.langit = fase;
  matahari(h, iso(n), fase);
}
// Posisi matahari saat ini pada diagram (skala sama dengan fungsi diagram)
function matahari(h, hariIni, fase) {
  const lama = $("kini");
  if (lama) lama.remove();
  if (iso(date) !== hariIni) return; // diagram sedang menampilkan tanggal lain
  const r = calc(date);
  const a = asin(sin(loc.lat) * sin(r.s.dec) + cos(loc.lat) * cos(r.s.dec) * cos(15 * (h - r.mp)));
  const x = 20 + (h / 24) * 960,
    y = 115 - a * 1.05,
    siang = a > -0.833;
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  g.id = "kini";
  g.setAttribute("class", siang ? "siang" : "malam");
  g.innerHTML =
    `<title>Posisi matahari sekarang (${fase})</title>` +
    `<line x1="${x}" x2="${x}" y1="${y}" y2="115"/>` +
    `<circle class="halo" cx="${x}" cy="${y}" r="20"/>` +
    `<circle class="inti" cx="${x}" cy="${y}" r="9"/>`;
  $("sun").append(g);
}

langit();
setInterval(langit, 1000);
