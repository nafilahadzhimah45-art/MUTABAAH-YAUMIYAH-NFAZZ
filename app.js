/**
 * ============================================================================
 * LOGIKA FRONTEND MUTABA'AH YAUMIYAH (VANILLA JS)
 * ============================================================================
 */

let STATE = {
  token: sessionStorage.getItem('mutabaah_token') || '',
  user: JSON.parse(sessionStorage.getItem('mutabaah_user') || 'null'),
  indikator: [],
  tanggalAktif: getTodayStr(),
  centangSet: new Set(),
  dashboardSantri: null,
  binaanList: [],
  detailSantriId: '',
  slideIdx: 0,
  liteMode: localStorage.getItem('mutabaah_lite') === '1'
};

// SVG Fallback Bulan Sabit & Bintang
const FALLBACK_LOGO_SVG = `
  <svg viewBox="0 0 64 64" width="75%" height="75%" aria-hidden="true">
    <path d="M38 12c-11 0-20 9-20 20s9 20 20 20c5 0 10-2 13-5-3 1-6 2-9 2-10 0-18-8-18-18s8-18 18-18c2 0 3 0 5 1-3-1-6-2-9-2z" fill="#FFD60A"/>
    <polygon points="46,16 48,21 53,21 49,24 50,29 46,26 42,29 43,24 39,21 44,21" fill="#FFF3B0"/>
  </svg>
`;

// ============================================================================
// 1. INISIALISASI HALAMAN
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
  renderLogos();
  applyLiteMode(STATE.liteMode);
  setupNetworkListeners();

  // Toggle tampilkan password
  const btnEye = document.getElementById('btn-toggle-pass');
  const inpPass = document.getElementById('login-password');
  if (btnEye && inpPass) {
    btnEye.addEventListener('click', () => {
      const isPass = inpPass.type === 'password';
      inpPass.type = isPass ? 'text' : 'password';
      btnEye.textContent = isPass ? 'Sembunyi' : 'Lihat';
    });
  }

  // Submit Login
  document.getElementById('form-login').addEventListener('submit', handleLoginSubmit);

  // Persetujuan Pilot (Lampiran 7-1B)
  document.getElementById('btn-setuju-pilot').addEventListener('click', handleSetujuPilotClick);

  // Form Wajib Ganti Password
  document.getElementById('form-force-password').addEventListener('submit', handleForcePasswordSubmit);

  // Cek sesi tersimpan
  if (STATE.token && STATE.user) {
    masukKeAplikasi(STATE.user);
  }
});

function renderLogos() {
  const html = APP_CONFIG.LOGO_URL
    ? `<img src="${APP_CONFIG.LOGO_URL}" alt="Logo Sekolah" onerror="this.parentElement.innerHTML=\`${FALLBACK_LOGO_SVG}\`">`
    : FALLBACK_LOGO_SVG;
  const loginBox = document.getElementById('login-logo-box');
  const headerBox = document.getElementById('header-logo-box');
  if (loginBox) loginBox.innerHTML = html;
  if (headerBox) headerBox.innerHTML = html;
}

function toggleLiteMode() {
  STATE.liteMode = !STATE.liteMode;
  localStorage.setItem('mutabaah_lite', STATE.liteMode ? '1' : '0');
  applyLiteMode(STATE.liteMode);
}

function applyLiteMode(isLite) {
  document.body.classList.toggle('lite-mode', isLite);
  const b1 = document.getElementById('btn-lite-login');
  const b2 = document.getElementById('btn-lite-header');
  if (b1) b1.textContent = 'Mode Ringan: ' + (isLite ? 'Aktif' : 'Mati');
  if (b2) b2.textContent = isLite ? 'Ringan: ON' : 'Mode Ringan';
}

// ============================================================================
// 2. KOMUNIKASI API (POST text/plain MENGHINDARI PREFLIGHT CORS)
// ============================================================================

async function callApi(action, payload = {}) {
  if (!APP_CONFIG.API_URL || APP_CONFIG.API_URL.includes('TEMPEL_URL')) {
    return { ok: false, error: 'URL API belum diatur di file config.js.' };
  }

  const body = Object.assign({ action, token: STATE.token }, payload);
  try {
    const res = await fetch(APP_CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    if (json.code === 'UNAUTHORIZED') {
      doLogout(true);
    }
    return json;
  } catch (err) {
    return { ok: false, error: 'Koneksi terputus atau sinyal lemah.', offline: true };
  }
}

// ============================================================================
// 3. LOGIN, ONBOARDING (7-1B & GANTI PASSWORD) & LOGOUT
// ============================================================================

async function handleLoginSubmit(e) {
  e.preventDefault();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errBox = document.getElementById('login-error');
  const btn = document.getElementById('btn-login-submit');

  errBox.classList.add('hidden');
  btn.disabled = true;
  btn.textContent = 'Memeriksa akun...';

  const res = await callApi('login', { username, password });
  btn.disabled = false;
  btn.textContent = 'Masuk ke Aplikasi';

  if (!res.ok) {
    errBox.textContent = res.error || 'Gagal login.';
    errBox.classList.remove('hidden');
    return;
  }

  STATE.token = res.data.token;
  STATE.user = res.data;
  sessionStorage.setItem('mutabaah_token', STATE.token);
  sessionStorage.setItem('mutabaah_user', JSON.stringify(STATE.user));

  masukKeAplikasi(STATE.user);
}

function masukKeAplikasi(user) {
  document.getElementById('view-login').classList.add('hidden');

  // Cek apakah perlu persetujuan pilot atau ganti password wajib
  if (!user.setuju_pilot || user.wajib_ganti_password) {
    document.getElementById('view-onboarding').classList.remove('hidden');
    document.querySelectorAll('.user-nama-display').forEach(el => el.textContent = user.nama);

    if (!user.setuju_pilot) {
      document.getElementById('card-consent').classList.remove('hidden');
      document.getElementById('card-force-password').classList.add('hidden');
    } else {
      document.getElementById('card-consent').classList.add('hidden');
      document.getElementById('card-force-password').classList.remove('hidden');
    }
    return;
  }

  // Masuk ke Shell Utama sesuai peran
  document.getElementById('view-onboarding').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');

  document.getElementById('header-user-name').textContent = user.nama;
  document.getElementById('header-role-badge').textContent = user.peran;
  if (user.pengaturan && user.pengaturan.nama_sekolah) {
    document.getElementById('header-school-name').textContent = user.pengaturan.nama_sekolah;
  }

  // Sembunyikan semua panel peran terlebih dahulu
  ['role-santri', 'role-ortu', 'role-musyrif', 'role-admin'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });

  if (user.peran === 'santri') {
    document.getElementById('role-santri').classList.remove('hidden');
    initSantriView();
  } else if (user.peran === 'ortu') {
    document.getElementById('role-ortu').classList.remove('hidden');
    initOrtuView();
  } else if (user.peran === 'musyrif') {
    document.getElementById('role-musyrif').classList.remove('hidden');
    initMusyrifView();
  } else if (user.peran === 'admin') {
    document.getElementById('role-admin').classList.remove('hidden');
    initAdminView();
  }
}

async function handleSetujuPilotClick() {
  const btn = document.getElementById('btn-setuju-pilot');
  btn.disabled = true;
  const res = await callApi('setujuiPilot');
  btn.disabled = false;
  if (res.ok) {
    STATE.user.setuju_pilot = true;
    sessionStorage.setItem('mutabaah_user', JSON.stringify(STATE.user));
    masukKeAplikasi(STATE.user);
  }
}

async function handleForcePasswordSubmit(e) {
  e.preventDefault();
  const lama = document.getElementById('fp-lama').value;
  const baru = document.getElementById('fp-baru').value;
  const konf = document.getElementById('fp-konfirmasi').value;
  const errBox = document.getElementById('fp-error');

  if (baru !== konf) {
    errBox.textContent = 'Konfirmasi password baru tidak cocok.';
    errBox.classList.remove('hidden');
    return;
  }

  const btn = document.getElementById('btn-fp-submit');
  btn.disabled = true;
  const res = await callApi('gantiPassword', { password_lama: lama, password_baru: baru });
  btn.disabled = false;

  if (!res.ok) {
    errBox.textContent = res.error || 'Gagal mengganti password.';
    errBox.classList.remove('hidden');
    return;
  }

  STATE.user.wajib_ganti_password = false;
  sessionStorage.setItem('mutabaah_user', JSON.stringify(STATE.user));
  masukKeAplikasi(STATE.user);
}

async function doLogout(silent = false) {
  if (!silent && STATE.token) {
    await callApi('logout');
  }
  sessionStorage.clear();
  STATE.token = '';
  STATE.user = null;
  location.reload();
}

function switchTab(roleContainerId, btnEl) {
  const container = document.getElementById(roleContainerId);
  container.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  container.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  btnEl.classList.add('active');
  document.getElementById(btnEl.dataset.target).classList.remove('hidden');
}

// ============================================================================
// 4. PERAN SANTRI: INPUT HARIAN, DASHBOARD & REKAP
// ============================================================================

async function initSantriView() {
  const bulanInp = document.getElementById('santri-bulan-input');
  if (bulanInp) bulanInp.value = getTodayStr().substring(0, 7);

  renderDatePillsSantri();
  await sinkronkanAntreanOffline();

  const [indRes, dashRes] = await Promise.all([
    callApi('getIndikator'),
    callApi('getDashboardSantri')
  ]);

  if (indRes.ok) {
    STATE.indikator = indRes.data;
    localStorage.setItem('cache_indikator', JSON.stringify(STATE.indikator));
  } else {
    STATE.indikator = JSON.parse(localStorage.getItem('cache_indikator') || '[]');
  }

  await loadInputTanggalSantri(STATE.tanggalAktif);

  if (dashRes.ok) {
    STATE.dashboardSantri = dashRes.data;
    renderDashboardSantri(dashRes.data);
  }
  loadRekapSantri();
}

function renderDatePillsSantri() {
  const batas = parseInt((STATE.user.pengaturan && STATE.user.pengaturan.batas_hari_mundur) || '2', 10);
  const wrap = document.getElementById('santri-date-pills');
  wrap.innerHTML = '';

  for (let i = 0; i <= batas; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dStr = formatDateLocal(d);
    const label = i === 0 ? 'Hari Ini' : (i === 1 ? 'Kemarin' : 'H-' + i);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'date-pill' + (dStr === STATE.tanggalAktif ? ' active' : '');
    btn.innerHTML = `${label}<br><small>${dStr.slice(5)}</small>`;
    btn.onclick = () => {
      STATE.tanggalAktif = dStr;
      renderDatePillsSantri();
      loadInputTanggalSantri(dStr);
    };
    wrap.appendChild(btn);
  }
}

async function loadInputTanggalSantri(tanggal) {
  STATE.centangSet.clear();
  const res = await callApi('getInputHarian', { tanggal });
  const statusEl = document.getElementById('santri-status-verif');

  if (res.ok && res.data.length > 0) {
    res.data.forEach(item => {
      if (item.nilai === 1) STATE.centangSet.add(item.id_indikator);
    });
    const st = res.data[0].status_verifikasi || 'Belum';
    statusEl.textContent = st;
    statusEl.className = 'status-badge ' + (st === 'Terverifikasi' ? 'status-terverifikasi' : (st === 'Perlu Cek' ? 'status-perlu-cek' : 'status-belum'));
  } else {
    statusEl.textContent = 'Belum Diisi';
    statusEl.className = 'status-badge status-belum';
  }

  renderIndikatorChecklist();
}

function renderIndikatorChecklist() {
  const container = document.getElementById('santri-indikator-container');
  if (!STATE.indikator.length) {
    container.innerHTML = '<p class="muted-text">Daftar indikator belum tersedia.</p>';
    return;
  }

  const kelompokList = ['Wajib', 'Sunnah', 'Akhlak'];
  let html = '';

  kelompokList.forEach(kel => {
    const items = STATE.indikator.filter(x => x.kelompok === kel);
    if (!items.length) return;
    html += `<div class="group-section"><div class="group-heading">Ibadah ${kel}</div>`;
    items.forEach(item => {
      const checked = STATE.centangSet.has(item.id_indikator);
      html += `
        <div class="check-item ${checked ? 'checked' : ''}" onclick="toggleCheckIndikator('${item.id_indikator}')">
          <div class="check-left">
            <div class="custom-box">${checked ? '✓' : ''}</div>
            <span>${item.nama}</span>
          </div>
          <span class="poin-pill">+${item.poin} poin</span>
        </div>
      `;
    });
    html += `</div>`;
  });

  container.innerHTML = html;
  updateLiveScoreSantri();
}

function toggleCheckIndikator(idInd) {
  if (STATE.centangSet.has(idInd)) STATE.centangSet.delete(idInd);
  else STATE.centangSet.add(idInd);
  renderIndikatorChecklist();
}

function updateLiveScoreSantri() {
  let total = 0;
  STATE.indikator.forEach(item => {
    if (STATE.centangSet.has(item.id_indikator)) total += item.poin;
  });
  document.getElementById('santri-live-poin').textContent = total;
}

async function simpanMutabaahSantri() {
  const btn = document.getElementById('btn-simpan-mutabaah');
  const fb = document.getElementById('santri-save-feedback');
  const daftar = Array.from(STATE.centangSet);

  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  const res = await callApi('simpanInput', {
    tanggal: STATE.tanggalAktif,
    daftar_centang: daftar
  });

  btn.disabled = false;
  btn.textContent = 'Simpan Catatan';

  if (res.offline) {
    // Simpan ke antrean offline
    const queue = JSON.parse(localStorage.getItem('offline_queue') || '[]');
    queue.push({ tanggal: STATE.tanggalAktif, daftar_centang: daftar, waktu: Date.now() });
    localStorage.setItem('offline_queue', JSON.stringify(queue));
    updateOfflineBanner();
    fb.textContent = 'Sinyal terputus. Catatan disimpan di HP (Menunggu sinkron).';
    fb.classList.remove('hidden');
    return;
  }

  if (res.ok) {
    fb.textContent = 'Alhamdulillah! Catatan ibadah berhasil disimpan.';
    fb.classList.remove('hidden');
    setTimeout(() => fb.classList.add('hidden'), 4000);
    loadInputTanggalSantri(STATE.tanggalAktif);
    const dashRes = await callApi('getDashboardSantri');
    if (dashRes.ok) {
      STATE.dashboardSantri = dashRes.data;
      renderDashboardSantri(dashRes.data);
    }
  } else {
    alert(res.error || 'Gagal menyimpan catatan.');
  }
}

function renderDashboardSantri(data) {
  document.getElementById('santri-pesan-harian').textContent = data.pesan_semangat;

  const hi = data.statistik.hari_ini;
  if (hi.jumlah_terisi === 0) {
    document.getElementById('reminder-banner').classList.remove('hidden');
  }

  // Progress Ring
  const persen = hi.persen || 0;
  const circumference = 339.29;
  const offset = circumference - (persen / 100) * circumference;
  document.getElementById('santri-ring-circle').style.strokeDashoffset = offset;
  document.getElementById('santri-ring-persen').textContent = persen + '%';
  document.getElementById('santri-ring-poin').textContent = `${hi.poin}/${hi.max_poin} poin`;

  document.getElementById('santri-total-poin').textContent = data.statistik.total_poin;
  document.getElementById('santri-streak').textContent = data.statistik.streak + ' Hari';

  // Lencana Pencapaian Positif
  const badges = [];
  if (data.statistik.streak >= 3) badges.push('Istiqamah 3+ Hari');
  if (data.statistik.streak >= 7) badges.push('Pejuang Sepekan');
  if (persen >= 80) badges.push('Bintang Hari Ini');
  if (data.statistik.total_poin >= 100) badges.push('Klub 100 Poin');
  if (badges.length === 0) badges.push('Langkah Awal Kebaikan');

  document.getElementById('santri-badges').innerHTML = badges.map(b => `<span class="achieve-badge">${b}</span>`).join('');

  // Tren 7 Hari Default
  renderTrenSantri(7);

  // Bintang Pekan Ini (Top 10 Kelas)
  const p = data.peringkat;
  document.getElementById('santri-peringkat-saya').textContent = `Kelas ${p.kelas} • Posisimu: Peringkat ${p.posisi} dari ${p.total_siswa_kelas} santri (${p.total_poin} poin)`;
  document.getElementById('santri-top10-list').innerHTML = p.top_10.map(item => `
    <div class="rank-item ${item.is_me ? 'is-me' : ''}">
      <span><strong>#${item.peringkat}</strong> ${item.nama} ${item.is_me ? '(Kamu)' : ''}</span>
      <span>${item.total_poin} poin</span>
    </div>
  `).join('');

  // Catatan Musyrif
  renderCatatanList('santri-catatan-list', data.catatan);
}

function renderTrenSantri(hari) {
  if (!STATE.dashboardSantri) return;
  document.getElementById('btn-tren-7').classList.toggle('active', hari === 7);
  document.getElementById('btn-tren-30').classList.toggle('active', hari === 30);
  const list = hari === 7 ? STATE.dashboardSantri.statistik.tren_7_hari : STATE.dashboardSantri.statistik.tren_30_hari;
  renderBarChart('santri-chart-container', list);
}

async function loadRekapSantri() {
  const bulan = document.getElementById('santri-bulan-input').value;
  const res = await callApi('getRekapBulanan', { bulan });
  if (res.ok) {
    renderRekapHtml('santri-rekap-content', res.data.siswa, res.data.rekap);
  }
}

// ============================================================================
// 5. PERAN ORANG TUA (BACA SAJA + CAROUSEL PANDUAN)
// ============================================================================

const SLIDES_PANDUAN_ORTU = [
  {
    judul: '1. Pantau dengan Kasih Sayang',
    isi: 'Aplikasi Mutaba\'ah membantu Ayah/Bunda melihat kebiasaan ibadah harian ananda di sekolah maupun di rumah secara transparan dan positif.'
  },
  {
    judul: '2. Membaca Indikator & Progres',
    isi: 'Persentase harian menunjukkan kelengkapan ibadah Wajib, Sunnah, dan Akhlak yang dicatat ananda. Status "Terverifikasi" berarti telah ditinjau oleh Musyrif/ah pembina.'
  },
  {
    judul: '3. Apresiasi Sebelum Evaluasi',
    isi: 'Mulailah percakapan dengan memuji ibadah yang sudah rutin dilakukan ananda. Hindari memarahi atau membandingkan angka ananda dengan santri lain.'
  },
  {
    judul: '4. Sinergi Rumah & Sekolah',
    isi: 'Periksa bagian "Catatan Pembinaan dari Musyrif/ah" secara berkala untuk menyelaraskan dukungan orang tua di rumah dengan bimbingan di sekolah.'
  }
];

async function initOrtuView() {
  document.getElementById('ortu-bulan-input').value = getTodayStr().substring(0, 7);
  renderSlidePanduan();

  const res = await callApi('getDashboardOrtu');
  if (res.ok) {
    const d = res.data;
    document.getElementById('ortu-nama-anak').textContent = d.anak.nama;
    document.getElementById('ortu-kelas-anak').textContent = d.anak.kelas;
    document.getElementById('ortu-musyrif-anak').textContent = d.anak.musyrif;

    const hi = d.statistik.hari_ini;
    const stEl = document.getElementById('ortu-status-hari-ini');
    stEl.textContent = hi.status_verifikasi;
    stEl.className = 'status-badge ' + (hi.status_verifikasi === 'Terverifikasi' ? 'status-terverifikasi' : 'status-belum');

    document.getElementById('ortu-persen-hari').textContent = hi.persen + '%';
    document.getElementById('ortu-poin-hari').textContent = `${hi.poin}/${hi.max_poin} poin`;
    document.getElementById('ortu-streak').textContent = d.statistik.streak + ' Hari';

    const p = d.peringkat_anak;
    document.getElementById('ortu-peringkat').textContent = `Peringkat ${p.posisi} dari ${p.total_siswa_kelas}`;
    document.getElementById('ortu-total-poin').textContent = `Kelas ${p.kelas} • Total ${p.total_poin} poin`;

    renderBarChart('ortu-chart-7', d.statistik.tren_7_hari);
    renderCatatanList('ortu-catatan-list', d.catatan);
  }
  loadRekapOrtu();
}

function renderSlidePanduan() {
  const s = SLIDES_PANDUAN_ORTU[STATE.slideIdx];
  document.getElementById('slide-indicator').textContent = `${STATE.slideIdx + 1} / ${SLIDES_PANDUAN_ORTU.length}`;
  document.getElementById('panduan-slide-box').innerHTML = `
    <div style="font-size:2.4rem;margin-bottom:0.5rem;">🌙</div>
    <h4 style="color:var(--purple-main);margin-bottom:0.5rem;">${s.judul}</h4>
    <p>${s.isi}</p>
  `;
}

function gantiSlidePanduan(delta) {
  STATE.slideIdx = (STATE.slideIdx + delta + SLIDES_PANDUAN_ORTU.length) % SLIDES_PANDUAN_ORTU.length;
  renderSlidePanduan();
}

async function loadRekapOrtu() {
  const bulan = document.getElementById('ortu-bulan-input').value;
  const res = await callApi('getRekapBulanan', { bulan });
  if (res.ok) {
    renderRekapHtml('ortu-rekap-content', res.data.siswa, res.data.rekap);
  }
}

// ============================================================================
// 6. PERAN MUSYRIF / MUSYRIFAH
// ============================================================================

async function initMusyrifView() {
  document.getElementById('musyrif-tgl-cek').value = getTodayStr();
  document.getElementById('musyrif-bulan-input').value = getTodayStr().substring(0, 7);

  const indRes = await callApi('getIndikator');
  if (indRes.ok) STATE.indikator = indRes.data;

  await loadBinaanMusyrif();
  loadRekapBinaan();
}

async function loadBinaanMusyrif() {
  const tanggal = document.getElementById('musyrif-tgl-cek').value || getTodayStr();
  const res = await callApi('getBinaan', { tanggal });
  const wrap = document.getElementById('musyrif-binaan-list');

  if (!res.ok) {
    wrap.innerHTML = `<p class="alert-box">${res.error}</p>`;
    return;
  }

  STATE.binaanList = res.data;
  if (!res.data.length) {
    wrap.innerHTML = '<p class="muted-text">Belum ada santri binaan terdaftar.</p>';
    return;
  }

  wrap.innerHTML = res.data.map(b => {
    const sudahIsi = b.jumlah_indikator > 0;
    const tone = b.persen_minggu_ini >= 70 ? 'tone-green' : 'tone-yellow';
    const stClass = b.status_verifikasi === 'Terverifikasi' ? 'status-terverifikasi' : 'status-belum';
    return `
      <div class="binaan-card ${tone}">
        <div class="flex-gap">
          <input type="checkbox" class="binaan-cb" value="${b.id_siswa}" ${sudahIsi && b.status_verifikasi !== 'Terverifikasi' ? 'checked' : ''} ${!sudahIsi ? 'disabled' : ''}>
          <div>
            <strong>${b.nama}</strong> <span class="badge-pill badge-purple">${b.kelas}</span>
            <div class="muted-text">Hari ini: ${b.jumlah_indikator} ibadah • Pekan ini: ${b.persen_minggu_ini}%</div>
          </div>
        </div>
        <div class="flex-gap">
          <span class="status-badge ${stClass}">${b.status_verifikasi}</span>
          <button type="button" class="btn btn-secondary btn-sm" onclick="bukaDetailSantri('${b.id_siswa}', '${b.nama.replace(/'/g, "\\'")}')">Detail</button>
        </div>
      </div>
    `;
  }).join('');
}

function toggleSelectAllBinaan(checked) {
  document.querySelectorAll('.binaan-cb:not(:disabled)').forEach(cb => cb.checked = checked);
}

async function verifikasiMassal() {
  const selected = Array.from(document.querySelectorAll('.binaan-cb:checked')).map(cb => cb.value);
  if (!selected.length) {
    alert('Pilih minimal satu santri yang sudah mengisi mutaba\'ah.');
    return;
  }
  const tanggal = document.getElementById('musyrif-tgl-cek').value;
  const res = await callApi('verifikasi', { tanggal, daftar_siswa: selected, status: 'Terverifikasi' });
  if (res.ok) {
    alert(`Berhasil memverifikasi ${selected.length} santri.`);
    loadBinaanMusyrif();
  } else {
    alert(res.error || 'Gagal verifikasi.');
  }
}

async function bukaDetailSantri(idSiswa, nama) {
  STATE.detailSantriId = idSiswa;
  const panel = document.getElementById('musyrif-detail-panel');
  panel.classList.remove('hidden');
  document.getElementById('detail-santri-nama').textContent = 'Detail Ibadah: ' + nama;

  const tanggal = document.getElementById('musyrif-tgl-cek').value;
  const res = await callApi('getInputHarian', { tanggal, id_siswa: idSiswa });
  const checkedSet = new Set((res.ok ? res.data : []).map(x => x.id_indikator));

  document.getElementById('detail-santri-indikator').innerHTML = STATE.indikator.map(ind => `
    <div style="padding:0.35rem 0;border-bottom:1px solid #f0ebfa;">
      ${checkedSet.has(ind.id_indikator) ? '✅' : '⬜'} <strong>[${ind.kelompok}]</strong> ${ind.nama}
    </div>
  `).join('');
  panel.scrollIntoView({ behavior: 'smooth' });
}

function tutupDetailSantri() {
  document.getElementById('musyrif-detail-panel').classList.add('hidden');
}

async function verifikasiSatu(status) {
  if (!STATE.detailSantriId) return;
  const tanggal = document.getElementById('musyrif-tgl-cek').value;
  const res = await callApi('verifikasi', { tanggal, id_siswa: STATE.detailSantriId, status });
  if (res.ok) {
    alert('Status diperbarui menjadi: ' + status);
    loadBinaanMusyrif();
  } else {
    alert(res.error);
  }
}

async function kirimCatatanSantri() {
  const isi = document.getElementById('musyrif-catatan-input').value.trim();
  if (!isi || !STATE.detailSantriId) return;
  const res = await callApi('tulisCatatan', { id_siswa: STATE.detailSantriId, isi });
  if (res.ok) {
    document.getElementById('musyrif-catatan-input').value = '';
    alert('Catatan pembinaan berhasil dikirim ke santri dan orang tua.');
  } else {
    alert(res.error);
  }
}

async function loadRekapBinaan() {
  const bulan = document.getElementById('musyrif-bulan-input').value;
  const res = await callApi('getRekapBinaan', { bulan });
  if (!res.ok) return;
  STATE.rekapBinaanCache = res.data;
  document.getElementById('musyrif-rekap-table').innerHTML = `
    <table>
      <thead><tr><th>Nama Santri</th><th>Kelas</th><th>Hari Terisi</th><th>Rata-rata</th><th>Total Poin</th></tr></thead>
      <tbody>
        ${res.data.map(r => `<tr><td>${r.nama}</td><td>${r.kelas}</td><td>${r.hari_terisi} hari</td><td>${r.rata_persen}%</td><td>${r.total_poin}</td></tr>`).join('')}
      </tbody>
    </table>
  `;
}

function unduhCsvBinaan() {
  if (!STATE.rekapBinaanCache) return;
  const rows = [['Nama Santri', 'Kelas', 'Bulan', 'Hari Terisi', 'Rata-rata (%)', 'Total Poin']];
  STATE.rekapBinaanCache.forEach(r => rows.push([r.nama, r.kelas, r.bulan, r.hari_terisi, r.rata_persen, r.total_poin]));
  downloadCsv('rekap_binaan.csv', rows);
}

// ============================================================================
// 7. PERAN ADMIN SEKOLAH
// ============================================================================

async function initAdminView() {
  document.getElementById('admin-bulan-ekspor').value = getTodayStr().substring(0, 7);

  const [sumRes, indRes, akunRes, setRes, pesanRes, logRes] = await Promise.all([
    callApi('getRingkasanSekolah'),
    callApi('getIndikator'),
    callApi('kelolaAkun', { sub_action: 'list' }),
    callApi('kelolaPengaturan'),
    callApi('kelolaPesan', { sub_action: 'list' }),
    callApi('getLog')
  ]);

  if (sumRes.ok) {
    const s = sumRes.data;
    document.getElementById('admin-kpi-cards').innerHTML = `
      <div class="card stat-card"><span class="stat-lbl">Mengisi Hari Ini</span><span class="stat-val">${s.mengisi_hari_ini} / ${s.total_siswa}</span><small>${s.persen_partisipasi_hari_ini}% partisipasi</small></div>
      <div class="card stat-card"><span class="stat-lbl">Entri Terverifikasi</span><span class="stat-val">${s.total_entri_terverifikasi}</span><small>Telah dicek musyrif</small></div>
      <div class="card stat-card"><span class="stat-lbl">Menunggu Verifikasi</span><span class="stat-val">${s.total_entri_menunggu}</span><small>Entri pending</small></div>
    `;
  }

  if (indRes.ok) renderAdminIndikator(indRes.data);
  if (akunRes.ok) {
    STATE.adminAkunList = akunRes.data;
    renderAdminAkun(akunRes.data);
  }
  if (setRes.ok) {
    Object.keys(setRes.data).forEach(k => {
      const el = document.getElementById('set-' + k);
      if (el) el.value = setRes.data[k];
    });
  }
  if (pesanRes.ok) {
    document.getElementById('admin-pesan-list').innerHTML = pesanRes.data.map(p => `
      <div class="note-card flex-gap" style="justify-content:space-between;">
        <span>${p.isi}</span>
        <button type="button" class="btn-small btn-warning" onclick="hapusPesanAdmin('${p.id}')">Hapus</button>
      </div>
    `).join('');
  }
  if (logRes.ok) {
    document.getElementById('admin-log-list').innerHTML = `
      <table>
        <thead><tr><th>Waktu</th><th>User</th><th>Aksi</th><th>Hasil</th></tr></thead>
        <tbody>${logRes.data.map(l => `<tr><td>${l.waktu}</td><td>${l.username}</td><td>${l.aksi}</td><td>${l.hasil}</td></tr>`).join('')}</tbody>
      </table>
    `;
  }
}

function renderAdminIndikator(list) {
  document.getElementById('admin-indikator-list').innerHTML = `
    <table>
      <thead><tr><th>Kelompok</th><th>Nama Ibadah</th><th>Poin</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        ${list.map(i => `
          <tr>
            <td>${i.kelompok}</td>
            <td>${i.nama}</td>
            <td>${i.poin}</td>
            <td>${i.aktif ? 'Aktif' : 'Nonaktif'}</td>
            <td class="flex-gap">
              <button type="button" class="btn-small btn-secondary" onclick="toggleIndikatorAdmin('${i.id_indikator}', ${!i.aktif})">${i.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
              <button type="button" class="btn-small btn-warning" onclick="hapusIndikatorAdmin('${i.id_indikator}')">Hapus</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

async function tambahIndikatorAdmin() {
  const kelompok = document.getElementById('adm-ind-kelompok').value;
  const nama = document.getElementById('adm-ind-nama').value.trim();
  const poin = document.getElementById('adm-ind-poin').value;
  if (!nama) return;
  const res = await callApi('kelolaIndikator', { sub_action: 'tambah', kelompok, nama, poin });
  if (res.ok) {
    document.getElementById('adm-ind-nama').value = '';
    const indRes = await callApi('getIndikator');
    if (indRes.ok) renderAdminIndikator(indRes.data);
  }
}

async function toggleIndikatorAdmin(id_indikator, aktif) {
  const res = await callApi('kelolaIndikator', { sub_action: 'ubah', id_indikator, aktif });
  if (res.ok) {
    const indRes = await callApi('getIndikator');
    if (indRes.ok) renderAdminIndikator(indRes.data);
  }
}

async function hapusIndikatorAdmin(id_indikator) {
  if (!confirm('Hapus indikator ini? Jika sudah pernah diisi santri, indikator akan otomatis dinonaktifkan agar riwayat tetap aman.')) return;
  const res = await callApi('kelolaIndikator', { sub_action: 'hapus', id_indikator });
  if (res.ok) {
    const indRes = await callApi('getIndikator');
    if (indRes.ok) renderAdminIndikator(indRes.data);
  }
}

function renderAdminAkun(list) {
  document.getElementById('admin-akun-list').innerHTML = `
    <table>
      <thead><tr><th>Username</th><th>Nama</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        ${list.map(a => `
          <tr>
            <td><strong>${a.username}</strong></td>
            <td>${a.nama}</td>
            <td>${a.peran}</td>
            <td>${a.aktif ? 'Aktif' : 'Nonaktif'}</td>
            <td class="flex-gap">
              <button type="button" class="btn-small btn-warning" onclick="resetPassAdmin('${a.username}')">Reset Password</button>
              <button type="button" class="btn-small btn-secondary" onclick="toggleAkunAdmin('${a.username}')">${a.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function filterTabelAkun() {
  const q = document.getElementById('admin-cari-akun').value.toLowerCase();
  const filtered = (STATE.adminAkunList || []).filter(a => a.username.includes(q) || a.nama.toLowerCase().includes(q));
  renderAdminAkun(filtered);
}

async function resetPassAdmin(username) {
  if (!confirm('Buat password sementara baru untuk akun ' + username + '?')) return;
  const res = await callApi('kelolaAkun', { sub_action: 'resetPassword', username });
  if (res.ok) {
    const box = document.getElementById('admin-reset-result');
    box.innerHTML = `Password baru untuk <strong>${res.data.username}</strong>: <code style="font-size:1.1rem;background:#fff;padding:2px 8px;border-radius:6px;">${res.data.password_sementara}</code> (Catat dan berikan kepada pengguna).`;
    box.classList.remove('hidden');
  }
}

async function toggleAkunAdmin(username) {
  const res = await callApi('kelolaAkun', { sub_action: 'toggleAktif', username });
  if (res.ok) {
    const akunRes = await callApi('kelolaAkun', { sub_action: 'list' });
    if (akunRes.ok) { STATE.adminAkunList = akunRes.data; filterTabelAkun(); }
  }
}

async function simpanPengaturanAdmin() {
  const pengaturan = {
    nama_sekolah: document.getElementById('set-nama_sekolah').value,
    pembina_pai: document.getElementById('set-pembina_pai').value,
    pilot_mulai: document.getElementById('set-pilot_mulai').value,
    pilot_selesai: document.getElementById('set-pilot_selesai').value,
    jam_pengingat: document.getElementById('set-jam_pengingat').value,
    poin_setelah_verifikasi: document.getElementById('set-poin_setelah_verifikasi').value,
    batas_hari_mundur: document.getElementById('set-batas_hari_mundur').value
  };
  const res = await callApi('kelolaPengaturan', { sub_action: 'simpan', pengaturan });
  if (res.ok) alert('Pengaturan berhasil disimpan.');
}

async function tambahPesanAdmin() {
  const isi = document.getElementById('adm-pesan-baru').value.trim();
  if (!isi) return;
  const res = await callApi('kelolaPesan', { sub_action: 'tambah', isi });
  if (res.ok) {
    document.getElementById('adm-pesan-baru').value = '';
    initAdminView();
  }
}

async function hapusPesanAdmin(id) {
  const res = await callApi('kelolaPesan', { sub_action: 'hapus', id });
  if (res.ok) initAdminView();
}

async function eksporCsvSekolah() {
  const bulan = document.getElementById('admin-bulan-ekspor').value;
  const res = await callApi('exportRekap', { bulan });
  if (res.ok) {
    downloadCsv(`rekap_mutabaah_${bulan}.csv`, res.data.rows);
  }
}

// ============================================================================
// 8. KOMPONEN BANTU UI, OFFLINE SYNC & TANGGAL
// ============================================================================

function renderBarChart(containerId, list) {
  const el = document.getElementById(containerId);
  if (!el || !list) return;
  el.innerHTML = list.map(item => `
    <div class="bar-col" title="${item.tanggal}: ${item.persen}% (${item.poin} poin)">
      <div class="bar-fill" style="height:${Math.max(4, item.persen)}%"></div>
      <span class="bar-lbl">${item.tanggal.slice(8)}</span>
    </div>
  `).join('');
}

function renderCatatanList(containerId, list) {
  const el = document.getElementById(containerId);
  if (!list || list.length === 0) {
    el.innerHTML = '<p class="muted-text">Belum ada catatan dari musyrif/ah pembina.</p>';
    return;
  }
  el.innerHTML = list.map(c => `
    <div class="note-card">
      <div class="note-meta">
        <span><strong>${c.musyrif}</strong> ${c.baru ? '<span class="badge-pill badge-yellow">Baru</span>' : ''}</span>
        <span>${c.tanggal}</span>
      </div>
      <p>${c.isi}</p>
    </div>
  `).join('');
}

function renderRekapHtml(containerId, siswa, rekap) {
  document.getElementById(containerId).innerHTML = `
    <div style="margin-bottom:1rem;">
      <h4>${siswa.nama} (Kelas ${siswa.kelas})</h4>
      <p class="muted-text">Bulan: <strong>${rekap.bulan}</strong> • Pembina: ${siswa.musyrif}</p>
    </div>
    <div class="grid-3">
      <div class="stat-box"><span class="stat-val">${rekap.hari_terisi} Hari</span><span class="stat-lbl">Hari Mengisi</span></div>
      <div class="stat-box"><span class="stat-val">${rekap.rata_persen}%</span><span class="stat-lbl">Rata-rata Kelengkapan</span></div>
      <div class="stat-box"><span class="stat-val">${rekap.total_poin}</span><span class="stat-lbl">Total Poin</span></div>
    </div>
    <div class="grid-2 mt-1">
      <div class="card">
        <h4>Amalan Paling Konsisten</h4>
        <ul>${rekap.terkuat.map(x => `<li>${x.nama} (${x.jumlah} kali)</li>`).join('')}</ul>
      </div>
      <div class="card">
        <h4>Peluang Peningkatan Bulan Depan</h4>
        <ul>${rekap.perlu_ditingkatkan.map(x => `<li>${x.nama} (${x.jumlah} kali)</li>`).join('')}</ul>
      </div>
    </div>
  `;
}

function setupNetworkListeners() {
  window.addEventListener('online', () => {
    updateOfflineBanner();
    sinkronkanAntreanOffline();
  });
  window.addEventListener('offline', updateOfflineBanner);
  updateOfflineBanner();
}

function updateOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  const queue = JSON.parse(localStorage.getItem('offline_queue') || '[]');
  if (!navigator.onLine || queue.length > 0) {
    banner.classList.remove('hidden');
    document.getElementById('offline-text').textContent = !navigator.onLine
      ? 'Anda sedang offline. Perubahan disimpan di HP dan akan otomatis terkirim saat online.'
      : `Menunggu sinkronisasi (${queue.length} catatan tersimpan di HP)...`;
  } else {
    banner.classList.add('hidden');
  }
}

async function sinkronkanAntreanOffline() {
  if (!navigator.onLine || !STATE.token) return;
  const queue = JSON.parse(localStorage.getItem('offline_queue') || '[]');
  if (!queue.length) return;

  const sisa = [];
  for (const item of queue) {
    const res = await callApi('simpanInput', { tanggal: item.tanggal, daftar_centang: item.daftar_centang });
    if (!res.ok) sisa.push(item);
  }
  localStorage.setItem('offline_queue', JSON.stringify(sisa));
  updateOfflineBanner();
}

function tutupBannerPengingat() {
  document.getElementById('reminder-banner').classList.add('hidden');
}

function downloadCsv(filename, rows) {
  const csvContent = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}

function getTodayStr() {
  return formatDateLocal(new Date());
}

function formatDateLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
