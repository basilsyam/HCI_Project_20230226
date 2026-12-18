const clinics = [
  {
    id: 1,
    name: 'مركز الشفاء الطبي',
    place: 'غزة · الرمال',
    phone: '08 123 4567',
    doctors: [
      { id: 11, name: 'د. أحمد سالم', specialty: 'طب عام', price: 40, experience: 12 },
      { id: 12, name: 'د. مريم علي', specialty: 'طب الأسنان', price: 60, experience: 8 }
    ]
  },
  {
    id: 2,
    name: 'عيادة الأمل التخصصية',
    place: 'غزة · النصر',
    phone: '08 234 5678',
    doctors: [
      { id: 21, name: 'د. يوسف خالد', specialty: 'طب الأطفال', price: 50, experience: 10 },
      { id: 22, name: 'د. نور حسن', specialty: 'الأمراض الجلدية', price: 70, experience: 9 }
    ]
  }
];

const doctors = clinics.flatMap(clinic =>
  clinic.doctors.map(doctor => ({ ...doctor, clinic: clinic.id, clinicName: clinic.name }))
);
const times = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '13:00'];
const statusLabels = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  rejected: 'لم تتم الموافقة',
  cancelled: 'ملغى'
};
const storageKey = 'cc-bookings';
const app = document.getElementById('app');
const esc = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[character]));

function day(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function sampleBookings() {
  return [
    { id: 1001, doctor: 11, date: day(1), time: '10:00', name: 'سارة أحمد', status: 'confirmed', source: 'patient' },
    { id: 1002, doctor: 21, date: day(2), time: '11:00', name: 'محمد سمير', status: 'pending', source: 'patient' },
    { id: 1003, doctor: 12, date: day(1), time: '09:30', name: 'ليان محمود', status: 'pending', source: 'manual' }
  ];
}

let bookings = [];
let storageWarning = false;
let hadInvalidStorage = false;
let shouldSeedStorage = false;
try {
  const stored = localStorage.getItem(storageKey);
  if (stored === null) {
    bookings = sampleBookings();
    shouldSeedStorage = true;
  } else {
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error('بيانات الحجوزات ليست قائمة صالحة');
    bookings = parsed;
  }
} catch (error) {
  bookings = sampleBookings();
  storageWarning = true;
  hadInvalidStorage = true;
}

let screen = 'home';
let clinicId = 1;
let doctorId = 11;
let editing = null;
let adminClinic = 1;
let adminFilter = 'all';
let query = '';
let patientFilter = 'all';
let selectedTime = '';
let date = day(1);

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(bookings));
    storageWarning = false;
  } catch (error) {
    storageWarning = true;
    notify('تعذّر حفظ التغييرات في هذا المتصفح. ستبقى البيانات متاحة حتى إغلاق الصفحة.');
  }
}

function notify(message) {
  const notice = document.getElementById('notice');
  notice.textContent = message;
  clearTimeout(notify.timeout);
  notify.timeout = setTimeout(() => { notice.textContent = ''; }, 4500);
}

function go(nextScreen) {
  screen = nextScreen;
  editing = null;
  selectedTime = '';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openClinic(id) {
  clinicId = id;
  go('clinic');
}

function openDoctor(id) {
  doctorId = id;
  date = day(1);
  go('doctor');
}

function busy(id, bookingDate, time, except = null) {
  return bookings.some(booking =>
    booking.doctor === id &&
    booking.date === bookingDate &&
    booking.time === time &&
    booking.id !== except &&
    ['pending', 'confirmed'].includes(booking.status)
  );
}

function slotState(id, bookingDate, time, except = null) {
  const currentBooking = bookings.find(booking =>
    booking.id === except &&
    booking.doctor === id &&
    booking.date === bookingDate &&
    booking.time === time
  );
  if (currentBooking) return { key: 'current', label: 'موعدك الحالي', icon: '↺', disabled: true };

  const activeBookings = bookings.filter(booking =>
    booking.doctor === id &&
    booking.date === bookingDate &&
    booking.time === time &&
    booking.id !== except
  );
  if (activeBookings.some(booking => booking.status === 'confirmed')) {
    return { key: 'booked', label: 'محجوز', icon: '▣', disabled: true };
  }
  if (activeBookings.some(booking => booking.status === 'pending')) {
    return { key: 'pending', label: 'بانتظار التأكيد', icon: '◷', disabled: true };
  }
  if (isPastSlot(bookingDate, time)) {
    return { key: 'past', label: 'انتهى الوقت', icon: '—', disabled: true };
  }
  return { key: 'available', label: 'متاح', icon: '✓', disabled: false };
}

function isPastSlot(bookingDate, time) {
  if (bookingDate < day()) return true;
  if (bookingDate !== day()) return false;
  const [hours, minutes] = time.split(':').map(Number);
  const slot = new Date();
  slot.setHours(hours, minutes, 0, 0);
  return slot <= new Date();
}

function pageHeading(title, description, symbol) {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div><span class="heading-icon" aria-hidden="true">${symbol}</span></div>`;
}

function doctorCard(doctor) {
  return `<article class="card doctor-card">
    <span class="doctor-avatar" aria-hidden="true">${esc(doctor.name.replace('د. ', '').charAt(0))}</span>
    <span class="tag">${esc(doctor.specialty)}</span>
    <h3>${esc(doctor.name)}</h3>
    <p>${esc(doctor.clinicName)}</p>
    <div class="card-meta"><span>خبرة ${doctor.experience} سنوات</span><span>${doctor.price} ₪ للكشف</span></div>
    <div class="card-divider"></div>
    <button class="button" onclick="openDoctor(${doctor.id})">اختيار موعد <span aria-hidden="true">←</span></button>
  </article>`;
}

function clinicCard(clinic) {
  return `<article class="card clinic-card">
    <span class="tag">مركز طبي</span>
    <h3>${esc(clinic.name)}</h3>
    <div class="card-meta"><span>${esc(clinic.place)}</span><span>${clinic.doctors.length} أطباء</span></div>
    <p>رعاية طبية موثوقة ومواعيد تناسب يومك.</p>
    <button class="button" onclick="openClinic(${clinic.id})">استكشف العيادة <span aria-hidden="true">←</span></button>
  </article>`;
}

function shortcutCard(icon, title, description, buttonText, action) {
  return `<article class="card shortcut-card">
    <span class="shortcut-icon" aria-hidden="true">${icon}</span>
    <h3>${title}</h3>
    <p>${description}</p>
    <button class="secondary" onclick="${action}">${buttonText}</button>
  </article>`;
}

function homeResults() {
  const search = query.trim().toLocaleLowerCase('ar');
  if (search) {
    const found = doctors.filter(doctor =>
      [doctor.name, doctor.specialty, doctor.clinicName].some(value =>
        value.toLocaleLowerCase('ar').includes(search)
      )
    );
    return found.length
      ? `<div class="grid">${found.map(doctorCard).join('')}</div>`
      : `<div class="empty-state"><span class="empty-icon" aria-hidden="true">⌕</span><h3>لم نعثر على نتائج</h3><p>جرّب البحث باسم طبيب أو تخصص مختلف.</p></div>`;
  }
  return `<div class="grid clinic-grid">${clinics.map(clinicCard).join('')}</div>`;
}

function search(value) {
  query = value;
  const results = document.getElementById('results');
  if (results) results.innerHTML = homeResults();
}

function renderHome() {
  app.innerHTML = `
    <section class="hero" aria-labelledby="welcome-title">
      <div class="hero-copy">
        <p class="eyebrow">صحتك أولويتنا</p>
        <h1 id="welcome-title">رعاية صحية أسهل، تبدأ بموعد</h1>
        <p>اكتشف العيادات والأطباء بالقرب منك، واختر الوقت المناسب لك بخطوات بسيطة.</p>
        <a class="button" href="#clinics">استكشف العيادات <span aria-hidden="true">↓</span></a>
      </div>
      <div class="hero-art" aria-hidden="true">✚</div>
    </section>
    <section class="section" id="clinics">
      <div class="section-heading"><div><span class="section-kicker">رعاية تناسب احتياجك</span><h2>ابحث عن طبيبك</h2><p>ابحث بالتخصص أو اسم الطبيب أو العيادة.</p></div></div>
      <div class="search-wrap"><span class="search-icon" aria-hidden="true">⌕</span><label class="sr-only" for="search">ابحث عن طبيب أو تخصص أو عيادة</label><input id="search" type="search" value="${esc(query)}" oninput="search(this.value)" placeholder="مثال: طب الأسنان"></div>
      <div id="results" aria-live="polite" aria-label="نتائج البحث" style="margin-top:18px">${homeResults()}</div>
    </section>
    <section class="section">
      <div class="section-heading"><div><span class="section-kicker">كل ما تحتاجه في مكان واحد</span><h2>جرّب النموذج التفاعلي</h2><p>انتقل مباشرة لأي صفحة دون تسجيل دخول.</p></div></div>
      <div class="shortcuts">
        ${shortcutCard('▣', 'حجوزاتي', 'تابع حالة مواعيدك التجريبية أو عدّلها وألغِها.', 'فتح حجوزاتي', "go('bookings')")}
        ${shortcutCard('✚', 'صفحة العيادة', 'تعرّف على الأطباء والخدمات المتاحة في مركز الشفاء.', 'عرض العيادة', 'openClinic(1)')}
        ${shortcutCard('◷', 'حجز موعد', 'اختر طبيباً وتاريخاً ووقتاً، ثم أرسل طلب الحجز.', 'اختيار طبيب', 'openDoctor(11)')}
        ${shortcutCard('▤', 'لوحة العيادة', 'راجع الطلبات ووافق عليها أو أضف حجزاً يدوياً.', 'فتح لوحة العيادة', "go('admin')")}
        ${shortcutCard('↻', 'إعادة بيانات العرض', 'أعد حجوزات النموذج إلى حالتها التجريبية الأصلية.', 'إعادة بيانات العينة', 'resetDemo()')}
      </div>
      <div class="demo-note"><span aria-hidden="true">ⓘ</span><span>البيانات المعروضة خيالية ومحفوظة محلياً في هذا المتصفح. لا تدخل معلومات طبية أو شخصية حقيقية.</span></div>
    </section>`;
}

function renderClinic() {
  const clinic = clinics.find(item => item.id === clinicId);
  if (!clinic) {
    app.innerHTML = `<div class="empty-state"><h1>العيادة غير متاحة</h1><button class="button" onclick="go('home')">العودة للرئيسية</button></div>`;
    return;
  }
  const clinicDoctors = doctors.filter(doctor => doctor.clinic === clinic.id);
  app.innerHTML = `
    <button class="secondary small-button back-link" onclick="go('home')">→ العودة للعيادات</button>
    ${pageHeading(clinic.name, `${clinic.place} · ${clinicDoctors.length} أطباء`, '✚')}
    <div class="info-banner"><span aria-hidden="true">ⓘ</span><span>اختر الطبيب المناسب، ثم حدّد موعدك من الأوقات المتاحة. طلبك ينتظر تأكيد العيادة.</span></div>
    <section class="section"><div class="section-heading"><div><h2>أطباؤنا</h2><p>اختر طبيباً للاطلاع على مواعيده المتاحة.</p></div></div><div class="grid">${clinicDoctors.map(doctorCard).join('')}</div></section>
    <section class="card"><h2>معلومات العيادة</h2><div class="card-meta"><span>الموقع: ${esc(clinic.place)}</span><span>الهاتف: ${esc(clinic.phone)}</span></div></section>`;
}

function renderDoctor() {
  const doctor = doctors.find(item => item.id === doctorId);
  if (!doctor) {
    app.innerHTML = `<div class="empty-state"><h1>الطبيب غير متاح</h1><button class="button" onclick="go('home')">العودة للرئيسية</button></div>`;
    return;
  }
  if (date < day()) date = day();
  const dateInput = `<label for="date">تاريخ الموعد</label><input id="date" type="date" min="${day()}" value="${esc(date)}" onchange="setDate(this.value)">`;
  const slots = times.map(time => {
    const state = slotState(doctor.id, date, time, editing);
    const chosen = selectedTime === time ? ' is-selected' : '';
    return `<button type="button" class="slot-button slot-${state.key}${chosen}" ${state.disabled ? 'disabled' : ''} aria-label="${time}، ${state.label}" aria-pressed="${selectedTime === time}" onclick="choose('${time}')"><span class="slot-time">${time}</span><span class="slot-state"><span class="slot-icon" aria-hidden="true">${state.icon}</span>${state.label}</span></button>`;
  }).join('');
  const activeStep = selectedTime ? 3 : 2;
  const stepClass = step => activeStep === step ? 'is-current' : activeStep > step ? 'is-complete' : '';
  app.innerHTML = `
    <button class="secondary small-button back-link" onclick="openClinic(${doctor.clinic})">→ العودة للعيادة</button>
    ${pageHeading(doctor.name, `${doctor.specialty} · ${doctor.clinicName}`, '✚')}
    <div class="workflow" aria-label="خطوات الحجز">
      <div class="workflow-step ${stepClass(1)}"><span class="step-number">1</span><span>اختر الطبيب</span></div>
      <div class="workflow-step ${stepClass(2)}"><span class="step-number">2</span><span>اختر الموعد</span></div>
      <div class="workflow-step ${stepClass(3)}"><span class="step-number">3</span><span>أرسل الطلب</span></div>
    </div>
    <section class="doctor-detail">
      <article class="card">
        <div class="card-top"><div><span class="tag">${doctor.experience} سنوات خبرة</span><h2 style="margin:10px 0 2px">احجز موعداً</h2><p class="muted" style="margin:0">تكلفة الكشف ${doctor.price} ₪</p></div><span class="doctor-avatar" aria-hidden="true">${esc(doctor.name.replace('د. ', '').charAt(0))}</span></div>
        ${dateInput}
        <h3>الأوقات المتاحة</h3>
        <div class="slot-legend" aria-label="دليل حالات المواعيد">
          <span class="slot-legend-item slot-legend-available"><span aria-hidden="true">✓</span> متاح</span>
          <span class="slot-legend-item slot-legend-pending"><span aria-hidden="true">◷</span> بانتظار التأكيد</span>
          <span class="slot-legend-item slot-legend-booked"><span aria-hidden="true">▣</span> محجوز</span>
        </div>
        <p class="muted">اختر وقتاً متاحاً للانتقال إلى تأكيد الطلب.</p>
        <div class="slot-grid">${slots}</div>
        <div id="form">${selectedTime ? bookingForm(doctor, selectedTime) : ''}</div>
      </article>
    </section>`;
}

function setDate(value) {
  date = value;
  selectedTime = '';
  renderDoctor();
}

function bookingForm(doctor, time) {
  const existing = bookings.find(booking => booking.id === editing);
  const rescheduleSummary = existing ? `<section class="reschedule-summary" aria-label="مقارنة الموعد الحالي والجديد">
    <div class="appointment-detail appointment-old">
      <span class="appointment-label">الموعد الحالي</span>
      <strong>${esc(doctor.name)}</strong>
      <span>${esc(existing.date)} · ${esc(existing.time)}</span>
      <span class="status status-${existing.status === 'confirmed' ? 'confirmed' : 'pending'}">${existing.status === 'confirmed' ? 'مؤكد' : 'بانتظار التأكيد'}</span>
    </div>
    <span class="appointment-arrow" aria-hidden="true">←</span>
    <div class="appointment-detail appointment-new">
      <span class="appointment-label">الموعد الجديد</span>
      <strong>${esc(doctor.name)}</strong>
      <span>${esc(date)} · ${esc(time)}</span>
      <span class="status status-pending">بانتظار التأكيد</span>
    </div>
  </section>` : '';
  return `<form class="booking-form" onsubmit="submitBooking(event, '${time}')">
    <h3>${existing ? 'راجع تفاصيل الموعد قبل تأكيد التعديل' : `تأكيد اختيار ${time}`}</h3>
    ${rescheduleSummary}
    ${existing ? '' : `<p class="muted">${esc(doctor.name)} · ${date} · ${time}</p>`}
    <label for="patient">الاسم التجريبي</label>
    <input id="patient" name="patient" required maxlength="60" autocomplete="name" value="${esc(existing ? existing.name : '')}" placeholder="مثال: سارة أحمد">
    <p class="muted">سيظهر الطلب للعيادة بانتظار التأكيد. استخدم اسماً افتراضياً فقط.</p>
    <div class="form-actions"><button class="button">${existing ? 'تأكيد تعديل الموعد' : 'إرسال طلب الحجز'}</button><button type="button" class="secondary" onclick="selectedTime='';renderDoctor()">اختيار وقت آخر</button></div>
  </form>`;
}

function choose(time) {
  if (!date || date < day() || isPastSlot(date, time)) {
    notify('اختر وقتاً وتاريخاً صالحين.');
    renderDoctor();
    return;
  }
  if (busy(doctorId, date, time, editing)) {
    notify('هذا الموعد محجوز. اختر وقتاً آخر.');
    renderDoctor();
    return;
  }
  selectedTime = time;
  renderDoctor();
  const patientInput = document.getElementById('patient');
  if (patientInput) patientInput.focus();
}

function submitBooking(event, time) {
  event.preventDefault();
  if (!date || date < day() || isPastSlot(date, time)) {
    notify('اختر وقتاً وتاريخاً صالحين.');
    renderDoctor();
    return;
  }
  if (busy(doctorId, date, time, editing)) {
    notify('الموعد لم يعد متاحاً. اختر موعداً آخر.');
    selectedTime = '';
    renderDoctor();
    return;
  }
  const name = document.getElementById('patient').value.trim();
  if (!name) return;
  const booking = bookings.find(item => item.id === editing);
  const wasRescheduled = Boolean(booking);
  if (booking) {
    Object.assign(booking, { doctor: doctorId, date, time, name, status: 'pending' });
  } else {
    bookings.push({ id: nextBookingId(), doctor: doctorId, date, time, name, status: 'pending', source: 'patient' });
  }
  save();
  go('bookings');
  notify(wasRescheduled
    ? 'تم تعديل الموعد وإرسال التحديث للعيادة بانتظار التأكيد.'
    : 'تم إرسال طلب الحجز، وهو الآن بانتظار تأكيد العيادة.');
}

function nextBookingId() {
  return Math.max(Date.now(), ...bookings.map(booking => Number(booking.id) || 0)) + 1;
}

function resetDemo() {
  if (!window.confirm('ستُستبدل جميع الحجوزات المحفوظة محلياً ببيانات العرض الافتراضية. هل تريد المتابعة؟')) return;
  bookings = sampleBookings();
  patientFilter = 'all';
  query = '';
  save();
  go('home');
  notify('تمت إعادة بيانات العرض التجريبية.');
}

function bookingCard(booking, isAdmin = false) {
  const doctor = doctors.find(item => item.id === booking.doctor);
  if (!doctor) return '';
  const bookingStatus = Object.prototype.hasOwnProperty.call(statusLabels, booking.status) ? booking.status : 'cancelled';
  const canEdit = !isAdmin && booking.source === 'patient' && ['pending', 'confirmed'].includes(booking.status);
  const canCancel = ['pending', 'confirmed'].includes(booking.status);
  const pendingRequest = isAdmin && booking.status === 'pending';
  return `<article class="card booking-card${pendingRequest ? ' is-pending' : ''}">
    <div class="booking-head"><span class="status status-${bookingStatus}">${esc(statusLabels[bookingStatus])}</span><span class="muted">${booking.source === 'patient' ? 'حجز إلكتروني' : 'حجز من العيادة'}</span>${pendingRequest ? '<span class="pending-priority"><span aria-hidden="true">!</span>يتطلب إجراء</span>' : ''}</div>
    <h3>${esc(doctor.name)} · ${esc(doctor.clinicName)}</h3>
    <p>${esc(booking.name)} · ${esc(booking.date)} · ${esc(booking.time)}</p>
    ${isAdmin && booking.status === 'pending' ? `<div class="actions"><button class="button small-button" onclick="change(${Number(booking.id)}, 'confirmed')">تأكيد الحجز</button><button class="danger-button small-button" onclick="change(${Number(booking.id)}, 'rejected')">رفض الطلب</button></div>` : ''}
    ${canEdit || canCancel ? `<div class="actions">
      ${canEdit ? `<button class="secondary small-button" onclick="edit(${Number(booking.id)})">تعديل الموعد</button>` : ''}
      ${canCancel ? `<button class="danger-button small-button" onclick="change(${Number(booking.id)}, 'cancelled')">إلغاء الموعد</button>` : ''}
    </div>` : ''}
  </article>`;
}

function renderBookings() {
  const patientBookings = bookings.filter(booking => booking.source === 'patient');
  const visible = patientFilter === 'all' ? patientBookings : patientBookings.filter(booking => booking.status === patientFilter);
  const filters = [
    ['all', 'كل المواعيد'],
    ['pending', 'بانتظار التأكيد'],
    ['confirmed', 'مؤكدة']
  ];
  const emptyContent = patientBookings.length
    ? '<div class="empty-state"><span class="empty-icon" aria-hidden="true">▣</span><h2>لا توجد مواعيد بهذه الحالة</h2><p>اختر تصنيفاً آخر لمراجعة حجوزاتك.</p></div>'
    : '<div class="empty-state"><span class="empty-icon" aria-hidden="true">▣</span><h2>لا توجد حجوزات بعد</h2><p>ابدأ باختيار عيادة وطبيب، ثم أرسل طلبك.</p><button class="button" onclick="go(\'home\')">استكشف العيادات</button></div>';
  app.innerHTML = `
    ${pageHeading('حجوزاتي', 'تابع مواعيدك، واعرف حالة كل طلب بوضوح.', '▣')}
    <div class="filters" aria-label="تصفية الحجوزات">${filters.map(([value, label]) => `<button class="filter-button" aria-pressed="${patientFilter === value}" onclick="setPatientFilter('${value}')">${label}</button>`).join('')}</div>
    ${visible.length
      ? `<div class="grid">${visible.map(booking => bookingCard(booking)).join('')}</div>`
      : emptyContent}
    <div class="demo-note"><span aria-hidden="true">ⓘ</span><span>هذه مواعيد تجريبية محفوظة على جهازك. حالات الطلب: بانتظار التأكيد، مؤكد، أو لم تتم الموافقة.</span></div>`;
}

function setPatientFilter(filter) {
  patientFilter = filter;
  renderBookings();
}

function renderAdmin() {
  const clinicBookings = bookings
    .filter(booking => doctors.find(doctor => doctor.id === booking.doctor)?.clinic === adminClinic)
    .sort((a, b) => {
      const priority = { pending: 0, confirmed: 1, rejected: 2, cancelled: 3 };
      return (priority[a.status] ?? 4) - (priority[b.status] ?? 4) ||
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });
  const pendingCount = clinicBookings.filter(booking => booking.status === 'pending').length;
  const confirmedCount = clinicBookings.filter(booking => booking.status === 'confirmed').length;
  const closedCount = clinicBookings.filter(booking => ['rejected', 'cancelled'].includes(booking.status)).length;
  const visibleBookings = adminFilter === 'all'
    ? clinicBookings
    : adminFilter === 'closed'
      ? clinicBookings.filter(booking => ['rejected', 'cancelled'].includes(booking.status))
      : clinicBookings.filter(booking => booking.status === adminFilter);
  const clinic = clinics.find(item => item.id === adminClinic);
  app.innerHTML = `
    ${pageHeading('لوحة إدارة العيادة', 'نظرة سريعة على المواعيد وطلبات المرضى.', '▤')}
    <div class="info-banner"><span aria-hidden="true">ⓘ</span><span>وضع تجريبي للموظف، دون حسابات أو تسجيل دخول. يمكنك تأكيد الطلبات وإضافة مواعيد افتراضية.</span></div>
    <div class="field" style="max-width:520px"><label for="clinic">العيادة</label><select id="clinic" onchange="adminClinic=Number(this.value);adminFilter='all';renderAdmin()">${clinics.map(item => `<option value="${item.id}" ${item.id === adminClinic ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></div>
    <div class="stats-grid">
      <article class="card stat-card"><span class="stat-icon">◷</span><div><p>بانتظار التأكيد</p><strong>${pendingCount}</strong></div></article>
      <article class="card stat-card"><span class="stat-icon confirmed">✓</span><div><p>مواعيد مؤكدة</p><strong>${confirmedCount}</strong></div></article>
      <article class="card stat-card"><span class="stat-icon total">▤</span><div><p>إجمالي المواعيد</p><strong>${clinicBookings.length}</strong></div></article>
    </div>
    <div class="admin-layout">
      <section class="card">
        <h2>إضافة حجز يدوي</h2><p class="muted">أضف موعداً لمراجع اتصل بالعيادة.</p>
        <form onsubmit="manual(event)">
          <div class="field"><label for="md">الطبيب</label><select id="md" onchange="clearManualFeedback()">${doctors.filter(doctor => doctor.clinic === adminClinic).map(doctor => `<option value="${doctor.id}">${esc(doctor.name)}</option>`).join('')}</select></div>
          <div class="field"><label for="mn">اسم تجريبي</label><input id="mn" required maxlength="60" oninput="clearManualFeedback()" placeholder="مثال: ليان محمود"></div>
          <div class="form-grid">
            <div class="field"><label for="mt">التاريخ</label><input id="mt" type="date" min="${day()}" value="${day(1)}" onchange="clearManualFeedback()" required></div>
            <div class="field"><label for="ms">الوقت</label><select id="ms" onchange="clearManualFeedback()">${times.map(time => `<option value="${time}">${time}</option>`).join('')}</select></div>
          </div>
          <div id="manual-feedback" class="conflict-message" role="alert" hidden></div>
          <button class="button">إضافة وتأكيد الحجز</button>
        </form>
      </section>
      <section>
        <div class="section-heading"><div><h2>جدول ${esc(clinic.name)}</h2><p>راجع الطلبات وحدث حالتها.</p></div></div>
        <div class="admin-filters" role="group" aria-label="تصفية مواعيد العيادة">
          <button class="filter-button" aria-pressed="${adminFilter === 'all'}" onclick="setAdminFilter('all')">كل المواعيد <span class="filter-count">${clinicBookings.length}</span></button>
          <button class="filter-button filter-pending" aria-pressed="${adminFilter === 'pending'}" onclick="setAdminFilter('pending')">بانتظار التأكيد <span class="filter-count">${pendingCount}</span></button>
          <button class="filter-button" aria-pressed="${adminFilter === 'confirmed'}" onclick="setAdminFilter('confirmed')">مؤكدة <span class="filter-count">${confirmedCount}</span></button>
          <button class="filter-button" aria-pressed="${adminFilter === 'closed'}" onclick="setAdminFilter('closed')">مرفوضة أو ملغاة <span class="filter-count">${closedCount}</span></button>
        </div>
        ${visibleBookings.length
          ? visibleBookings.map(booking => bookingCard(booking, true)).join('')
          : `<div class="empty-state"><span class="empty-icon" aria-hidden="true">▤</span><h3>${clinicBookings.length ? 'لا توجد مواعيد ضمن هذا التصنيف' : 'لا توجد مواعيد لهذه العيادة'}</h3><p>${clinicBookings.length ? 'اختر تصنيفاً آخر لمراجعة جدول العيادة.' : 'أضف حجزاً تجريبياً لتجربة تدفق العيادة.'}</p></div>`}
      </section>
    </div>`;
}

function setAdminFilter(filter) {
  adminFilter = filter;
  renderAdmin();
}

function change(id, nextStatus) {
  const booking = bookings.find(item => item.id === id);
  if (!booking) {
    notify('لم يتم العثور على هذا الحجز.');
    return;
  }
  if (nextStatus === 'cancelled' && !window.confirm('هل تريد إلغاء هذا الموعد؟')) return;
  booking.status = nextStatus;
  save();
  render();
  notify('تم تحديث حالة الموعد.');
}

function edit(id) {
  const booking = bookings.find(item => item.id === id);
  if (!booking || booking.source !== 'patient') {
    notify('لا يمكن تعديل هذا الحجز من صفحة المريض.');
    return;
  }
  editing = id;
  doctorId = booking.doctor;
  date = booking.date < day() ? day(1) : booking.date;
  selectedTime = '';
  screen = 'doctor';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function manual(event) {
  event.preventDefault();
  clearManualFeedback();
  const doctor = Number(document.getElementById('md').value);
  const bookingDate = document.getElementById('mt').value;
  const time = document.getElementById('ms').value;
  const name = document.getElementById('mn').value.trim();
  if (!name || !bookingDate || bookingDate < day() || isPastSlot(bookingDate, time)) {
    notify('أدخل اسماً تجريبياً واختر تاريخاً ووقتاً صالحين.');
    return;
  }
  if (busy(doctor, bookingDate, time)) {
    showManualConflict(doctor, bookingDate, time);
    return;
  }
  bookings.push({ id: nextBookingId(), doctor, date: bookingDate, time, name, status: 'confirmed', source: 'manual' });
  save();
  renderAdmin();
  notify('تمت إضافة الحجز وتأكيده.');
}

function availableAlternativeTimes(doctor, bookingDate, requestedTime) {
  const requestedIndex = times.indexOf(requestedTime);
  const orderedTimes = requestedIndex < 0
    ? times
    : [...times.slice(requestedIndex + 1), ...times.slice(0, requestedIndex).reverse()];
  return orderedTimes
    .filter(time => !busy(doctor, bookingDate, time) && !isPastSlot(bookingDate, time))
    .slice(0, 3);
}

function showManualConflict(doctorId, bookingDate, requestedTime) {
  const feedback = document.getElementById('manual-feedback');
  const doctor = doctors.find(item => item.id === doctorId);
  const alternatives = availableAlternativeTimes(doctorId, bookingDate, requestedTime);
  const suggestionContent = alternatives.length
    ? `<div class="alternative-list"><span class="alternative-heading">أوقات بديلة متاحة</span><div class="alternative-times">${alternatives.map(time => `<button type="button" class="secondary small-button" onclick="useAlternativeTime('${time}')">${time} · متاح</button>`).join('')}</div></div>`
    : '<p class="conflict-no-alternatives">لا توجد أوقات أخرى متاحة لهذا الطبيب في هذا اليوم. جرّب تاريخاً آخر.</p>';
  feedback.innerHTML = `<div class="conflict-heading"><span class="conflict-icon" aria-hidden="true">!</span><div><strong>تعذّرت إضافة الحجز: الموعد محجوز مسبقاً</strong><p>${esc(doctor ? doctor.name : 'الطبيب')} · ${esc(bookingDate)} · ${esc(requestedTime)}</p></div></div>${suggestionContent}`;
  feedback.hidden = false;
}

function useAlternativeTime(time) {
  const timeField = document.getElementById('ms');
  if (!times.includes(time) || !timeField) return;
  timeField.value = time;
  clearManualFeedback();
  timeField.focus();
}

function clearManualFeedback() {
  const feedback = document.getElementById('manual-feedback');
  if (!feedback) return;
  feedback.hidden = true;
  feedback.textContent = '';
}

function render() {
  document.querySelectorAll('[data-nav]').forEach(button => {
    if (button.dataset.nav === screen || (screen === 'clinic' || screen === 'doctor') && button.dataset.nav === 'home') {
      button.setAttribute('aria-current', 'page');
    } else {
      button.removeAttribute('aria-current');
    }
  });
  if (screen === 'home') renderHome();
  else if (screen === 'clinic') renderClinic();
  else if (screen === 'doctor') renderDoctor();
  else if (screen === 'bookings') renderBookings();
  else if (screen === 'admin') renderAdmin();
  else {
    screen = 'home';
    renderHome();
  }
}

if (shouldSeedStorage) save();
render();
if (hadInvalidStorage) notify('تعذّر قراءة الحجوزات السابقة؛ تم تحميل بيانات تجريبية جديدة.');
else if (storageWarning) notify('تعذّر الوصول إلى التخزين المحلي؛ قد لا تُحفظ التغييرات بعد إغلاق الصفحة.');
