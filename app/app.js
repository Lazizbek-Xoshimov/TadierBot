/**
 * TadierBot Mini App — Asosiy JavaScript
 * Telegram WebApp SDK, Tab Navigatsiyasi, So'z Trenajyori va Admin CRUD
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Telegram WebApp obyektini sozlash
  const tg = window.Telegram?.WebApp;

  function notify(msg) {
    if (tg?.showAlert) {
      tg.showAlert(msg);
    } else {
      alert(msg);
    }
  }

  function triggerHaptic(style = 'light') {
    if (tg?.HapticFeedback) {
      try {
        if (style === 'success' || style === 'error' || style === 'warning') {
          tg.HapticFeedback.notificationOccurred(style);
        } else {
          tg.HapticFeedback.impactOccurred(style);
        }
      } catch (e) {
        // Fallback silently if platform doesn't support specific haptic
      }
    }
  }

  const SVG_PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="margin-left:2px;"><path d="M8 5.5v13l10.5-6.5L8 5.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  const SVG_PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>';

  // Nemischa talaffuz qilish yordamchisi (Web Speech API)
  function getPreferredGermanVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.find(v => /^de[-_]DE$/i.test(v.lang))
      || voices.find(v => /^de\b/i.test(v.lang))
      || voices.find(v => /german|deutsch/i.test(v.name || ''))
      || null;
  }

  function speakGerman(text) {
    if ('speechSynthesis' in window && text) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const deVoice = getPreferredGermanVoice();
      if (deVoice) utter.voice = deVoice;
      utter.lang = deVoice?.lang || 'de-DE';
      utter.rate = 0.85;
      window.speechSynthesis.speak(utter);
    }
  }

  if ('speechSynthesis' in window && window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  }

  // HTML xavfsizlantirish (XSS va matn formatlash uchun)
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function syncTelegramTheme() {
    const tgScheme = tg?.colorScheme;
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = tgScheme ? tgScheme === 'dark' : prefersDark;
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }
  syncTelegramTheme();
  tg?.onEvent?.('themeChanged', syncTelegramTheme);
  window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', syncTelegramTheme);

  if (tg) {
    tg.ready();
    tg.expand();

    // Foydalanuvchi ma'lumotlarini o'qish (Telegram profil)
    const user = tg.initDataUnsafe?.user;
    if (user) {
      const firstName = user.first_name || user.username || 'Foydalanuvchi';
      const displayName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || 'Foydalanuvchi';

      const greetingEl = document.getElementById('user-name');
      if (greetingEl) greetingEl.textContent = `Xayrli kun, ${firstName}!`;
      const profNameEl = document.getElementById('prof-name');
      if (profNameEl) profNameEl.textContent = displayName;
      const myRankName = document.getElementById('rank-my-name');
      if (myRankName) myRankName.textContent = `Siz (${firstName})`;

      if (user.photo_url) {
        const profAvatarEl = document.getElementById('prof-avatar');
        if (profAvatarEl) profAvatarEl.innerHTML = `<img src="${user.photo_url}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" alt="${escapeHtml(displayName)}">`;
      } else {
        const initial = firstName[0].toUpperCase();
        const profAvatarEl = document.getElementById('prof-avatar');
        if (profAvatarEl) profAvatarEl.textContent = initial;
      }
    }
  }

  // ==========================================
  // 2. Profil va Statistika (Streak, Ball, Daraja)
  // ==========================================
  async function loadUserProfile() {
    const roleBadge = document.getElementById('user-role');
    const adminNavBtn = document.getElementById('nav-btn-admin');
    const streakEl = document.getElementById('stat-streak');
    const scoreEl = document.getElementById('stat-score');
    const levelEl = document.getElementById('stat-level');

    if (tg?.initData) {
      try {
        const response = await fetch('/api/user/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData: tg.initData })
        });

        if (response.ok) {
          const data = await response.json();

          // 1-rasm: Ism ostidagi rolni yangilash
          if (roleBadge) {
            roleBadge.textContent = data.role;
            roleBadge.classList.toggle('is-admin', data.isAdmin);
          }

          // 1-rasm: Headerdagi Streak, Ball, Daraja vidjetlari
          if (data.stats) {
            const days = data.stats.streakDays ?? 0;
            if (streakEl) streakEl.textContent = `${days}-kunlik seriya`;
            if (scoreEl) scoreEl.textContent = data.stats.score;
            if (levelEl) levelEl.textContent = data.stats.level || 'A1';
            const greetingEl = document.getElementById('user-name');
            if (greetingEl && data.fullName && greetingEl.textContent === 'Xayrli kun!') {
              const firstPart = data.fullName.trim().split(' ')[0];
              if (firstPart) greetingEl.textContent = `Xayrli kun, ${firstPart}!`;
            }

            // Kabinet ko'rsatkichlari (1-rasm)
            const profStatRank = document.getElementById('prof-stat-rank');
            const profStatScore = document.getElementById('prof-stat-score');
            const profStatLevel = document.getElementById('prof-stat-level');
            const profName = document.getElementById('prof-name');
            const profAvatar = document.getElementById('prof-avatar');
            const profBadge = document.getElementById('prof-badge');

            if (profStatRank) profStatRank.textContent = data.stats.rankPosition ? `#${data.stats.rankPosition}` : '#1';
            if (profStatScore) profStatScore.textContent = data.stats.score;
            if (profStatLevel) profStatLevel.textContent = data.stats.level || 'A1';
            if (profName && data.fullName) profName.textContent = data.fullName;
            if (profAvatar && data.fullName) profAvatar.textContent = data.fullName.charAt(0).toUpperCase();

            if (profBadge) {
              const sc = data.stats.score || 0;
              let badgeTitle = "Faol o'quvchi (Bronze)";
              if (sc >= 800) badgeTitle = "Oltin bilimdon (Gold)";
              else if (sc >= 400) badgeTitle = "Iqtidorli talaba (Silver)";
              profBadge.textContent = `🏅 ${badgeTitle}`;
            }
          }

          syncHomeCurrentCourse(data.stats?.level || 'A1');

          // Admin bo'lsa 5-tugma "Boshqaruv" ochiladi va so'zlar ro'yxati yuklanadi
          if (adminNavBtn) {
            adminNavBtn.classList.toggle('hidden', !data.isAdmin);
          }

          if (data.isAdmin) {
            loadAdminWords();
          }
          return;
        }
      } catch (err) {
        console.warn('Backenddan rolni yuklashda xatolik:', err);
      }
    }

    syncHomeCurrentCourse('A1');
  }

  loadUserProfile();

  // ==========================================
  // 3. Kun so'zi (Wort des Tages) yuklash
  // ==========================================
  let currentDailyWordText = '';

  async function loadDailyWord() {
    try {
      const res = await fetch('/api/words/daily');
      const deEl = document.getElementById('daily-word-de');
      const uzEl = document.getElementById('daily-word-uz');
      const exEl = document.getElementById('daily-example-de');

      if (res.ok) {
        const word = await res.json();
        const fullDe = word.article ? `${word.article} ${word.germanWord}` : word.germanWord;
        currentDailyWordText = fullDe;

        if (deEl) deEl.textContent = fullDe;
        if (uzEl) uzEl.textContent = word.uzbekTranslation;
        if (exEl) exEl.textContent = word.exampleSentenceDe ? `"${word.exampleSentenceDe}"` : '';
      } else {
        currentDailyWordText = '';
        if (deEl) deEl.textContent = '—';
        if (uzEl) uzEl.textContent = 'Hozircha kun so‘zi mavjud emas';
        if (exEl) exEl.textContent = '';
      }
    } catch (err) {
      console.warn('Kun so\'zini yuklashda xatolik:', err);
    }
  }

  loadDailyWord();

  document.getElementById('btn-speak-daily')?.addEventListener('click', () => {
    triggerHaptic('light');
    speakGerman(currentDailyWordText);
  });

  // ==========================================
  // Umumiy daraja kartalari yordamchisi (Trenajyor, Lesen, Hören)
  // ==========================================
  async function ensureCourseLevelsLoaded() {
    if (Array.isArray(courseLevelsList) && courseLevelsList.length > 0) return courseLevelsList;
    return (await fetchCourseLevelsFromApi()) || [];
  }

  function renderModuleLevelCards({ containerEl, actionLabel, getFooterText, topShortcutHtml = '', onSelect }) {
    if (!containerEl) return;
    if (!Array.isArray(courseLevelsList) || courseLevelsList.length === 0) {
      containerEl.innerHTML = '<div class="empty-state-text">Hozircha faol darajalar mavjud emas.</div>';
      return;
    }

    const cardsHtml = courseLevelsList.map(item => {
      const lvl = item.level || 'A1';
      const coverClass = `level-${lvl.toLowerCase()}`;
      const footerText = getFooterText ? getFooterText(item) : '';
      return `
        <div class="course-level-big-card" data-level="${escapeHtml(lvl)}">
          <div class="course-level-banner ${escapeHtml(coverClass)}">
            <span class="course-cover-letter">${escapeHtml(lvl)}</span>
            <span class="course-cover-sub">NEMIS TILI</span>
          </div>
          <div class="course-level-card-body">
            <div class="course-level-card-top">
              <span class="course-detail-pill">Nemis tili · ${escapeHtml(lvl)}</span>
            </div>
            <h4 class="course-level-card-title">${escapeHtml(item.title || lvl)}</h4>
            ${item.description ? `<p class="course-level-card-desc">${escapeHtml(item.description)}</p>` : ''}
            <div class="course-level-card-footer">
              <span>${escapeHtml(footerText)}</span>
              <span class="course-level-open-link">${escapeHtml(actionLabel)} ➔</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    containerEl.innerHTML = topShortcutHtml + cardsHtml;
    containerEl.querySelectorAll('.course-level-big-card, [data-select-level]').forEach(el => {
      el.addEventListener('click', () => {
        triggerHaptic('light');
        const lvl = el.getAttribute('data-level') || el.getAttribute('data-select-level') || 'A1';
        onSelect(lvl);
      });
    });
  }

  // ==========================================
  // 4. So'z Trenajyori (Flesh-kartochkalar — 2 bosqichli darajalar ko'rinishi)
  // ==========================================
  const trainerModal = document.getElementById('trainer-modal');
  const trainerLevelsView = document.getElementById('trainer-levels-view');
  const trainerLevelsList = document.getElementById('trainer-levels-list');
  const trainerSessionView = document.getElementById('trainer-session-view');
  const trainerActiveLevelBadge = document.getElementById('trainer-active-level-badge');
  const flashcard = document.getElementById('flashcard');
  const btnTrainerPrev = document.getElementById('btn-trainer-prev');
  const btnTrainerNext = document.getElementById('btn-trainer-next');

  let trainerWords = [];
  let trainerIndex = 0;
  let currentTrainerLevel = 'A1';
  let currentTrainerUnit = null;

  document.getElementById('card-open-cards')?.addEventListener('click', () => {
    triggerHaptic('medium');
    openTrainerLevels();
  });

  document.getElementById('btn-close-trainer')?.addEventListener('click', closeTrainer);
  document.getElementById('trainer-backdrop')?.addEventListener('click', closeTrainer);
  document.getElementById('btn-trainer-back')?.addEventListener('click', () => {
    triggerHaptic('light');
    showTrainerLevelsView();
  });

  function showTrainerLevelsView() {
    trainerSessionView?.classList.add('hidden');
    trainerLevelsView?.classList.remove('hidden');
  }

  async function openTrainerLevels() {
    trainerModal?.classList.remove('hidden');
    showTrainerLevelsView();
    if (trainerLevelsList && courseLevelsList.length === 0) {
      trainerLevelsList.innerHTML = '<div class="empty-state-text">⏳ Darajalar yuklanmoqda...</div>';
    }
    await ensureCourseLevelsLoaded();
    renderModuleLevelCards({
      containerEl: trainerLevelsList,
      actionLabel: 'Kartochkalarni ochish',
      getFooterText: () => 'So‘zlar va unitlar',
      onSelect: (lvl) => startTrainerLevel(lvl, null)
    });
  }

  function startTrainerLevel(level = 'A1', unit = null) {
    currentTrainerLevel = level;
    currentTrainerUnit = unit;
    trainerIndex = 0;

    trainerLevelsView?.classList.add('hidden');
    trainerSessionView?.classList.remove('hidden');
    if (trainerActiveLevelBadge) trainerActiveLevelBadge.textContent = `Nemis tili · ${level}`;
    document.getElementById('trainer-finished')?.classList.add('hidden');
    document.getElementById('flashcard-container')?.classList.remove('hidden');
    document.getElementById('trainer-actions')?.classList.remove('hidden');

    loadUnitsAndSession(level, unit);
  }

  async function loadUnitsAndSession(level, selectedUnit = null) {
    const unitsContainer = document.getElementById('trainer-units-container');
    if (unitsContainer) {
      try {
        const res = await fetch(`/api/words/units?level=${encodeURIComponent(level)}`);
        if (res.ok) {
          const data = await res.json();
          const units = data.units || [];
          
          if (units.length > 0 || data.hasUnassignedWords) {
            unitsContainer.style.display = 'flex';
            let pillsHtml = `<button type="button" class="unit-pill ${selectedUnit === null ? 'active' : ''}" data-unit="unassigned">Unitsiz</button>`;
            
            units.forEach(u => {
              pillsHtml += `<button type="button" class="unit-pill ${selectedUnit === u ? 'active' : ''}" data-unit="${u}">Unit ${u}</button>`;
            });

            unitsContainer.innerHTML = pillsHtml;

            unitsContainer.querySelectorAll('.unit-pill').forEach(btn => {
              btn.addEventListener('click', () => {
                triggerHaptic('light');
                const uVal = btn.getAttribute('data-unit');
                currentTrainerUnit = (uVal === 'unassigned') ? null : parseInt(uVal, 10);
                
                unitsContainer.querySelectorAll('.unit-pill').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                loadTrainerSession(currentTrainerLevel, currentTrainerUnit);
              });
            });
          } else {
            unitsContainer.innerHTML = '';
            unitsContainer.style.display = 'none';
          }
        }
      } catch (err) {
        console.warn('Unitlarni yuklashda xatolik:', err);
      }
    }

    loadTrainerSession(level, selectedUnit);
  }

  function closeTrainer() {
    trainerModal?.classList.add('hidden');
  }

  // Backenddan daraja va unit bo'yicha kartochkalarni olish
  async function loadTrainerSession(level, unit = null) {
    try {
      const url = (unit !== null && unit !== undefined)
        ? `/api/words/trainer?level=${encodeURIComponent(level)}&unit=${encodeURIComponent(unit)}&count=10`
        : `/api/words/trainer?level=${encodeURIComponent(level)}&count=10`;

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        trainerWords = data.words || [];
      } else {
        trainerWords = [];
      }
    } catch (err) {
      console.warn('Trenajyor kartochkalarini yuklashda xatolik:', err);
      trainerWords = [];
    }

    trainerIndex = 0;

    const btnSpeak = document.getElementById('btn-speak-card');
    const cardArt = document.getElementById('card-article');
    const cardDe = document.getElementById('card-german');
    const cardUz = document.getElementById('card-uzbek');
    const cardSampleDe = document.getElementById('card-sample-de');
    const cardSampleUz = document.getElementById('card-sample-uz');
    const counterEl = document.getElementById('trainer-card-counter');
    const progressFill = document.getElementById('trainer-progress-fill');

    if (trainerWords.length === 0) {
      flashcard?.classList.remove('flipped');
      if (cardArt) cardArt.textContent = '';
      if (cardDe) cardDe.textContent = (unit !== null && unit !== undefined)
        ? `Unit ${unit} da hali so‘zlar yo‘q`
        : "Bu darajada unitsiz so‘zlar yo‘q";
      if (cardUz) cardUz.textContent = "Boshqa unit yoki darajani tanlang";
      if (cardSampleDe) cardSampleDe.textContent = '';
      if (cardSampleUz) cardSampleUz.textContent = '';

      if (counterEl) counterEl.textContent = 'Kartochka 0 / 0';
      if (progressFill) progressFill.style.width = '0%';

      if (btnSpeak) btnSpeak.style.display = 'none';
      if (btnTrainerPrev) btnTrainerPrev.disabled = true;
      if (btnTrainerNext) btnTrainerNext.disabled = true;
      return;
    }

    if (btnSpeak) btnSpeak.style.display = '';
    if (btnTrainerPrev) btnTrainerPrev.disabled = false;
    if (btnTrainerNext) btnTrainerNext.disabled = false;
    renderCurrentCard();
  }

  // Kartani ekranga chiqarish
  function renderCurrentCard() {
    if (trainerWords.length === 0) return;

    if (trainerIndex >= trainerWords.length) {
      showTrainerFinished();
      return;
    }

    flashcard?.classList.remove('flipped');
    const card = trainerWords[trainerIndex];

    const cardArt = document.getElementById('card-article');
    const cardDe = document.getElementById('card-german');
    const cardUz = document.getElementById('card-uzbek');
    const cardSampleDe = document.getElementById('card-sample-de');
    const cardSampleUz = document.getElementById('card-sample-uz');

    if (cardArt) cardArt.textContent = card.article || '';
    if (cardDe) cardDe.textContent = card.germanWord;
    if (cardUz) cardUz.textContent = card.uzbekTranslation;
    if (cardSampleDe) cardSampleDe.textContent = card.exampleSentenceDe ? `"${card.exampleSentenceDe}"` : '';
    if (cardSampleUz) cardSampleUz.textContent = card.exampleSentenceUz || '';

    // Counter va Progress bar
    const counterEl = document.getElementById('trainer-card-counter');
    const progressFill = document.getElementById('trainer-progress-fill');
    if (counterEl) counterEl.textContent = `Kartochka ${trainerIndex + 1} / ${trainerWords.length}`;
    if (progressFill) {
      const pct = Math.round(((trainerIndex + 1) / trainerWords.length) * 100);
      progressFill.style.width = `${pct}%`;
    }

    // Navigatsiya tugmalari holati
    if (btnTrainerPrev) {
      btnTrainerPrev.disabled = (trainerIndex === 0);
    }
    if (btnTrainerNext) {
      const isLast = (trainerIndex === trainerWords.length - 1);
      btnTrainerNext.innerHTML = isLast ? '<span>Tugatish ✓</span>' : '<span>Keyingi ➔</span>';
    }
  }

  // Kartochkani aylantirish (Flip)
  flashcard?.addEventListener('click', (e) => {
    if (e.target.closest('#btn-speak-card')) return;
    if (trainerWords.length === 0) return;
    triggerHaptic('light');
    flashcard.classList.toggle('flipped');
  });

  // Kartochkadagi audio talaffuz
  document.getElementById('btn-speak-card')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (trainerWords.length === 0) return;
    triggerHaptic('light');
    const card = trainerWords[trainerIndex];
    if (card) {
      const text = card.article ? `${card.article} ${card.germanWord}` : card.germanWord;
      speakGerman(text);
    }
  });

  // Oldingi kartaga qaytish
  btnTrainerPrev?.addEventListener('click', () => {
    if (trainerWords.length === 0) return;
    if (trainerIndex > 0) {
      triggerHaptic('light');
      trainerIndex--;
      renderCurrentCard();
    }
  });

  // Keyingi kartaga o'tish
  btnTrainerNext?.addEventListener('click', () => {
    if (trainerWords.length === 0) return;
    triggerHaptic('light');
    if (trainerIndex < trainerWords.length - 1) {
      trainerIndex++;
      renderCurrentCard();
    } else {
      showTrainerFinished();
    }
  });

  function showTrainerFinished() {
    document.getElementById('flashcard-container')?.classList.add('hidden');
    document.getElementById('trainer-actions')?.classList.add('hidden');
    const finishedBox = document.getElementById('trainer-finished');
    const descEl = document.getElementById('finished-desc');
    if (descEl) descEl.textContent = `${trainerWords.length} ta so'z muvaffaqiyatli mashq qilindi.`;
    finishedBox?.classList.remove('hidden');
  }

  document.getElementById('btn-trainer-restart')?.addEventListener('click', () => {
    triggerHaptic('medium');
    startTrainerLevel(currentTrainerLevel, currentTrainerUnit);
  });

  // ==========================================
  // 5. Admin Boshqaruv Markazi (Qidiruv & Tahrirlash)
  // ==========================================
  let editingWordId = null;
  const formWordsTitle = document.getElementById('form-words-title');
  const btnSaveWord = document.getElementById('btn-save-word');
  const btnCancelEdit = document.getElementById('btn-cancel-edit');
  const inpSearchWords = document.getElementById('inp-search-words');
  const btnSearchWords = document.getElementById('btn-search-words');

  // Admin so'zlar ro'yxatini yuklash (Qidiruv bilan)
  async function loadAdminWords(searchQuery = '') {
    const wordsList = document.getElementById('admin-words-list');
    const countEl = document.getElementById('words-count');
    if (!wordsList) return;

    try {
      const url = searchQuery 
        ? `/api/words?pageNumber=1&pageSize=50&search=${encodeURIComponent(searchQuery)}`
        : '/api/words?pageNumber=1&pageSize=50';

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const words = data.items || [];
        if (countEl) countEl.textContent = `${data.totalCount || words.length} ta`;

        wordsList.innerHTML = '';
        if (words.length === 0) {
          wordsList.innerHTML = `<div style="padding:16px;text-align:center;color:var(--hint-color);font-size:13px;">
            ${searchQuery ? 'Qidiruv bo‘yicha so‘z topilmadi.' : 'Hozircha biror so‘z qo‘shilmagan.'}
          </div>`;
          return;
        }

        words.forEach(w => {
          const fullWord = w.article ? `${w.article} ${w.germanWord}` : w.germanWord;
          const item = document.createElement('div');
          item.className = 'crud-item';
          if (editingWordId === w.id) {
            item.classList.add('is-editing');
          }

          item.innerHTML = `
            <div class="crud-item-info">
              <strong>${fullWord}</strong> <span>— ${w.uzbekTranslation}</span>
              <small>${w.exampleSentenceDe || 'Misol gap yo‘q'} • <i>[${w.level}${w.unit ? ' • Unit ' + w.unit : ''}]</i></small>
            </div>
            <div class="crud-actions">
              <button class="action-btn-sm btn-delete" data-id="${w.id}" title="O‘chirish">🗑</button>
            </div>
          `;

          // So'z ustiga bosganda tahrirlash (Edit) rejimiga o'tish
          item.addEventListener('click', (e) => {
            if (e.target.closest('.btn-delete')) return;
            startEditWord(w, item);
          });

          // O'chirish
          item.querySelector('.btn-delete').addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!confirm(`"${fullWord}" so‘zini o‘chirishni tasdiqlaysizmi?`)) return;
            triggerHaptic('medium');
            await deleteAdminWord(w.id, item);
          });

          wordsList.appendChild(item);
        });
      }
    } catch (err) {
      console.warn('Admin so‘zlarini yuklashda xatolik:', err);
    }
  }

  // Tahrirlash rejimini boshlash
  function startEditWord(word, itemElement) {
    triggerHaptic('medium');
    editingWordId = word.id;

    // Formaga mavjud qiymatlarni to'ldirish
    document.getElementById('inp-word-article').value = word.article || '';
    document.getElementById('inp-word-de').value = word.germanWord || '';
    document.getElementById('inp-word-uz').value = word.uzbekTranslation || '';
    if (document.getElementById('inp-word-level')) {
      document.getElementById('inp-word-level').value = word.level || 'A1';
    }
    if (document.getElementById('inp-word-category')) {
      document.getElementById('inp-word-category').value = word.category || 'Kundalik';
    }
    if (document.getElementById('inp-word-unit')) {
      document.getElementById('inp-word-unit').value = (word.unit != null) ? word.unit : '';
    }
    document.getElementById('inp-word-sample-de').value = word.exampleSentenceDe || '';
    document.getElementById('inp-word-sample-uz').value = word.exampleSentenceUz || '';

    // Forma sarlavhasi va tugmasini yangilash
    if (formWordsTitle) formWordsTitle.textContent = `✏️ So‘zni tahrirlash (#${word.id})`;
    if (btnSaveWord) btnSaveWord.innerHTML = '💾 O‘zgarishlarni saqlash';
    btnCancelEdit?.classList.remove('hidden');

    // Ro'yxatdagi kartochkani belgilash
    document.querySelectorAll('.crud-item').forEach(el => el.classList.remove('is-editing'));
    itemElement?.classList.add('is-editing');

    // Formaga siljitish
    document.getElementById('sec-words')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Tahrirlashni bekor qilish
  function cancelEditWord() {
    editingWordId = null;
    document.getElementById('inp-word-article').value = 'der';
    document.getElementById('inp-word-de').value = '';
    document.getElementById('inp-word-uz').value = '';
    document.getElementById('inp-word-sample-de').value = '';
    document.getElementById('inp-word-sample-uz').value = '';
    if (document.getElementById('inp-word-unit')) document.getElementById('inp-word-unit').value = '';

    if (formWordsTitle) formWordsTitle.textContent = '➕ Yangi so‘z qo‘shish';
    if (btnSaveWord) btnSaveWord.innerHTML = '💾 Saqlash (Baza ga qo‘shish)';
    btnCancelEdit?.classList.add('hidden');

    document.querySelectorAll('.crud-item').forEach(el => el.classList.remove('is-editing'));
  }

  btnCancelEdit?.addEventListener('click', () => {
    triggerHaptic('light');
    cancelEditWord();
  });

  // Qidiruv tugmasi va Enter orqali qidirish
  btnSearchWords?.addEventListener('click', () => {
    triggerHaptic('light');
    const query = inpSearchWords?.value.trim() || '';
    loadAdminWords(query);
  });

  inpSearchWords?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      triggerHaptic('light');
      const query = inpSearchWords?.value.trim() || '';
      loadAdminWords(query);
    }
  });

  // Admin so'zni o'chirish
  async function deleteAdminWord(wordId, element) {
    try {
      const headers = {};
      if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

      const res = await fetch(`/api/words/${wordId}`, {
        method: 'DELETE',
        headers: headers
      });

      if (res.ok) {
        element.remove();
        notify('🗑 So‘z muvaffaqiyatli o‘chirildi!');
        if (editingWordId === wordId) {
          cancelEditWord();
        }
        loadAdminWords(inpSearchWords?.value.trim() || '');
      } else {
        notify('❌ So‘zni o‘chirishda xatolik yuz berdi.');
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik.');
    }
  }

  // Admin saqlash (Yangi qo'shish yoki Mavjudini yangilash)
  btnSaveWord?.addEventListener('click', async () => {
    const article = document.getElementById('inp-word-article').value;
    const deWord = document.getElementById('inp-word-de').value.trim();
    const uzWord = document.getElementById('inp-word-uz').value.trim();
    const level = document.getElementById('inp-word-level')?.value || 'A1';
    const category = document.getElementById('inp-word-category')?.value.trim() || 'Kundalik';
    const unitVal = document.getElementById('inp-word-unit')?.value.trim();
    const unit = unitVal ? parseInt(unitVal, 10) : null;
    const sampleDe = document.getElementById('inp-word-sample-de').value.trim();
    const sampleUz = document.getElementById('inp-word-sample-uz').value.trim();

    if (!deWord || !uzWord) {
      notify('⚠️ Iltimos, nemischa so‘z va tarjimasini kiriting!');
      return;
    }

    triggerHaptic('heavy');

    const headers = { 'Content-Type': 'application/json' };
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      if (editingWordId) {
        // PUT /api/words/{id} (Tahrirlash)
        const updatePayload = {
          id: editingWordId,
          article: article || null,
          germanWord: deWord,
          uzbekTranslation: uzWord,
          exampleSentenceDe: sampleDe || null,
          exampleSentenceUz: sampleUz || null,
          level: level,
          unit: unit,
          category: category,
          isDailyWord: false
        };

        const res = await fetch(`/api/words/${editingWordId}`, {
          method: 'PUT',
          headers: headers,
          body: JSON.stringify(updatePayload)
        });

        if (res.ok) {
          notify(`✅ "${deWord}" so‘zi muvaffaqiyatli yangilandi!`);
          cancelEditWord();
          loadAdminWords(inpSearchWords?.value.trim() || '');
        } else {
          const errJson = await res.json().catch(() => ({}));
          notify(`⚠️ Xatolik: ${errJson.message || 'So‘zni yangilab bo‘lmadi'}`);
        }
      } else {
        // POST /api/words (Yangi qo'shish)
        const createPayload = {
          article: article || null,
          germanWord: deWord,
          uzbekTranslation: uzWord,
          exampleSentenceDe: sampleDe || null,
          exampleSentenceUz: sampleUz || null,
          level: level,
          unit: unit,
          category: category,
          isDailyWord: false
        };

        const res = await fetch('/api/words', {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(createPayload)
        });

        if (res.ok) {
          const fullWord = article ? `${article} ${deWord}` : deWord;
          notify(`✅ "${fullWord}" so‘zi muvaffaqiyatli saqlandi!`);

          document.getElementById('inp-word-de').value = '';
          document.getElementById('inp-word-uz').value = '';
          document.getElementById('inp-word-sample-de').value = '';
          document.getElementById('inp-word-sample-uz').value = '';

          loadAdminWords(inpSearchWords?.value.trim() || '');
        } else {
          const errJson = await res.json().catch(() => ({}));
          notify(`⚠️ Xatolik: ${errJson.message || 'So‘zni saqlab bo‘lmadi'}`);
        }
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    }
  });

  // ==========================================
  // 6. Asosiy Tab Navigatsiyasi (Pastki menyu)
  // ==========================================
  const navItems = document.querySelectorAll('.nav-item');
  const tabPanes = document.querySelectorAll('.tab-pane');

  function switchTab(targetTabId) {
    navItems.forEach((btn) => {
      const btnTab = btn.getAttribute('data-tab');
      const isActive = btnTab === targetTabId || (targetTabId === 'tab-courses' && btnTab === 'tab-home');
      btn.classList.toggle('active', isActive);
    });

    tabPanes.forEach((pane) => {
      pane.classList.toggle('active', pane.id === targetTabId);
    });

    triggerHaptic('light');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (targetTabId === 'tab-courses') {
      if (typeof showCourseLevelsView === 'function') {
        showCourseLevelsView();
      } else {
        loadCourses();
      }
    }
    if (targetTabId === 'tab-events') loadPublicEvents();
    if (targetTabId === 'tab-leaderboard') loadLeaderboard();
    if (targetTabId === 'tab-cabinet') loadUserProfile();
    if (targetTabId === 'tab-admin') {
      if (typeof showAdminHub === 'function') showAdminHub();
    }
  }

  document.getElementById('btn-home-events-bell')?.addEventListener('click', () => {
    switchTab('tab-events');
  });

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.getAttribute('data-tab'));
    });
  });

  // ==========================================
  // Reyting (Leaderboard) yuklash
  // ==========================================
  async function loadLeaderboard() {
    const listEl = document.getElementById('ranking-list');
    if (!listEl) return;

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch('/api/user/leaderboard', { headers });
      if (!res.ok) throw new Error('Yuklab bo‘lmadi');
      const data = await res.json();

      const topUsers = data.topUsers || [];
      const currentUser = data.currentUser;

      if (topUsers.length === 0 && !currentUser) {
        listEl.innerHTML = '<div class="empty-state-text">Hozircha reyting shakllanmagan.</div>';
        return;
      }

      let html = '';
      topUsers.forEach((u) => {
        let rankClass = '';
        let badgeHtml = `#${u.rank}`;
        if (u.rank === 1) {
          rankClass = 'rank-top-1';
          badgeHtml = '🥇 1';
        } else if (u.rank === 2) {
          rankClass = 'rank-top-2';
          badgeHtml = '🥈 2';
        } else if (u.rank === 3) {
          rankClass = 'rank-top-3';
          badgeHtml = '🥉 3';
        }

        if (u.isCurrentUser) {
          rankClass += ' rank-current-user';
        }

        const displayName = u.isCurrentUser ? `Siz (${escapeHtml(u.fullName)})` : escapeHtml(u.fullName);

        html += `
          <div class="rank-item ${rankClass}">
            <div class="rank-badge">${badgeHtml}</div>
            <div class="rank-info">
              <span class="rank-name">${displayName}</span>
              <span class="rank-meta">${escapeHtml(u.level || 'A1')} daraja • ${u.score} ball</span>
            </div>
            <span class="rank-score">${u.score} ⭐</span>
          </div>
        `;
      });

      // Agar joriy foydalanuvchi topUsers ichida bo'lmasa, uni pastda alohida ko'rsatish
      if (currentUser && !topUsers.some(u => u.telegramId === currentUser.telegramId)) {
        html += `
          <div class="rank-item rank-current-user" style="margin-top: 10px;">
            <div class="rank-badge">#${currentUser.rank}</div>
            <div class="rank-info">
              <span class="rank-name">Siz (${escapeHtml(currentUser.fullName)})</span>
              <span class="rank-meta">${escapeHtml(currentUser.level || 'A1')} daraja • ${currentUser.score} ball</span>
            </div>
            <span class="rank-score">${currentUser.score} ⭐</span>
          </div>
        `;
      }

      listEl.innerHTML = html;
    } catch (err) {
      console.warn('Leaderboard yuklashda xatolik:', err);
    }
  }

  // 2x2 kartalar va Asosiy sahifadan: Video Kurslar sahifasini ochish va Orqaga qaytish
  document.getElementById('card-open-courses')?.addEventListener('click', () => {
    switchTab('tab-courses');
  });

  document.getElementById('btn-home-all-courses')?.addEventListener('click', () => {
    switchTab('tab-courses');
  });

  document.getElementById('home-current-course-card')?.addEventListener('click', () => {
    const lvl = document.getElementById('home-current-course-card')?.getAttribute('data-level') || 'A1';
    if (typeof openCourseLevelDirectly === 'function') {
      openCourseLevelDirectly(lvl);
    } else {
      switchTab('tab-courses');
    }
  });

  document.getElementById('btn-courses-back')?.addEventListener('click', () => {
    switchTab('tab-home');
  });

  // ==========================================
  // Lesen (O'qish) kutubxonasi modali (2 bosqichli daraja kartalari)
  // ==========================================
  const lesenLibraryModal = document.getElementById('lesen-library-modal');
  const btnCloseLesenModal = document.getElementById('btn-close-lesen-modal');
  const lesenLibraryBackdrop = document.getElementById('lesen-library-backdrop');
  const lesenLevelsView = document.getElementById('lesen-levels-view');
  const lesenLevelsList = document.getElementById('lesen-levels-list');
  const lesenDetailView = document.getElementById('lesen-detail-view');
  const btnLesenBack = document.getElementById('btn-lesen-back');
  const lesenActiveLevelBadge = document.getElementById('lesen-active-level-badge');
  const lesenListContainer = document.getElementById('lesen-list-container');
  const inpSearchLesen = document.getElementById('inp-search-lesen');

  let allLesenPassages = [];
  let currentLesenLevel = 'ALL';

  function showLesenLevelsView() {
    lesenDetailView?.classList.add('hidden');
    lesenLevelsView?.classList.remove('hidden');
  }

  function openLesenLevelDetail(level) {
    currentLesenLevel = level || 'ALL';
    if (lesenActiveLevelBadge) {
      lesenActiveLevelBadge.textContent = currentLesenLevel === 'ALL'
        ? 'Barcha darajalar'
        : `Nemis tili · ${currentLesenLevel}`;
    }
    if (inpSearchLesen) inpSearchLesen.value = '';
    lesenLevelsView?.classList.add('hidden');
    lesenDetailView?.classList.remove('hidden');
    renderLesenList();
  }

  function openLesenModal() {
    triggerHaptic('medium');
    lesenLibraryModal?.classList.remove('hidden');
    showLesenLevelsView();
    loadLesenList();
  }

  function closeLesenModal() {
    triggerHaptic('light');
    lesenLibraryModal?.classList.add('hidden');
  }

  document.getElementById('card-open-lesen')?.addEventListener('click', openLesenModal);
  document.getElementById('card-open-books')?.addEventListener('click', openLesenModal);
  btnCloseLesenModal?.addEventListener('click', closeLesenModal);
  lesenLibraryBackdrop?.addEventListener('click', closeLesenModal);
  btnLesenBack?.addEventListener('click', () => {
    triggerHaptic('light');
    showLesenLevelsView();
  });

  inpSearchLesen?.addEventListener('input', () => {
    renderLesenList();
  });

  async function loadLesenList() {
    if (lesenLevelsList && allLesenPassages.length === 0) {
      lesenLevelsList.innerHTML = '<div class="empty-state-text">⏳ Matnlar yuklanmoqda...</div>';
    }

    try {
      const [res] = await Promise.all([
        fetch('/api/quiz/passages?type=Reading'),
        ensureCourseLevelsLoaded()
      ]);
      if (res.ok) {
        allLesenPassages = await res.json();
        renderModuleLevelCards({
          containerEl: lesenLevelsList,
          actionLabel: 'Matnlarni ochish',
          topShortcutHtml: allLesenPassages.length > 0
            ? `<button type="button" class="module-all-shortcut-btn" data-select-level="ALL"><span>📚 Barcha matnlar (${allLesenPassages.length} ta)</span><span>➔</span></button>`
            : '',
          getFooterText: (item) => {
            const cnt = allLesenPassages.filter(p => p.level && p.level.toUpperCase() === item.level.toUpperCase()).length;
            return cnt > 0 ? `${cnt} ta matn` : "Hozircha matn yo'q";
          },
          onSelect: (lvl) => openLesenLevelDetail(lvl)
        });
        renderLesenList();
      } else if (lesenLevelsList) {
        lesenLevelsList.innerHTML = '<div class="empty-state-text">Matnlarni yuklab bo‘lmadi.</div>';
      }
    } catch (err) {
      console.error('Lesen yuklashda xatolik:', err);
      if (lesenLevelsList) {
        lesenLevelsList.innerHTML = '<div class="empty-state-text">Server bilan bog‘lanishda xatolik yuz berdi.</div>';
      }
    }
  }

  // Materialni Telegram bot orqali shaxsiy chatga yuborish
  async function sendPassageToBot(passageId, btnElement = null) {
    if (!passageId) return;
    triggerHaptic('medium');

    const origHtml = btnElement ? btnElement.innerHTML : '';
    if (btnElement) {
      btnElement.disabled = true;
      btnElement.innerHTML = '⏳ Yuborilmoqda...';
    }

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

      const res = await fetch(`/api/quiz/passages/${passageId}/send-to-bot`, {
        method: 'POST',
        headers: headers
      });

      if (res.ok) {
        triggerHaptic('heavy');
        notify('✅ Fayl Telegram botingizga yuborildi!');
      } else {
        const err = await res.json().catch(() => ({}));
        triggerHaptic('error');
        notify(`⚠️ ${err.message || 'Faylni yuborib bo‘lmadi'}`);
      }
    } catch (err) {
      console.error('Faylni botga yuborishda xatolik:', err);
      triggerHaptic('error');
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    } finally {
      if (btnElement) {
        btnElement.disabled = false;
        btnElement.innerHTML = origHtml;
      }
    }
  }

  function renderLesenList() {
    if (!lesenListContainer) return;
    const query = (inpSearchLesen?.value || '').trim().toLowerCase();

    const filtered = allLesenPassages.filter(item => {
      const matchLevel = currentLesenLevel === 'ALL' || (item.level && item.level.toUpperCase() === currentLesenLevel.toUpperCase());
      const matchQuery = !query || (item.title && item.title.toLowerCase().includes(query)) || (item.content && item.content.toLowerCase().includes(query));
      return matchLevel && matchQuery;
    });

    if (filtered.length === 0) {
      lesenListContainer.innerHTML = '<div style="text-align: center; color: var(--hint-color); padding: 30px 10px;">🔍 Matnlar topilmadi</div>';
      return;
    }

    lesenListContainer.innerHTML = filtered.map(item => {
      const snippet = item.content ? escapeHtml(item.content.substring(0, 110)) + (item.content.length > 110 ? '...' : '') : '';
      return `
        <div class="lesen-passage-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div style="display:flex; gap:10px; align-items:center;">
              <span style="font-size:22px;">📄</span>
              <div>
                <div class="lesen-passage-title">${escapeHtml(item.title)}</div>
                <span class="badge-mini" style="font-size:10px; margin-top:3px; display:inline-block;">${escapeHtml(item.level)} Daraja</span>
              </div>
            </div>
          </div>
          ${snippet ? `<div class="lesen-passage-snippet">${snippet}</div>` : ''}
          <div class="lesen-passage-actions">
            <button type="button" class="lesen-btn-read btn-read-item" data-id="${item.id}">👁️ O'qish</button>
            <button type="button" class="lesen-btn-bot btn-send-bot-item" data-id="${item.id}">📥 Yuklab olish</button>
          </div>
        </div>
      `;
    }).join('');

    lesenListContainer.querySelectorAll('.btn-read-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-id'), 10);
        const passage = allLesenPassages.find(p => p.id === id);
        if (passage) {
          openQuizReaderModal(passage);
        }
      });
    });

    lesenListContainer.querySelectorAll('.btn-send-bot-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-id'), 10);
        sendPassageToBot(id, btn);
      });
    });
  }

  // ==========================================
  // Hören (Audio) kutubxonasi modali (2 bosqichli daraja kartalari)
  // ==========================================
  const horenLibraryModal = document.getElementById('horen-modal');
  const btnCloseHorenModal = document.getElementById('btn-close-horen-modal');
  const horenLibraryBackdrop = document.getElementById('horen-backdrop');
  const horenLevelsView = document.getElementById('horen-levels-view');
  const horenLevelsList = document.getElementById('horen-levels-list');
  const horenDetailView = document.getElementById('horen-detail-view');
  const btnHorenBack = document.getElementById('btn-horen-back');
  const horenActiveLevelBadge = document.getElementById('horen-active-level-badge');
  const inpSearchHoren = document.getElementById('inp-search-horen');
  const horenListContainer = document.getElementById('horen-list-container');

  let allHorenPassages = [];
  let currentHorenLevel = 'ALL';
  let activeHorenAudio = null;
  let activeHorenPlayBtn = null;
  let activeHorenFill = null;
  let activeHorenCurTime = null;

  function stopHorenAudio() {
    if (activeHorenAudio) {
      activeHorenAudio.pause();
      activeHorenAudio.currentTime = 0;
      activeHorenAudio = null;
    }
    if (activeHorenPlayBtn) {
      activeHorenPlayBtn.innerHTML = SVG_PLAY_ICON;
      activeHorenPlayBtn = null;
    }
    if (activeHorenFill) {
      activeHorenFill.style.width = '0%';
      activeHorenFill = null;
    }
    if (activeHorenCurTime) {
      activeHorenCurTime.textContent = '00:00';
      activeHorenCurTime = null;
    }
  }

  function showHorenLevelsView() {
    stopHorenAudio();
    horenDetailView?.classList.add('hidden');
    horenLevelsView?.classList.remove('hidden');
  }

  function openHorenLevelDetail(level) {
    currentHorenLevel = level || 'ALL';
    if (horenActiveLevelBadge) {
      horenActiveLevelBadge.textContent = currentHorenLevel === 'ALL'
        ? 'Barcha darajalar'
        : `Nemis tili · ${currentHorenLevel}`;
    }
    if (inpSearchHoren) inpSearchHoren.value = '';
    horenLevelsView?.classList.add('hidden');
    horenDetailView?.classList.remove('hidden');
    renderHorenList();
  }

  function openHorenModal() {
    triggerHaptic('medium');
    horenLibraryModal?.classList.remove('hidden');
    showHorenLevelsView();
    loadHorenList();
  }

  function closeHorenModal() {
    triggerHaptic('light');
    stopHorenAudio();
    horenLibraryModal?.classList.add('hidden');
  }

  document.getElementById('card-open-audio')?.addEventListener('click', openHorenModal);
  btnCloseHorenModal?.addEventListener('click', closeHorenModal);
  horenLibraryBackdrop?.addEventListener('click', closeHorenModal);
  btnHorenBack?.addEventListener('click', () => {
    triggerHaptic('light');
    showHorenLevelsView();
  });

  inpSearchHoren?.addEventListener('input', () => {
    renderHorenList();
  });

  async function loadHorenList() {
    if (horenLevelsList && allHorenPassages.length === 0) {
      horenLevelsList.innerHTML = '<div class="empty-state-text">⏳ Audiolar yuklanmoqda...</div>';
    }

    try {
      const [res] = await Promise.all([
        fetch('/api/quiz/passages?type=Listening'),
        ensureCourseLevelsLoaded()
      ]);
      if (res.ok) {
        allHorenPassages = await res.json();
        renderModuleLevelCards({
          containerEl: horenLevelsList,
          actionLabel: 'Audiolarni ochish',
          topShortcutHtml: allHorenPassages.length > 0
            ? `<button type="button" class="module-all-shortcut-btn" data-select-level="ALL"><span>🎧 Barcha audiolar (${allHorenPassages.length} ta)</span><span>➔</span></button>`
            : '',
          getFooterText: (item) => {
            const cnt = allHorenPassages.filter(p => p.level && p.level.toUpperCase() === item.level.toUpperCase()).length;
            return cnt > 0 ? `${cnt} ta audio` : "Hozircha audio yo'q";
          },
          onSelect: (lvl) => openHorenLevelDetail(lvl)
        });
        renderHorenList();
      } else if (horenLevelsList) {
        horenLevelsList.innerHTML = '<div class="empty-state-text">Audiolarni yuklab bo‘lmadi.</div>';
      }
    } catch (err) {
      console.error('Hören yuklashda xatolik:', err);
      if (horenLevelsList) {
        horenLevelsList.innerHTML = '<div class="empty-state-text">Server bilan bog‘lanishda xatolik yuz berdi.</div>';
      }
    }
  }

  function renderHorenList() {
    if (!horenListContainer) return;
    stopHorenAudio();
    const query = (inpSearchHoren?.value || '').trim().toLowerCase();

    const filtered = allHorenPassages.filter(item => {
      const matchLevel = currentHorenLevel === 'ALL' || (item.level && item.level.toUpperCase() === currentHorenLevel.toUpperCase());
      const matchQuery = !query || (item.title && item.title.toLowerCase().includes(query));
      return matchLevel && matchQuery;
    });

    if (filtered.length === 0) {
      horenListContainer.innerHTML = '<div style="text-align: center; color: var(--hint-color); padding: 30px 10px;">🔍 Audiolar topilmadi</div>';
      return;
    }

    horenListContainer.innerHTML = filtered.map((item, idx) => {
      const audioUrl = getAbsoluteAudioUrl(item.fileUrl || item.url || item.audioUrl);
      return `
        <div class="horen-item-card" data-idx="${idx}">
          <div class="horen-item-header">
            <div style="display:flex; gap:10px; align-items:center;">
              <span style="font-size:24px;">🎧</span>
              <div>
                <div class="lesen-passage-title">${escapeHtml(item.title)}</div>
                <span class="badge-mini" style="font-size:10px; margin-top:3px; display:inline-block;">${escapeHtml(item.level)} Daraja</span>
              </div>
            </div>
          </div>

          <div class="horen-item-player">
            <button type="button" class="horen-play-btn" data-url="${audioUrl}" title="Ijro etish" aria-label="Ijro etish">${SVG_PLAY_ICON}</button>
            <div class="horen-progress-wrap">
              <div class="horen-time-row">
                <span class="horen-cur-time">00:00</span>
                <span class="horen-total-time">--:--</span>
              </div>
              <div class="horen-track">
                <div class="horen-fill"></div>
              </div>
            </div>
          </div>

          <div class="lesen-passage-actions">
            <button type="button" class="lesen-btn-bot btn-send-bot-item" data-id="${item.id}">
              📥 Botga yuklab olish
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Har bir card dagi audioni boshqarish
    horenListContainer.querySelectorAll('.horen-item-card').forEach(card => {
      const playBtn = card.querySelector('.horen-play-btn');
      const curTimeEl = card.querySelector('.horen-cur-time');
      const totalTimeEl = card.querySelector('.horen-total-time');
      const trackEl = card.querySelector('.horen-track');
      const fillEl = card.querySelector('.horen-fill');
      const rawUrl = playBtn?.getAttribute('data-url');

      if (!playBtn || !rawUrl) return;

      // Oldindan davomiylikni olish
      const tempAudio = new Audio(rawUrl);
      tempAudio.addEventListener('loadedmetadata', () => {
        if (totalTimeEl && !isNaN(tempAudio.duration)) {
          totalTimeEl.textContent = formatQuizTime(tempAudio.duration);
        }
      });

      playBtn.addEventListener('click', () => {
        triggerHaptic('light');

        if (activeHorenAudio && activeHorenPlayBtn === playBtn) {
          if (!activeHorenAudio.paused) {
            activeHorenAudio.pause();
            playBtn.innerHTML = SVG_PLAY_ICON;
          } else {
            activeHorenAudio.play();
            playBtn.innerHTML = SVG_PAUSE_ICON;
          }
          return;
        }

        stopHorenAudio();

        const audio = new Audio(rawUrl);
        activeHorenAudio = audio;
        activeHorenPlayBtn = playBtn;
        activeHorenFill = fillEl;
        activeHorenCurTime = curTimeEl;

        playBtn.innerHTML = SVG_PAUSE_ICON;

        audio.addEventListener('timeupdate', () => {
          if (!isNaN(audio.duration) && audio.duration > 0) {
            const pct = (audio.currentTime / audio.duration) * 100;
            if (fillEl) fillEl.style.width = `${pct}%`;
            if (curTimeEl) curTimeEl.textContent = formatQuizTime(audio.currentTime);
          }
        });

        audio.addEventListener('loadedmetadata', () => {
          if (totalTimeEl && !isNaN(audio.duration)) {
            totalTimeEl.textContent = formatQuizTime(audio.duration);
          }
        });

        audio.addEventListener('ended', () => {
          stopHorenAudio();
        });

        audio.play().catch(err => {
          console.warn('Audio ijro etilmadi:', err);
          stopHorenAudio();
        });
      });

      trackEl?.addEventListener('click', (e) => {
        if (activeHorenAudio && activeHorenPlayBtn === playBtn && activeHorenAudio.duration) {
          const rect = trackEl.getBoundingClientRect();
          const clickX = e.clientX - rect.left;
          const ratio = Math.max(0, Math.min(1, clickX / rect.width));
          activeHorenAudio.currentTime = ratio * activeHorenAudio.duration;
          if (fillEl) fillEl.style.width = `${ratio * 100}%`;
        }
      });
    });

    // Yuklab olish tugmalari
    horenListContainer.querySelectorAll('.btn-send-bot-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-id'), 10);
        sendPassageToBot(id, btn);
      });
    });
  }

  // Admin Boshqaruv Markazi navigatsiyasi (Katta bo'lim kartalari -> Bo'lim ichi)
  const adminHubView = document.getElementById('admin-hub-view');
  const adminDetailView = document.getElementById('admin-detail-view');
  const adminSectionTitleEl = document.getElementById('admin-section-title');
  const btnAdminBack = document.getElementById('btn-admin-back');
  const adminHubCards = document.querySelectorAll('.admin-hub-card');
  const adminSections = document.querySelectorAll('.admin-section');
  const ADMIN_SECTION_TITLES = {
    'sec-words': "So'zlar boshqaruvi",
    'sec-tests': 'Materiallar',
    'sec-events': 'Tadbirlar',
    'sec-courses': 'Kurslar'
  };

  function showAdminHub() {
    adminDetailView?.classList.add('hidden');
    adminHubView?.classList.remove('hidden');
  }

  function selectAdminSection(secId) {
    const validSecId = secId || 'sec-words';
    adminHubView?.classList.add('hidden');
    adminDetailView?.classList.remove('hidden');
    if (adminSectionTitleEl) {
      adminSectionTitleEl.textContent = ADMIN_SECTION_TITLES[validSecId] || 'Boshqaruv';
    }

    adminSections.forEach((sec) => {
      sec.classList.toggle('active', sec.id === validSecId);
    });

    if (validSecId === 'sec-words') loadAdminWords();
    if (validSecId === 'sec-events') loadAdminEvents();
    if (validSecId === 'sec-tests') loadAdminPassages();
    if (validSecId === 'sec-courses') loadAdminCourses();
  }

  adminHubCards.forEach((card) => {
    card.addEventListener('click', () => {
      const secId = card.getAttribute('data-admin-sec');
      if (!secId) return;
      triggerHaptic('light');
      selectAdminSection(secId);
    });
  });

  btnAdminBack?.addEventListener('click', () => {
    triggerHaptic('light');
    showAdminHub();
  });

  // Tavsiya etiladigan manbalar va kabinet tugmalari
  document.getElementById('btn-read-grammar')?.addEventListener('click', () => {
    triggerHaptic('medium');
    notify('📖 Nemis tili grammatikasi kitobi ochilmoqda...');
  });

  document.getElementById('btn-read-vocab')?.addEventListener('click', () => {
    triggerHaptic('medium');
    notify('📗 Start Deutsch A1 lug‘ati ochilmoqda...');
  });

  document.getElementById('btn-join-zoom')?.addEventListener('click', () => {
    triggerHaptic('medium');
    if (tg?.openLink) {
      tg.openLink('https://zoom.us');
    } else {
      window.open('https://zoom.us', '_blank');
    }
  });

  document.getElementById('btn-set-reminder')?.addEventListener('click', () => {
    triggerHaptic('medium');
    notify('🔔 Eslatma o‘rnatildi! Dars boshlanishidan 1 soat oldin bot xabar yuboradi.');
  });

  document.getElementById('btn-prof-certificates')?.addEventListener('click', () => {
    triggerHaptic('light');
    notify('📜 Testlarni muvaffaqiyatli topshirganingizdan so‘ng sertifikatingiz shu yerda aks etadi.');
  });

  document.getElementById('btn-prof-contact')?.addEventListener('click', () => {
    triggerHaptic('light');
    notify('💬 Bot ustoziga savolingiz bo‘lsa, to‘g‘ridan-to‘g‘ri bot chatiga yozishingiz mumkin.');
  });

  // ==========================================
  // 7. Tadbirlar va Jonli Darslar Mantiqi
  // ==========================================
  let editingEventId = null;
  let cachedAdminEvents = [];

  function formatEventDateTime(dateStr, timeStr) {
    if (!dateStr) return timeStr || '';
    const parts = dateStr.split('-');
    if (parts.length < 3) return dateStr;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);

    const eventDate = new Date(year, month - 1, day);
    const today = new Date();
    const isToday = eventDate.getFullYear() === today.getFullYear() &&
                    eventDate.getMonth() === today.getMonth() &&
                    eventDate.getDate() === today.getDate();

    const tomorrow = new Date();
    tomorrow.setDate(today.getDate() + 1);
    const isTomorrow = eventDate.getFullYear() === tomorrow.getFullYear() &&
                       eventDate.getMonth() === tomorrow.getMonth() &&
                       eventDate.getDate() === tomorrow.getDate();

    const cleanTime = timeStr ? timeStr.substring(0, 5) : '20:00';

    if (isToday) return `Bugun • ${cleanTime}`;
    if (isTomorrow) return `Ertaga • ${cleanTime}`;

    const monthsUz = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'];
    return `${day}-${monthsUz[eventDate.getMonth()]} • ${cleanTime}`;
  }

  async function loadPublicEvents() {
    const listEl = document.getElementById('events-list');
    if (!listEl) return;

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch('/api/events', { headers });
      if (!res.ok) throw new Error('Yuklab bo‘lmadi');
      const events = await res.json();

      if (!events || events.length === 0) {
        listEl.innerHTML = '<div class="empty-state-text">Hozircha rejalashtirilgan tadbirlar yo‘q.</div>';
        return;
      }

      listEl.innerHTML = events.map(ev => {
        const dateDisplay = formatEventDateTime(ev.eventDate, ev.eventTime);
        let tagClass = 'tag-zoom';
        let tagLabel = 'ZOOM DARSI';
        if (ev.eventType === 'Webinar') {
          tagClass = 'tag-webinar';
          tagLabel = 'VEBINAR';
        } else if (ev.eventType === 'Live') {
          tagClass = 'tag-live';
          tagLabel = 'JONLI EFIR';
        }

        let actionBtn = '';
        if (ev.isLiveNow) {
          actionBtn = `<button class="event-btn btn-live-now" data-action="join" data-link="${encodeURIComponent(ev.link)}">🚀 Darsga kirish (Havola)</button>`;
        } else if (ev.isRegistered) {
          actionBtn = `<button class="event-btn btn-registered" data-action="unregister" data-id="${ev.id}">✅ Yozilgansiz (Bekor qilish)</button>`;
        } else {
          actionBtn = `<button class="event-btn btn-register" data-action="register" data-id="${ev.id}">✍️ Qatnashish (Yozilish)</button>`;
        }

        return `
          <div class="event-card" data-event-id="${ev.id}">
            <div class="event-top">
              <span class="event-tag ${tagClass}">${tagLabel}</span>
              <span class="event-time">${dateDisplay}</span>
            </div>
            <h4 class="event-title">${escapeHtml(ev.title)}</h4>
            ${ev.description ? `<p class="event-desc">${escapeHtml(ev.description)}</p>` : ''}
            ${actionBtn}
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('[data-action="join"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          triggerHaptic('medium');
          const link = decodeURIComponent(btn.getAttribute('data-link'));
          if (tg?.openLink) {
            tg.openLink(link);
          } else {
            window.open(link, '_blank');
          }
        });
      });

      listEl.querySelectorAll('[data-action="register"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = parseInt(btn.getAttribute('data-id'), 10);
          registerForEvent(id);
        });
      });

      listEl.querySelectorAll('[data-action="unregister"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = parseInt(btn.getAttribute('data-id'), 10);
          unregisterFromEvent(id);
        });
      });

    } catch (err) {
      console.error('loadPublicEvents error:', err);
      listEl.innerHTML = '<div class="empty-state-text">Tadbirlarni yuklashda xatolik yuz berdi.</div>';
    }
  }

  async function registerForEvent(eventId) {
    if (!tg?.initData) {
      notify('⚠️ Telegram orqali ro‘yxatdan o‘tish zarur.');
      return;
    }

    triggerHaptic('medium');
    try {
      const res = await fetch('/api/events/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': tg.initData
        },
        body: JSON.stringify({
          initData: tg.initData,
          eventId: eventId
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        triggerHaptic('heavy');
        notify(data.message || 'Siz tadbir uchun muvaffaqiyatli yozib qo‘yildingiz!');
        loadPublicEvents();
        loadTotalParticipantsCount();
      } else {
        notify(data.message || 'Tadbirga yozilishda xatolik yuz berdi.');
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    }
  }

  async function unregisterFromEvent(eventId) {
    if (!tg?.initData) {
      notify('⚠️ Telegram orqali avtorizatsiya zarur.');
      return;
    }

    triggerHaptic('medium');
    try {
      const res = await fetch('/api/events/unregister', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': tg.initData
        },
        body: JSON.stringify({
          initData: tg.initData,
          eventId: eventId
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        triggerHaptic('light');
        notify(data.message || 'Tadbirga qatnashish bekor qilindi.');
        loadPublicEvents();
        loadTotalParticipantsCount();
      } else {
        notify(data.message || 'Bekor qilishda xatolik yuz berdi.');
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    }
  }

  async function loadAdminEvents(search = '') {
    const listEl = document.getElementById('admin-events-list');
    const countEl = document.getElementById('events-count');
    if (!listEl) return;

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const url = search ? `/api/events/admin?search=${encodeURIComponent(search)}` : '/api/events/admin';
      const res = await fetch(url, { headers });
      if (!res.ok) return;

      const events = await res.json();
      cachedAdminEvents = events || [];

      if (countEl) countEl.textContent = `${events.length} ta`;

      if (!events || events.length === 0) {
        listEl.innerHTML = `<div class="empty-state-text">${search ? 'Mos keladigan tadbir topilmadi.' : 'Hozircha e‘lon qilingan tadbirlar yo‘q.'}</div>`;
      } else {
        listEl.innerHTML = events.map(ev => {
          let tagClass = 'tag-zoom';
          let tagLabel = 'Zoom da';
          if (ev.eventType === 'Webinar') {
            tagClass = 'tag-webinar';
            tagLabel = 'Vebinar';
          } else if (ev.eventType === 'Live') {
            tagClass = 'tag-live';
            tagLabel = 'Jonli efir';
          }

          const dateDisplay = formatEventDateTime(ev.eventDate, ev.eventTime);
          const isEditingClass = (editingEventId === ev.id) ? 'is-editing' : '';

          return `
            <div class="crud-item ${isEditingClass}" data-event-id="${ev.id}">
              <div class="crud-item-info">
                <div>
                  <strong>${escapeHtml(ev.title)}</strong>
                  <span class="event-tag ${tagClass}" style="margin-left:6px;font-size:9px;">${tagLabel}</span>
                  <span class="badge-attendees">👥 ${ev.registeredCount} ta</span>
                </div>
                <small>${dateDisplay} • ${ev.link ? escapeHtml(ev.link) : 'Havola kiritilmagan'}</small>
              </div>
              <div class="crud-actions">
                <button type="button" class="action-btn-sm btn-delete" data-delete-id="${ev.id}" title="O‘chirish">🗑</button>
              </div>
            </div>
          `;
        }).join('');

        listEl.querySelectorAll('.crud-item').forEach(item => {
          item.addEventListener('click', (e) => {
            if (e.target.closest('.btn-delete')) return;
            const id = parseInt(item.getAttribute('data-event-id'), 10);
            const ev = cachedAdminEvents.find(x => x.id === id);
            if (ev) startEditEvent(ev);
          });
        });

        listEl.querySelectorAll('.btn-delete').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.getAttribute('data-delete-id'), 10);
            deleteEvent(id);
          });
        });
      }

      loadTotalParticipantsCount();

    } catch (err) {
      console.error('loadAdminEvents error:', err);
    }
  }

  async function loadTotalParticipantsCount() {
    const totalCountEl = document.getElementById('event-total-participants-count');
    if (!totalCountEl) return;

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch('/api/events/participants', { headers });
      if (res.ok) {
        const data = await res.json();
        totalCountEl.textContent = data.totalCount || 0;
      }
    } catch (e) {}
  }

  async function openParticipantsModal(eventId = null) {
    const modal = document.getElementById('participants-modal');
    const listWrap = document.getElementById('participants-list-wrap');
    const filterSelect = document.getElementById('select-participant-event-filter');
    const subtitleEl = document.getElementById('modal-participants-subtitle');
    if (!modal || !listWrap) return;

    modal.classList.remove('hidden');
    listWrap.innerHTML = '<div class="empty-state-text">Qatnashuvchilar yuklanmoqda...</div>';

    if (filterSelect) {
      filterSelect.innerHTML = '<option value="">Barcha tadbirlar bo‘yicha</option>' +
        cachedAdminEvents.map(ev => `<option value="${ev.id}" ${eventId == ev.id ? 'selected' : ''}>${escapeHtml(ev.title)}</option>`).join('');
    }

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const url = eventId ? `/api/events/participants?eventId=${eventId}` : '/api/events/participants';
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error('Yuklab bo‘lmadi');
      const data = await res.json();

      if (subtitleEl) {
        subtitleEl.textContent = `Jami ro‘yxatdan o‘tganlar: ${data.totalCount || 0} ta`;
      }

      if (!data.participants || data.participants.length === 0) {
        listWrap.innerHTML = '<div class="empty-state-text">Ushbu tadbirga hali hech kim yozilmagan.</div>';
        return;
      }

      listWrap.innerHTML = data.participants.map(p => {
        const name = p.fullName || `Foydalanuvchi #${p.telegramId}`;
        const username = p.username ? `@${p.username}` : `ID: ${p.telegramId}`;
        const date = new Date(p.registeredAt);
        const timeStr = `${date.getDate().toString().padStart(2, '0')}.${(date.getMonth() + 1).toString().padStart(2, '0')} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;

        return `
          <div class="participant-item">
            <div class="participant-user-info">
              <span class="participant-name">${escapeHtml(name)}</span>
              <span class="participant-username">${escapeHtml(username)}</span>
            </div>
            <div class="participant-event-meta">
              <span class="participant-event-title">${escapeHtml(p.eventTitle)}</span>
              <span class="participant-time">${timeStr}</span>
            </div>
          </div>
        `;
      }).join('');

    } catch (err) {
      listWrap.innerHTML = '<div class="empty-state-text">Ma‘lumotlarni yuklashda xatolik yuz berdi.</div>';
    }
  }

  function closeParticipantsModal() {
    document.getElementById('participants-modal')?.classList.add('hidden');
  }

  function startEditEvent(ev) {
    editingEventId = ev.id;
    document.getElementById('inp-event-title').value = ev.title || '';
    document.getElementById('inp-event-type').value = ev.eventType || 'Zoom';
    document.getElementById('inp-event-date').value = ev.eventDate || '';
    document.getElementById('inp-event-time').value = ev.eventTime || '20:00';
    document.getElementById('inp-event-desc').value = ev.description || '';
    document.getElementById('inp-event-link').value = ev.link || '';

    const saveBtn = document.getElementById('btn-save-event');
    if (saveBtn) saveBtn.textContent = '💾 O‘zgarishlarni saqlash';

    const cancelBtn = document.getElementById('btn-cancel-edit-event');
    if (cancelBtn) cancelBtn.classList.remove('hidden');

    const badge = document.getElementById('event-form-badge');
    if (badge) badge.textContent = 'Tahrirlash';

    document.getElementById('inp-event-title')?.focus();
    triggerHaptic('light');
  }

  function cancelEditEvent() {
    editingEventId = null;
    document.getElementById('inp-event-title').value = '';
    document.getElementById('inp-event-type').value = 'Zoom';
    document.getElementById('inp-event-date').value = '';
    document.getElementById('inp-event-time').value = '20:00';
    document.getElementById('inp-event-desc').value = '';
    document.getElementById('inp-event-link').value = '';

    const saveBtn = document.getElementById('btn-save-event');
    if (saveBtn) saveBtn.textContent = '📢 E‘lon qilish';

    const cancelBtn = document.getElementById('btn-cancel-edit-event');
    if (cancelBtn) cancelBtn.classList.add('hidden');

    const badge = document.getElementById('event-form-badge');
    if (badge) badge.textContent = 'E‘lon';

    document.querySelectorAll('#admin-events-list .crud-item').forEach(el => el.classList.remove('is-editing'));
  }

  async function saveEvent() {
    const title = document.getElementById('inp-event-title')?.value.trim();
    const type = document.getElementById('inp-event-type')?.value || 'Zoom';
    const date = document.getElementById('inp-event-date')?.value;
    const time = document.getElementById('inp-event-time')?.value || '20:00';
    const desc = document.getElementById('inp-event-desc')?.value.trim();
    const link = document.getElementById('inp-event-link')?.value.trim();

    if (!title || !date || !time || !link) {
      notify('⚠️ Iltimos, dars mavzusi, sana, vaqt va havolani to‘liq kiriting!');
      return;
    }

    triggerHaptic('heavy');
    const headers = { 'Content-Type': 'application/json' };
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    const payload = {
      initData: tg?.initData || '',
      title: title,
      description: desc || null,
      eventType: type,
      eventDate: date,
      eventTime: time,
      link: link
    };

    try {
      if (editingEventId) {
        payload.isActive = true;
        const res = await fetch(`/api/events/${editingEventId}`, {
          method: 'PUT',
          headers: headers,
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          notify(`✅ "${title}" tadbiri muvaffaqiyatli yangilandi!`);
          cancelEditEvent();
          loadAdminEvents(document.getElementById('inp-search-events')?.value.trim() || '');
          loadPublicEvents();
        } else {
          const err = await res.json().catch(() => ({}));
          notify(`⚠️ Xatolik: ${err.message || 'Tadbirni yangilab bo‘lmadi'}`);
        }
      } else {
        const res = await fetch('/api/events', {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          notify(`✅ "${title}" tadbiri muvaffaqiyatli e‘lon qilindi!`);
          cancelEditEvent();
          loadAdminEvents(document.getElementById('inp-search-events')?.value.trim() || '');
          loadPublicEvents();
        } else {
          const err = await res.json().catch(() => ({}));
          notify(`⚠️ Xatolik: ${err.message || 'Tadbirni e‘lon qilib bo‘lmadi'}`);
        }
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    }
  }

  async function deleteEvent(id) {
    if (!confirm('Haqiqatan ham ushbu tadbirni o‘chirmoqchimisiz?')) return;

    triggerHaptic('heavy');
    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch(`/api/events/${id}`, {
        method: 'DELETE',
        headers: headers
      });

      if (res.ok) {
        notify('🗑 Tadbir muvaffaqiyatli o‘chirildi!');
        if (editingEventId === id) cancelEditEvent();
        loadAdminEvents(document.getElementById('inp-search-events')?.value.trim() || '');
        loadPublicEvents();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(`⚠️ Xatolik: ${err.message || 'O‘chirib bo‘lmadi'}`);
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    }
  }

  // Tadbirlar tugmalari va qidiruv hodisalari
  document.getElementById('btn-save-event')?.addEventListener('click', saveEvent);
  document.getElementById('btn-cancel-edit-event')?.addEventListener('click', cancelEditEvent);

  const inpSearchEvents = document.getElementById('inp-search-events');
  document.getElementById('btn-search-events')?.addEventListener('click', () => {
    loadAdminEvents(inpSearchEvents?.value.trim() || '');
  });

  inpSearchEvents?.addEventListener('input', () => {
    loadAdminEvents(inpSearchEvents.value.trim());
  });

  document.getElementById('btn-show-participants')?.addEventListener('click', () => {
    openParticipantsModal();
  });

  document.getElementById('btn-close-participants')?.addEventListener('click', closeParticipantsModal);
  document.getElementById('participants-backdrop')?.addEventListener('click', closeParticipantsModal);

  document.getElementById('select-participant-event-filter')?.addEventListener('change', (e) => {
    openParticipantsModal(e.target.value ? parseInt(e.target.value, 10) : null);
  });

  // Dastlabki yuklash
  loadPublicEvents();


  // ==========================================
  // 8. Hujjat va Matn o'qish Modali (Lesen Reader)
  // ==========================================
  const quizReaderModal = document.getElementById('quiz-reader-modal');
  const quizReaderTitle = document.getElementById('quiz-reader-title');
  const quizReaderLevel = document.getElementById('quiz-reader-level');
  const quizReaderLoading = document.getElementById('quiz-reader-loading');
  const quizReaderLoadingText = document.getElementById('quiz-reader-loading-text');
  const quizReaderFullText = document.getElementById('quiz-reader-full-text');
  const quizReaderIframeWrap = document.getElementById('quiz-reader-iframe-wrap');
  const quizReaderIframe = document.getElementById('quiz-reader-iframe');
  const quizReaderFallback = document.getElementById('quiz-reader-fallback');
  const btnCloseQuizReader = document.getElementById('btn-close-quiz-reader');
  const btnQuizReaderClose = document.getElementById('btn-quiz-reader-close');
  const quizReaderBackdrop = document.getElementById('quiz-reader-backdrop');
  const btnQuizReaderDownload = document.getElementById('btn-quiz-reader-download');

  let currentReadingPassage = null;

  function getAbsoluteFileUrl(url) {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return url.startsWith('/') ? `${window.location.origin}${url}` : `${window.location.origin}/${url}`;
  }

  function openQuizReaderModal(passage = null) {
    if (passage) currentReadingPassage = passage;
    if (!currentReadingPassage) return;
    triggerHaptic('light');

    const title = currentReadingPassage.title || 'Hujjatni o‘qish';
    const level = currentReadingPassage.level || 'A1';
    const rawFileUrl = currentReadingPassage.url || currentReadingPassage.fileUrl || currentReadingPassage.audioUrl || '';
    const fullUrl = getAbsoluteFileUrl(rawFileUrl);
    const content = currentReadingPassage.content ? currentReadingPassage.content.trim() : '';

    if (quizReaderTitle) quizReaderTitle.textContent = title;
    if (quizReaderLevel) quizReaderLevel.textContent = `${level} Daraja`;

    // Ko'rinishlarni tozalash
    quizReaderLoading?.classList.add('hidden');
    quizReaderFullText?.classList.add('hidden');
    quizReaderIframeWrap?.classList.add('hidden');
    quizReaderFallback?.classList.add('hidden');
    if (quizReaderIframe) quizReaderIframe.src = 'about:blank';

    // 1. Yuklab olish tugmasi (Telegram bot orqali shaxsiy chatga yuborish)
    if (btnQuizReaderDownload) {
      if (currentReadingPassage.id) {
        btnQuizReaderDownload.classList.remove('hidden');
        btnQuizReaderDownload.onclick = () => {
          sendPassageToBot(currentReadingPassage.id, btnQuizReaderDownload);
        };
      } else {
        btnQuizReaderDownload.classList.add('hidden');
      }
    }

    // 2. Matn yoki Faylni ochish
    if (content) {
      if (quizReaderFullText) {
        quizReaderFullText.textContent = content;
        quizReaderFullText.classList.remove('hidden');
      }
    } else if (fullUrl) {
      const cleanUrl = rawFileUrl.split('?')[0].toLowerCase();
      const isTxt = cleanUrl.endsWith('.txt') || cleanUrl.endsWith('.rtf');
      const isPdf = cleanUrl.endsWith('.pdf');
      const isOffice = cleanUrl.endsWith('.docx') || cleanUrl.endsWith('.doc') || cleanUrl.endsWith('.pptx') || cleanUrl.endsWith('.xlsx');

      if (isTxt) {
        if (quizReaderLoading) {
          if (quizReaderLoadingText) quizReaderLoadingText.textContent = 'Matn yuklanmoqda...';
          quizReaderLoading.classList.remove('hidden');
        }
        fetch(fullUrl)
          .then(res => {
            if (!res.ok) throw new Error('Yuklab bo‘lmadi');
            return res.text();
          })
          .then(txt => {
            quizReaderLoading?.classList.add('hidden');
            currentReadingPassage.content = txt;
            if (quizReaderFullText) {
              quizReaderFullText.textContent = txt;
              quizReaderFullText.classList.remove('hidden');
            }
          })
          .catch(() => {
            quizReaderLoading?.classList.add('hidden');
            if (quizReaderFallback) {
              quizReaderFallback.innerHTML = `
                <div style="text-align: center; padding: 20px 10px;">
                  <div style="font-size: 38px; margin-bottom: 8px;">⚠️</div>
                  <p style="font-size: 14px; color: var(--text-color, #fff); margin-bottom: 8px;">Matn faylini to‘g‘ridan-to‘g‘ri o‘qib bo‘lmadi.</p>
                  <p style="font-size: 12px; color: var(--muted-color, #94a3b8);">Pastdagi "📥 Yuklab olish" tugmasi orqali ochishingiz mumkin.</p>
                </div>
              `;
              quizReaderFallback.classList.remove('hidden');
            }
          });
      } else if (isPdf) {
        if (quizReaderLoading) {
          if (quizReaderLoadingText) quizReaderLoadingText.textContent = 'PDF hujjat yuklanmoqda...';
          quizReaderLoading.classList.remove('hidden');
        }
        if (quizReaderIframeWrap && quizReaderIframe) {
          quizReaderIframeWrap.classList.remove('hidden');
          quizReaderIframe.src = fullUrl;

          let loaded = false;
          quizReaderIframe.onload = () => {
            loaded = true;
            quizReaderLoading?.classList.add('hidden');
          };
          setTimeout(() => {
            if (!loaded) quizReaderLoading?.classList.add('hidden');
          }, 2000);
        }
      } else if (isOffice) {
        if (quizReaderLoading) {
          if (quizReaderLoadingText) quizReaderLoadingText.textContent = 'Hujjat ko‘rish uchun ochilmoqda...';
          quizReaderLoading.classList.remove('hidden');
        }
        if (quizReaderIframeWrap && quizReaderIframe) {
          quizReaderIframeWrap.classList.remove('hidden');
          quizReaderIframe.src = `https://docs.google.com/viewer?url=${encodeURIComponent(fullUrl)}&embedded=true`;

          let loaded = false;
          quizReaderIframe.onload = () => {
            loaded = true;
            quizReaderLoading?.classList.add('hidden');
          };
          setTimeout(() => {
            if (!loaded) quizReaderLoading?.classList.add('hidden');
          }, 2500);
        }
      } else {
        if (quizReaderFallback) {
          quizReaderFallback.innerHTML = `
            <div style="text-align: center; padding: 25px 10px;">
              <div style="font-size: 42px; margin-bottom: 12px;">📑</div>
              <h4 style="font-size: 15px; margin-bottom: 8px; color: var(--text-color, #fff);">${title}</h4>
              <p style="font-size: 13px; color: var(--muted-color, #94a3b8); margin-bottom: 16px;">
                Ushbu fayl formatini ko'rish uchun pastdagi tugmalar orqali yuklab oling yoki katta ekranda oching.
              </p>
            </div>
          `;
          quizReaderFallback.classList.remove('hidden');
        }
      }
    } else {
      if (quizReaderFallback) {
        quizReaderFallback.innerHTML = `
          <div style="text-align: center; padding: 25px 10px;">
            <div style="font-size: 38px; margin-bottom: 8px;">ℹ️</div>
            <p style="font-size: 14px; color: var(--text-color, #fff);">Ushbu savol uchun matn yoki fayl topilmadi.</p>
          </div>
        `;
        quizReaderFallback.classList.remove('hidden');
      }
    }

    quizReaderModal?.classList.remove('hidden');
  }

  function closeQuizReaderModal() {
    triggerHaptic('light');
    if (quizReaderIframe) {
      quizReaderIframe.src = 'about:blank';
    }
    quizReaderModal?.classList.add('hidden');
  }

  btnCloseQuizReader?.addEventListener('click', closeQuizReaderModal);
  btnQuizReaderClose?.addEventListener('click', closeQuizReaderModal);
  quizReaderBackdrop?.addEventListener('click', closeQuizReaderModal);

  function formatQuizTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // Audio URL ni to'g'ri manzilga aylantirish (Vercel /audio/ proksi)
  function getAbsoluteAudioUrl(url) {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return url.startsWith('/') ? url : `/${url}`;
  }

  // ==========================================
  // 9. Admin: Materiallar Boshqaruvi (Lesen & Hören)
  // ==========================================
  const adminPassageType = document.getElementById('admin-passage-type');
  const btnSavePassage = document.getElementById('btn-save-passage');
  const btnAdminPassageFilters = document.querySelectorAll('.btn-admin-passage-filter');
  const inpSearchPassages = document.getElementById('inp-search-passages');
  const btnSearchPassages = document.getElementById('btn-search-passages');
  const adminPassagesList = document.getElementById('admin-passages-list');
  const adminPassagesCount = document.getElementById('admin-passages-count');
  let allAdminPassages = [];
  let currentAdminPassageFilter = 'ALL';

  // Unified File Dropzone (Drag & Drop + Fayl tanlash)
  const adminFileDropzone = document.getElementById('admin-file-dropzone');
  const adminPassageFileInput = document.getElementById('admin-passage-file-input');
  const adminDropzoneLabel = document.getElementById('admin-dropzone-label');
  const dropzoneIdle = document.getElementById('dropzone-idle');
  const dropzoneSelected = document.getElementById('dropzone-selected');
  const dropzoneIcon = document.getElementById('dropzone-icon');
  const dropzonePrimaryText = document.getElementById('dropzone-primary-text');
  const dropzoneSecondaryText = document.getElementById('dropzone-secondary-text');
  const dropzoneFileName = document.getElementById('dropzone-file-name');
  const dropzoneFileSize = document.getElementById('dropzone-file-size');
  const dropzoneFileIcon = document.getElementById('dropzone-file-icon');
  const btnDropzoneRemove = document.getElementById('btn-dropzone-remove');
  const btnDropzoneBrowse = document.getElementById('btn-dropzone-browse');

  let adminSelectedPassageFile = null;

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  function setDropzoneFile(file) {
    if (!file) return;
    adminSelectedPassageFile = file;
    const isAudio = adminPassageType?.value === '2';
    if (dropzoneFileIcon) dropzoneFileIcon.textContent = isAudio ? '🎧' : '📄';
    if (dropzoneFileName) dropzoneFileName.textContent = file.name;
    if (dropzoneFileSize) dropzoneFileSize.textContent = formatBytes(file.size);
    dropzoneIdle?.classList.add('hidden');
    dropzoneSelected?.classList.remove('hidden');

    // Sarlavhani avtomatik to'ldirish
    const titleInput = document.getElementById('admin-passage-title');
    if (titleInput && (!titleInput.value || titleInput.value.trim() === '')) {
      const cleanName = file.name.replace(/\.[^/.]+$/, "");
      titleInput.value = cleanName;
    }
  }

  function clearDropzoneFile() {
    adminSelectedPassageFile = null;
    if (adminPassageFileInput) adminPassageFileInput.value = '';
    dropzoneSelected?.classList.add('hidden');
    dropzoneIdle?.classList.remove('hidden');
  }

  // Fayl input tanlanganda (Tugma orqali)
  adminPassageFileInput?.addEventListener('change', () => {
    if (adminPassageFileInput.files && adminPassageFileInput.files[0]) {
      setDropzoneFile(adminPassageFileInput.files[0]);
    }
  });

  // O'chirish (✕) tugmasi bosilganda
  btnDropzoneRemove?.addEventListener('click', (e) => {
    e.stopPropagation();
    clearDropzoneFile();
  });

  // Dropzone maydoniga bosilganda fayl tanlagichni ochish
  adminFileDropzone?.addEventListener('click', (e) => {
    if (e.target.closest('#btn-dropzone-remove')) return;
    adminPassageFileInput?.click();
  });

  // Drag and Drop hodisalari (Desktop uchun sudrab tashlash)
  ['dragenter', 'dragover'].forEach(eventName => {
    adminFileDropzone?.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      adminFileDropzone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    adminFileDropzone?.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      adminFileDropzone.classList.remove('drag-over');
    });
  });

  adminFileDropzone?.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    if (dt && dt.files && dt.files.length > 0) {
      setDropzoneFile(dt.files[0]);
    }
  });

  // Bo'lim turi o'zgarganda (Lesen yoki Hören)
  adminPassageType?.addEventListener('change', () => {
    const isAudio = adminPassageType.value === '2';
    clearDropzoneFile();

    if (isAudio) {
      if (adminDropzoneLabel) adminDropzoneLabel.textContent = 'Audio faylni yuklash (.mp3, .wav, .m4a)';
      if (adminPassageFileInput) adminPassageFileInput.accept = 'audio/*,.mp3,.wav,.m4a';
      if (dropzoneIcon) dropzoneIcon.textContent = '🎧';
      if (dropzonePrimaryText) dropzonePrimaryText.textContent = 'Audio faylni sudrab bu yerga tashlang';
      if (dropzoneSecondaryText) dropzoneSecondaryText.textContent = 'yoki qurilmadan tanlang';
    } else {
      if (adminDropzoneLabel) adminDropzoneLabel.textContent = 'Matn faylini yuklash (.txt, .pdf, .doc)';
      if (adminPassageFileInput) adminPassageFileInput.accept = '.txt,.pdf,.doc,.docx,.rtf,.odt';
      if (dropzoneIcon) dropzoneIcon.textContent = '📄';
      if (dropzonePrimaryText) dropzonePrimaryText.textContent = 'Matn faylini sudrab bu yerga tashlang';
      if (dropzoneSecondaryText) dropzoneSecondaryText.textContent = 'yoki qurilmadan tanlang';
    }
  });

  // Admin materiallar (Lesen / Hören) ro'yxatini yuklash va boshqarish
  async function loadAdminPassages() {
    if (!adminPassagesList) return;
    adminPassagesList.innerHTML = '<div class="empty-state-text">⏳ Materiallar yuklanmoqda...</div>';

    try {
      const res = await fetch('/api/quiz/passages');
      if (res.ok) {
        allAdminPassages = await res.json();
        renderAdminPassages();
      } else {
        adminPassagesList.innerHTML = '<div class="empty-state-text">Materiallarni yuklab bo‘lmadi.</div>';
      }
    } catch (err) {
      console.warn('Admin passages yuklashda xatolik:', err);
      adminPassagesList.innerHTML = '<div class="empty-state-text">Server bilan bog‘lanishda xatolik yuz berdi.</div>';
    }
  }

  function renderAdminPassages() {
    if (!adminPassagesList) return;
    const query = (inpSearchPassages?.value || '').trim().toLowerCase();

    const filtered = allAdminPassages.filter(p => {
      const isListening = p.type === 2 || p.type === 'Listening';
      const pType = isListening ? 'Listening' : 'Reading';
      const matchType = currentAdminPassageFilter === 'ALL' || pType === currentAdminPassageFilter;
      const matchQuery = !query || (p.title && p.title.toLowerCase().includes(query));
      return matchType && matchQuery;
    });

    if (adminPassagesCount) adminPassagesCount.textContent = `${filtered.length} ta`;

    if (filtered.length === 0) {
      adminPassagesList.innerHTML = '<div class="empty-state-text">Hozircha materiallar topilmadi.</div>';
      return;
    }

    adminPassagesList.innerHTML = '';
    filtered.forEach(p => {
      const isListening = p.type === 2 || p.type === 'Listening';
      const item = document.createElement('div');
      item.className = 'crud-item';
      item.innerHTML = `
        <div class="crud-item-info">
          <strong>${isListening ? '🎧' : '📖'} ${escapeHtml(p.title)}</strong>
          <small>${isListening ? 'Hören (Audio)' : 'Lesen (Matn)'} • ${escapeHtml(p.level || 'A1')}</small>
        </div>
        <div class="crud-actions">
          <button type="button" class="action-btn-sm btn-delete" title="O‘chirish">🗑</button>
        </div>
      `;

      item.querySelector('.btn-delete')?.addEventListener('click', async () => {
        if (!confirm(`"${p.title}" materialini o‘chirishni tasdiqlaysizmi?`)) return;
        triggerHaptic('medium');
        await deleteAdminPassage(p.id);
      });

      adminPassagesList.appendChild(item);
    });
  }

  async function deleteAdminPassage(id) {
    try {
      const headers = {};
      if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

      const res = await fetch(`/api/quiz/passages/${id}`, {
        method: 'DELETE',
        headers: headers
      });

      if (res.ok) {
        notify('🗑 Material muvaffaqiyatli o‘chirildi!');
        loadAdminPassages();
      } else {
        notify('❌ Materialni o‘chirib bo‘lmadi.');
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    }
  }

  btnAdminPassageFilters.forEach(btn => {
    btn.addEventListener('click', () => {
      triggerHaptic('light');
      btnAdminPassageFilters.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentAdminPassageFilter = btn.getAttribute('data-type') || 'ALL';
      renderAdminPassages();
    });
  });

  btnSearchPassages?.addEventListener('click', () => {
    triggerHaptic('light');
    renderAdminPassages();
  });

  inpSearchPassages?.addEventListener('input', renderAdminPassages);
  inpSearchPassages?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      renderAdminPassages();
    }
  });

  // Admin yangi Matn / Audio qo'shish
  btnSavePassage?.addEventListener('click', async () => {
    const type = parseInt(adminPassageType?.value || '1', 10);
    const level = document.getElementById('admin-passage-level')?.value || 'A1';
    let title = document.getElementById('admin-passage-title')?.value.trim();

    if (!adminSelectedPassageFile) {
      notify(type === 1 
        ? '⚠️ Iltimos, matn faylini tanlang yoki sudrab tashlang!' 
        : '⚠️ Iltimos, audio faylni tanlang yoki sudrab tashlang!');
      return;
    }

    if (!title) {
      title = adminSelectedPassageFile.name.replace(/\.[^/.]+$/, "");
    }

    const origBtnText = btnSavePassage.innerHTML;
    btnSavePassage.disabled = true;
    btnSavePassage.innerHTML = '⏳ Yuklanmoqda...';

    let fileUrl = null;
    let content = null;

    try {
      const formData = new FormData();
      formData.append('file', adminSelectedPassageFile);

      const upHeaders = {};
      if (tg?.initData) upHeaders['X-Telegram-Init-Data'] = tg.initData;

      if (type === 1) {
        // Matn fayli
        btnSavePassage.innerHTML = '⏳ Matn fayli yuklanmoqda...';
        const upRes = await fetch('/api/quiz/upload-text', {
          method: 'POST',
          headers: upHeaders,
          body: formData
        });

        if (!upRes.ok) {
          const err = await upRes.json().catch(() => ({}));
          notify(`⚠️ Matn faylini yuklashda xatolik: ${err.message || 'Yuklab bo‘lmadi'}`);
          btnSavePassage.disabled = false;
          btnSavePassage.innerHTML = origBtnText;
          return;
        }

        const upData = await upRes.json();
        fileUrl = upData.fileUrl;
        if (upData.content) content = upData.content;
      } else {
        // Audio fayl
        btnSavePassage.innerHTML = '⏳ Audio yuklanmoqda...';
        const upRes = await fetch('/api/quiz/upload-audio', {
          method: 'POST',
          headers: upHeaders,
          body: formData
        });

        if (!upRes.ok) {
          const err = await upRes.json().catch(() => ({}));
          notify(`⚠️ Audio yuklashda xatolik: ${err.message || 'Yuklab bo‘lmadi'}`);
          btnSavePassage.disabled = false;
          btnSavePassage.innerHTML = origBtnText;
          return;
        }

        const upData = await upRes.json();
        fileUrl = upData.fileUrl || upData.audioUrl;
      }

      // Materialni saqlash
      btnSavePassage.innerHTML = '⏳ Saqlanmoqda...';
      const headers = { 'Content-Type': 'application/json' };
      if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

      const res = await fetch('/api/quiz/passages', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          type: type === 2 ? 'Listening' : 'Reading',
          level: level,
          title: title,
          content: content,
          url: fileUrl,
          fileUrl: fileUrl,
          audioUrl: fileUrl
        })
      });

      if (res.ok) {
        notify('✅ Yangi material muvaffaqiyatli saqlandi!');
        document.getElementById('admin-passage-title').value = '';
        clearDropzoneFile();
        loadAdminPassages();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(`⚠️ Xatolik: ${err.message || 'Saqlab bo‘lmadi'}`);
      }
    } catch (err) {
      console.error('Passage saqlashda xatolik:', err);
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    } finally {
      btnSavePassage.disabled = false;
      btnSavePassage.innerHTML = origBtnText;
    }
  });

  // ==========================================
  // KURSLAR BO'LIMI, HLS/RANGE VIDEO PLEYER & ADMIN
  // ==========================================
  const COURSE_VIDEO_BASE_URL =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? ''
      : 'https://tadierbot.runasp.net';

  function getCourseVideoUrl(url) {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    const normalized = url.startsWith('/') ? url : `/${url}`;
    return `${COURSE_VIDEO_BASE_URL}${normalized}`;
  }

  let currentCourseLevel = 'A1';
  let courseLevelsList = [];
  let courseLevelsSummary = {};
  let loadedCourseVideos = [];
  let activeCourseVideo = null;
  let currentLessonComments = [];
  let courseHlsInstance = null;
  let coursePlaybackRate = 1;
  let courseBitmapArr = Array(100).fill(0);
  let pendingCourseSegments = new Set();
  let lastCoursePlayTime = 0;
  let lastCourseFlushTs = 0;
  let isSyncingCourseProgress = false;
  let isScrubbingCourse = false;

  const RING_CIRCUMFERENCE = 2 * Math.PI * 16; // r=16 -> 100.53

  function updateSvgRing(circleEl, textEl, pct) {
    const safePct = Math.max(0, Math.min(100, Math.round(pct || 0)));
    if (circleEl) {
      circleEl.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2);
      circleEl.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - safePct / 100)).toFixed(2);
    }
    if (textEl) textEl.textContent = `${safePct}%`;
  }

  function renderSmallRingHtml(pct) {
    const safePct = Math.max(0, Math.min(100, Math.round(pct || 0)));
    const offset = (RING_CIRCUMFERENCE * (1 - safePct / 100)).toFixed(2);
    return `
      <div class="cc-ring-wrap">
        <svg viewBox="0 0 40 40" class="cc-ring-svg">
          <circle class="cc-ring-bg" cx="20" cy="20" r="16"></circle>
          <circle class="cc-ring-fill" cx="20" cy="20" r="16" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${offset}"></circle>
        </svg>
        <span class="cc-ring-text">${safePct}%</span>
      </div>
    `;
  }

  const coursesLevelsViewEl = document.getElementById('courses-levels-view');
  const coursesDetailViewEl = document.getElementById('courses-detail-view');
  const coursesLevelsListEl = document.getElementById('courses-levels-list');
  const coursesLevelsCountEl = document.getElementById('courses-levels-count');
  const inpSearchCourses = document.getElementById('inp-search-courses');
  const btnCourseDetailBack = document.getElementById('btn-course-detail-back');
  const courseDetailCoverEl = document.getElementById('course-detail-cover');
  const courseDetailCoverLetterEl = document.getElementById('course-detail-cover-letter');
  const courseDetailBadgeEl = document.getElementById('course-detail-badge');
  const courseDetailTitleEl = document.getElementById('course-detail-title');
  const courseDetailDescEl = document.getElementById('course-detail-desc');
  const btnToggleCourseDesc = document.getElementById('btn-toggle-course-desc');
  const courseDetailRingFillEl = document.getElementById('course-detail-ring-fill');
  const courseDetailRingValEl = document.getElementById('course-detail-ring-val');
  const courseDetailDarslarCountEl = document.getElementById('course-detail-darslar-count');

  const coursesListEl = document.getElementById('courses-list');
  const courseProgressTitleEl = document.getElementById('course-progress-title');
  const courseProgressCountEl = document.getElementById('course-progress-count');
  const courseProgressFillEl = document.getElementById('course-progress-fill');

  const coursePlayerModal = document.getElementById('course-player-modal');
  const coursePlayerBackdrop = document.getElementById('course-player-backdrop');
  const btnCloseCoursePlayer = document.getElementById('btn-close-course-player');
  const coursePlayerTitleEl = document.getElementById('course-player-title');
  const coursePlayerSubtitleEl = document.getElementById('course-player-subtitle');
  const courseVideoWrap = document.getElementById('course-video-wrap');
  const courseVideoEl = document.getElementById('course-html5-video');
  const courseVideoLoadingEl = document.getElementById('course-video-loading');
  const courseWatchPctEl = document.getElementById('course-watch-pct');
  const courseSegmentStripEl = document.getElementById('course-segment-strip');
  const courseCurTimeEl = document.getElementById('course-cur-time');
  const courseDurTimeEl = document.getElementById('course-dur-time');
  const courseScrubberEl = document.getElementById('course-scrubber');
  const btnCoursePlay = document.getElementById('btn-course-play');
  const btnCourseBack10 = document.getElementById('btn-course-back10');
  const btnCourseFwd10 = document.getElementById('btn-course-fwd10');
  const btnCourseMute = document.getElementById('btn-course-mute');
  const courseMuteIconEl = document.getElementById('course-mute-icon');
  const btnCourseFullscreen = document.getElementById('btn-course-fullscreen');
  const courseSpeedPicker = document.getElementById('course-speed-picker');
  const btnCourseSpeedToggle = document.getElementById('btn-course-speed-toggle');
  const courseSpeedMenu = document.getElementById('course-speed-menu');
  const courseSpeedOptions = document.querySelectorAll('.course-speed-option');
  const courseUnlockBannerEl = document.getElementById('course-unlock-banner');
  const courseUnlockTextEl = document.getElementById('course-unlock-text');
  const btnCourseNextLesson = document.getElementById('btn-course-next-lesson');

  const lessonNotesBodyEl = document.getElementById('lesson-notes-body');
  const btnToggleLessonNotes = document.getElementById('btn-toggle-lesson-notes');
  const cardLessonComments = document.getElementById('card-lesson-comments');
  const lessonCommentsCountEl = document.getElementById('lesson-comments-count');
  const lessonCommentsPreviewEl = document.getElementById('lesson-comments-preview');
  const cardLessonQuiz = document.getElementById('card-lesson-quiz');
  const lessonQuizSubEl = document.getElementById('lesson-quiz-sub');
  const lessonQuizStatusEl = document.getElementById('lesson-quiz-status');
  const cardLessonHomework = document.getElementById('card-lesson-homework');
  const lessonHwSubEl = document.getElementById('lesson-hw-sub');
  const lessonHwStatusEl = document.getElementById('lesson-hw-status');
  const btnLessonMentor = document.getElementById('btn-lesson-mentor');

  const courseLockedModal = document.getElementById('course-locked-modal');
  const courseLockedBackdrop = document.getElementById('course-locked-backdrop');
  const btnCloseLockedModal = document.getElementById('btn-close-locked-modal');
  const lockedModalTitleEl = document.getElementById('locked-modal-title');
  const lockedModalDescEl = document.getElementById('locked-modal-desc');

  const lessonCommentsModal = document.getElementById('lesson-comments-modal');
  const lessonCommentsBackdrop = document.getElementById('lesson-comments-backdrop');
  const btnCloseCommentsModal = document.getElementById('btn-close-comments-modal');
  const lessonCommentsListEl = document.getElementById('lesson-comments-list');
  const inpLessonComment = document.getElementById('inp-lesson-comment');
  const btnSendLessonComment = document.getElementById('btn-send-lesson-comment');

  const lessonQuizModal = document.getElementById('lesson-quiz-modal');
  const lessonQuizBackdrop = document.getElementById('lesson-quiz-backdrop');
  const btnCloseLessonQuiz = document.getElementById('btn-close-lesson-quiz');
  const lessonQuizBodyEl = document.getElementById('lesson-quiz-body');

  const lessonHomeworkModal = document.getElementById('lesson-homework-modal');
  const lessonHomeworkBackdrop = document.getElementById('lesson-homework-backdrop');
  const btnCloseLessonHw = document.getElementById('btn-close-lesson-hw');
  const lessonHwBodyEl = document.getElementById('lesson-hw-body');

  async function fetchCourseLevelsFromApi() {
    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch('/api/courses/levels', { headers });
      if (!res.ok) return null;
      const levels = await res.json();
      if (!Array.isArray(levels)) return null;

      courseLevelsList = levels;
      const map = {};
      levels.forEach(item => {
        if (!item?.level) return;
        const key = String(item.level).toUpperCase();
        map[key] = item;
      });
      courseLevelsSummary = map;
      return levels;
    } catch (err) {
      console.warn('Kurs darajalarini yuklashda xatolik:', err);
      return null;
    }
  }

  async function syncHomeCurrentCourse(level) {
    const requestedLevel = String(level || 'A1').toUpperCase();
    const card = document.getElementById('home-current-course-card');
    if (!card) return;
    card.setAttribute('data-level', requestedLevel);

    const pillEl = document.getElementById('home-cc-pill');
    const titleEl = document.getElementById('home-cc-title');
    const descEl = document.getElementById('home-cc-desc');
    const ringFillEl = document.getElementById('home-cc-ring-fill');
    const pctEl = document.getElementById('home-cc-pct');
    const teacherRowEl = document.getElementById('home-cc-teacher-row');
    const teacherEl = document.getElementById('home-cc-teacher');

    if (pillEl) pillEl.textContent = `Nemis tili · ${requestedLevel}`;

    const levels = await fetchCourseLevelsFromApi();
    if (!levels || levels.length === 0) {
      if (titleEl) titleEl.textContent = 'Hozircha faol kurslar mavjud emas';
      if (descEl) descEl.textContent = '';
      teacherRowEl?.classList.add('hidden');
      updateSvgRing(ringFillEl, pctEl, 0);
      return;
    }

    const activeMeta = courseLevelsSummary[requestedLevel] || levels[0];
    const resolvedLevel = activeMeta.level || requestedLevel;
    card.setAttribute('data-level', resolvedLevel);

    if (pillEl) pillEl.textContent = `Nemis tili · ${resolvedLevel}`;
    if (titleEl) titleEl.textContent = activeMeta.title || resolvedLevel;
    updateSvgRing(ringFillEl, pctEl, activeMeta.progressPercent || 0);

    if (descEl) {
      const total = activeMeta.totalVideos || 0;
      const completed = activeMeta.completedVideos || 0;
      descEl.textContent = total > 0
        ? `${completed} / ${total} ta video dars tugallandi`
        : "Hozircha video darslar qo'shilmagan";
    }

    if (teacherRowEl && teacherEl) {
      if (activeMeta.teacherName) {
        teacherEl.textContent = `👤 ${activeMeta.teacherName}`;
        teacherRowEl.classList.remove('hidden');
      } else {
        teacherRowEl.classList.add('hidden');
      }
    }
  }

  function renderCourseLevelCards() {
    if (!coursesLevelsListEl) return;
    const query = (inpSearchCourses?.value || '').trim().toLowerCase();
    const filtered = courseLevelsList.filter(item => {
      if (!query) return true;
      return (item.level || '').toLowerCase().includes(query)
        || (item.title || '').toLowerCase().includes(query)
        || (item.description || '').toLowerCase().includes(query);
    });

    if (coursesLevelsCountEl) {
      coursesLevelsCountEl.textContent = `${filtered.length} ta daraja`;
    }

    if (courseLevelsList.length === 0) {
      coursesLevelsListEl.innerHTML = '<div class="empty-state-text">Hozircha kurs darajalari yuklanmadi yoki bazada mavjud emas.</div>';
      return;
    }

    if (filtered.length === 0) {
      coursesLevelsListEl.innerHTML = '<div class="empty-state-text">Qidiruv bo‘yicha kurs topilmadi.</div>';
      return;
    }

    coursesLevelsListEl.innerHTML = filtered.map(item => {
      const lvl = item.level || 'A1';
      const coverClass = `level-${lvl.toLowerCase()}`;
      const total = item.totalVideos || 0;
      const completed = item.completedVideos || 0;
      const pct = item.progressPercent || 0;
      const countText = total > 0 ? `${completed} / ${total} dars` : "Hozircha dars yo'q";

      return `
        <div class="course-level-big-card" data-level="${escapeHtml(lvl)}">
          <div class="course-level-banner ${escapeHtml(coverClass)}">
            <span class="course-cover-letter">${escapeHtml(lvl)}</span>
            <span class="course-cover-sub">NEMIS TILI</span>
          </div>
          <div class="course-level-card-body">
            <div class="course-level-card-top">
              <span class="course-detail-pill">Nemis tili · ${escapeHtml(lvl)}</span>
              ${renderSmallRingHtml(pct)}
            </div>
            <h4 class="course-level-card-title">${escapeHtml(item.title || lvl)}</h4>
            ${item.description ? `<p class="course-level-card-desc">${escapeHtml(item.description)}</p>` : ''}
            <div class="course-level-card-footer">
              <span>${escapeHtml(countText)}</span>
              <span class="course-level-open-link">Darslarni ochish ➔</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    coursesLevelsListEl.querySelectorAll('.course-level-big-card').forEach(card => {
      card.addEventListener('click', () => {
        const lvl = card.getAttribute('data-level') || 'A1';
        triggerHaptic('light');
        openCourseLevel(lvl);
      });
    });
  }

  async function loadAllCourseLevelsSummary() {
    if (coursesLevelsListEl && courseLevelsList.length === 0) {
      coursesLevelsListEl.innerHTML = '<div class="empty-state-text">⏳ Kurslar yuklanmoqda...</div>';
    }
    const levels = await fetchCourseLevelsFromApi();
    if (levels !== null) {
      renderCourseLevelCards();
    } else if (coursesLevelsListEl && courseLevelsList.length === 0) {
      coursesLevelsListEl.innerHTML = '<div class="empty-state-text">❌ Kurslarni yuklab bo‘lmadi.</div>';
    }
  }

  function showCourseLevelsView() {
    coursesDetailViewEl?.classList.add('hidden');
    coursesLevelsViewEl?.classList.remove('hidden');
    if (courseLevelsList.length > 0) renderCourseLevelCards();
    loadAllCourseLevelsSummary();
  }

  function applyCourseLevelHeader(lvl, meta) {
    const coverClass = `level-${lvl.toLowerCase()}`;
    if (courseDetailCoverEl) {
      courseDetailCoverEl.className = `course-detail-cover ${coverClass}`;
    }
    if (courseDetailCoverLetterEl) courseDetailCoverLetterEl.textContent = lvl;
    if (courseDetailBadgeEl) courseDetailBadgeEl.textContent = `Nemis tili · ${lvl}`;
    if (courseDetailTitleEl) courseDetailTitleEl.textContent = meta?.title || lvl;

    const desc = meta?.description || '';
    if (courseDetailDescEl) {
      courseDetailDescEl.textContent = desc;
      courseDetailDescEl.classList.add('is-clamped');
      courseDetailDescEl.classList.toggle('hidden', !desc);
    }
    if (btnToggleCourseDesc) {
      btnToggleCourseDesc.textContent = 'Batafsil';
      btnToggleCourseDesc.classList.toggle('hidden', desc.length < 70);
    }
  }

  async function openCourseLevel(lvl) {
    currentCourseLevel = String(lvl || 'A1').toUpperCase();

    coursesLevelsViewEl?.classList.add('hidden');
    coursesDetailViewEl?.classList.remove('hidden');

    if (!courseLevelsSummary[currentCourseLevel]) {
      applyCourseLevelHeader(currentCourseLevel, null);
      await fetchCourseLevelsFromApi();
    }
    applyCourseLevelHeader(currentCourseLevel, courseLevelsSummary[currentCourseLevel] || null);

    loadCourses();
  }

  function openCourseLevelDirectly(lvl) {
    navItems.forEach((btn) => {
      const btnTab = btn.getAttribute('data-tab');
      btn.classList.toggle('active', btnTab === 'tab-home');
    });
    tabPanes.forEach((pane) => {
      pane.classList.toggle('active', pane.id === 'tab-courses');
    });
    triggerHaptic('light');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    openCourseLevel(lvl);
  }

  inpSearchCourses?.addEventListener('input', renderCourseLevelCards);

  btnCourseDetailBack?.addEventListener('click', () => {
    triggerHaptic('light');
    showCourseLevelsView();
  });

  btnToggleCourseDesc?.addEventListener('click', () => {
    if (!courseDetailDescEl || !btnToggleCourseDesc) return;
    const clamped = courseDetailDescEl.classList.toggle('is-clamped');
    btnToggleCourseDesc.textContent = clamped ? 'Batafsil' : 'Yopish';
  });

  async function loadCourses() {
    if (!coursesListEl) return;
    coursesListEl.innerHTML = '<div class="empty-state-text">⏳ Video darslar yuklanmoqda...</div>';

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch(`/api/courses?level=${encodeURIComponent(currentCourseLevel)}`, { headers });
      if (!res.ok) throw new Error('Yuklab bo‘lmadi');
      loadedCourseVideos = await res.json();
      renderCoursesList();
    } catch (err) {
      console.error('Kurslarni yuklashda xatolik:', err);
      coursesListEl.innerHTML = '<div class="empty-state-text">❌ Video darslarni yuklab bo‘lmadi.</div>';
    }
  }

  function renderCoursesList() {
    if (!coursesListEl) return;
    const total = loadedCourseVideos.length;
    const completed = loadedCourseVideos.filter(v => v.isCompleted).length;
    const overallPct = total > 0 ? Math.round((completed / total) * 100) : 0;

    if (courseLevelsSummary[currentCourseLevel]) {
      courseLevelsSummary[currentCourseLevel].totalVideos = total;
      courseLevelsSummary[currentCourseLevel].completedVideos = completed;
      courseLevelsSummary[currentCourseLevel].progressPercent = overallPct;
    }
    updateSvgRing(courseDetailRingFillEl, courseDetailRingValEl, overallPct);

    if (courseProgressTitleEl) courseProgressTitleEl.textContent = `${currentCourseLevel} kursi progressi`;
    if (courseProgressCountEl) courseProgressCountEl.textContent = `${completed} / ${total} dars`;
    if (courseProgressFillEl) courseProgressFillEl.style.width = `${overallPct}%`;
    if (courseDetailDarslarCountEl) courseDetailDarslarCountEl.textContent = `${total} ta`;

    if (total === 0) {
      coursesListEl.innerHTML = `<div class="empty-state-text">Hozircha ${escapeHtml(currentCourseLevel)} darajasi uchun video darslar qo‘shilmagan.</div>`;
      return;
    }

    coursesListEl.innerHTML = loadedCourseVideos.map(v => {
      const pct = v.watchedPercent || 0;
      let cardStateClass = 'is-locked';
      let metaClass = '';
      let metaText = '🔒 Oldingi darsni kamida 80% ko‘ring';
      let statusCircleHtml = '<span class="course-status-circle is-lock">🔒</span>';

      if (v.isCompleted) {
        cardStateClass = 'is-unlocked is-completed';
        metaClass = 'is-completed';
        metaText = `✅ Tugallangan (${pct}%)${v.durationText ? ` • ${escapeHtml(v.durationText)}` : ''}`;
        statusCircleHtml = '<span class="course-status-circle is-done">✓</span>';
      } else if (v.isUnlocked) {
        cardStateClass = 'is-unlocked';
        metaClass = 'is-open';
        metaText = pct > 0
          ? `▶️ Davom ettirish (${pct}%)${v.durationText ? ` • ${escapeHtml(v.durationText)}` : ''}`
          : `▶️ Boshlashga tayyor${v.durationText ? ` • ${escapeHtml(v.durationText)}` : ''}`;
        statusCircleHtml = '<span class="course-status-circle is-play">▶</span>';
      }

      return `
        <div class="course-lesson-card ${cardStateClass}" data-course-id="${v.id}">
          <div class="course-lesson-left">
            <div class="course-lesson-thumb">${v.isCompleted ? '✓' : `#${escapeHtml(v.orderIndex)}`}</div>
            <div class="course-lesson-info">
              <div class="course-lesson-title">${escapeHtml(v.title)}</div>
              <div class="course-lesson-meta ${metaClass}">${metaText}</div>
            </div>
          </div>
          ${statusCircleHtml}
        </div>
      `;
    }).join('');

    coursesListEl.querySelectorAll('.course-lesson-card').forEach(card => {
      card.addEventListener('click', () => {
        const id = parseInt(card.getAttribute('data-course-id'), 10);
        const video = loadedCourseVideos.find(x => x.id === id);
        if (!video) return;

        if (!video.isUnlocked) {
          triggerHaptic('warning');
          openLockedModal(
            'Dars bloklangan',
            'Ushbu video darsni ochish uchun oldingi darsni kamida 80% ko‘rishingiz kerak.'
          );
          return;
        }
        openCoursePlayer(video);
      });
    });
  }

  function openLockedModal(title, desc) {
    if (lockedModalTitleEl) lockedModalTitleEl.textContent = title;
    if (lockedModalDescEl) lockedModalDescEl.textContent = desc;
    courseLockedModal?.classList.remove('hidden');
  }

  function closeLockedModal() {
    courseLockedModal?.classList.add('hidden');
  }

  btnCloseLockedModal?.addEventListener('click', closeLockedModal);
  courseLockedBackdrop?.addEventListener('click', closeLockedModal);

  function syncLessonTaskLocks() {
    if (!activeCourseVideo) return;
    const unlocked = Boolean(activeCourseVideo.isCompleted || getCourseWatchedPercent() >= 80);

    if (lessonQuizStatusEl) {
      lessonQuizStatusEl.textContent = unlocked ? '➔' : '🔒';
      lessonQuizStatusEl.classList.toggle('is-unlocked', unlocked);
    }
    if (lessonQuizSubEl) {
      lessonQuizSubEl.textContent = unlocked
        ? 'Bilimingizni tekshirish uchun bosing'
        : 'Video darsni 80% ko‘rgandan so‘ng ochiladi';
    }
    if (lessonHwStatusEl) {
      lessonHwStatusEl.textContent = unlocked ? '➔' : '🔒';
      lessonHwStatusEl.classList.toggle('is-unlocked', unlocked);
    }
    if (lessonHwSubEl) {
      lessonHwSubEl.textContent = unlocked
        ? 'Amaliy topshiriqni ochish uchun bosing'
        : 'Video darsni 80% ko‘rgandan so‘ng ochiladi';
    }
  }

  function renderLessonNotes(video) {
    if (!lessonNotesBodyEl) return;
    const notesText = video?.notes || video?.description || '';
    const rememberText = video?.rememberRules || '';

    lessonNotesBodyEl.classList.remove('is-clamped');
    if (!notesText && !rememberText) {
      lessonNotesBodyEl.innerHTML = '<div class="lesson-empty-note">Bu dars uchun konspekt hali qo‘shilmagan.</div>';
      btnToggleLessonNotes?.classList.add('hidden');
      return;
    }

    let html = '';
    if (notesText) {
      html += `<div>${escapeHtml(notesText).replace(/\n/g, '<br>')}</div>`;
    }
    if (rememberText) {
      html += `<div class="lesson-remember-box"><strong>📌 Eslab qoling:</strong><br>${escapeHtml(rememberText).replace(/\n/g, '<br>')}</div>`;
    }
    lessonNotesBodyEl.innerHTML = html;

    if ((notesText.length + rememberText.length) > 180) {
      lessonNotesBodyEl.classList.add('is-clamped');
      if (btnToggleLessonNotes) {
        btnToggleLessonNotes.textContent = "To'liq ko'rish";
        btnToggleLessonNotes.classList.remove('hidden');
      }
    } else {
      btnToggleLessonNotes?.classList.add('hidden');
    }
  }

  btnToggleLessonNotes?.addEventListener('click', () => {
    if (!lessonNotesBodyEl || !btnToggleLessonNotes) return;
    const clamped = lessonNotesBodyEl.classList.toggle('is-clamped');
    btnToggleLessonNotes.textContent = clamped ? "To'liq ko'rish" : 'Qisqartirish';
  });

  function renderLessonCommentsList() {
    if (!lessonCommentsListEl) return;
    if (!Array.isArray(currentLessonComments) || currentLessonComments.length === 0) {
      lessonCommentsListEl.innerHTML = '<div class="empty-state-text">Hozircha izohlar yo‘q — birinchi bo‘lib fikr qoldiring.</div>';
      return;
    }
    lessonCommentsListEl.innerHTML = currentLessonComments.map(c => `
      <div class="lesson-comment-item">
        <div class="lesson-comment-author">${escapeHtml(c.authorName || 'O‘quvchi')}</div>
        <div class="lesson-comment-text">${escapeHtml(c.text || '')}</div>
        ${c.createdAt ? `<div class="lesson-comment-time">${escapeHtml(c.createdAt)}</div>` : ''}
      </div>
    `).join('');
  }

  function updateLessonCommentsSummary() {
    const count = Array.isArray(currentLessonComments) ? currentLessonComments.length : 0;
    if (lessonCommentsCountEl) lessonCommentsCountEl.textContent = `${count} ta`;
    if (lessonCommentsPreviewEl) {
      if (count > 0) {
        const latest = currentLessonComments[0];
        lessonCommentsPreviewEl.textContent = `${latest.authorName || 'O‘quvchi'}: ${latest.text || ''}`;
      } else {
        lessonCommentsPreviewEl.textContent = 'Hozircha izohlar yo‘q — birinchi bo‘lib fikr qoldiring.';
      }
    }
  }

  async function loadLessonComments(videoId) {
    currentLessonComments = [];
    updateLessonCommentsSummary();

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch(`/api/courses/${videoId}/comments`, { headers });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        currentLessonComments = data;
        updateLessonCommentsSummary();
      }
    } catch (err) {
      console.warn('Dars izohlarini yuklashda xatolik:', err);
    }
  }

  cardLessonComments?.addEventListener('click', () => {
    triggerHaptic('light');
    renderLessonCommentsList();
    lessonCommentsModal?.classList.remove('hidden');
  });

  function closeCommentsModal() {
    lessonCommentsModal?.classList.add('hidden');
  }

  btnCloseCommentsModal?.addEventListener('click', closeCommentsModal);
  lessonCommentsBackdrop?.addEventListener('click', closeCommentsModal);

  btnSendLessonComment?.addEventListener('click', async () => {
    if (!activeCourseVideo || !inpLessonComment) return;
    const text = inpLessonComment.value.trim();
    if (!text) return;

    const headers = { 'Content-Type': 'application/json' };
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    btnSendLessonComment.disabled = true;
    try {
      const res = await fetch(`/api/courses/${activeCourseVideo.id}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ initData: tg?.initData || '', text })
      });
      if (res.ok) {
        const created = await res.json();
        currentLessonComments.unshift(created);
        inpLessonComment.value = '';
        updateLessonCommentsSummary();
        renderLessonCommentsList();
        triggerHaptic('success');
      } else {
        notify('ℹ️ Izoh yuborish backend yangilangandan so‘ng to‘liq ishlaydi.');
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik yuz berdi.');
    } finally {
      btnSendLessonComment.disabled = false;
    }
  });

  async function openLessonQuizModal() {
    if (!activeCourseVideo || !lessonQuizBodyEl) return;
    lessonQuizBodyEl.innerHTML = '<div class="empty-state-text">⏳ Test savollari yuklanmoqda...</div>';
    lessonQuizModal?.classList.remove('hidden');

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch(`/api/courses/${activeCourseVideo.id}/quiz`, { headers });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        lessonQuizBodyEl.innerHTML = `<div class="empty-state-text">${escapeHtml(err.message || 'Bu dars uchun test savollari hali qo‘shilmagan.')}</div>`;
        return;
      }
      const questions = await res.json();
      if (!Array.isArray(questions) || questions.length === 0) {
        lessonQuizBodyEl.innerHTML = '<div class="empty-state-text">Bu dars uchun test savollari hali qo‘shilmagan.</div>';
        return;
      }

      const videoId = activeCourseVideo.id;
      lessonQuizBodyEl.innerHTML = questions.map((q, idx) => `
        <div class="lesson-section-card" data-q-id="${q.id}" data-q-index="${idx}">
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">${idx + 1}. ${escapeHtml(q.question)}</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${(q.options || []).map((opt, optIdx) => `
              <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
                <input type="radio" name="lq_${idx}" value="${optIdx}">
                <span>${escapeHtml(opt)}</span>
              </label>
            `).join('')}
          </div>
        </div>
      `).join('') + `<button type="button" class="submit-btn btn-blue" id="btn-submit-lesson-quiz">✅ Javoblarni yuborish</button>`;

      const btnSubmit = document.getElementById('btn-submit-lesson-quiz');
      btnSubmit?.addEventListener('click', async () => {
        const answers = {};
        let missingCount = 0;
        questions.forEach((q, idx) => {
          const checked = lessonQuizBodyEl.querySelector(`input[name="lq_${idx}"]:checked`);
          if (checked) {
            answers[String(q.id)] = parseInt(checked.value, 10);
          } else {
            missingCount++;
          }
        });

        if (missingCount > 0) {
          triggerHaptic('warning');
          notify('⚠️ Iltimos, barcha savollarga javob tanlang.');
          return;
        }

        btnSubmit.disabled = true;
        const origLabel = btnSubmit.textContent;
        btnSubmit.textContent = '⏳ Tekshirilmoqda...';

        try {
          const submitRes = await fetch(`/api/courses/${videoId}/quiz/submit`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(tg?.initData ? { 'X-Telegram-Init-Data': tg.initData } : {})
            },
            body: JSON.stringify({
              initData: tg?.initData || '',
              answers
            })
          });

          if (!submitRes.ok) {
            const err = await submitRes.json().catch(() => ({}));
            notify(`⚠️ ${err.message || 'Testni tekshirib bo‘lmadi.'}`);
            btnSubmit.disabled = false;
            btnSubmit.textContent = origLabel;
            return;
          }

          const result = await submitRes.json();
          const passed = !!result.isPassed;
          const scoreLine = result.scoreEarned > 0
            ? `<div style="font-weight:700;">🌟 +${result.scoreEarned} ball hisobingizga qo‘shildi!</div>`
            : '';

          lessonQuizBodyEl.innerHTML = `
            <div class="lesson-quiz-result-card ${passed ? 'is-passed' : 'is-failed'}">
              <div style="font-size:28px;">${passed ? '🎉' : '📚'}</div>
              <div style="font-size:16px;font-weight:800;">
                ${passed ? 'Testdan muvaffaqiyatli o‘tdingiz!' : 'Testdan o‘tish uchun kamida 70% kerak'}
              </div>
              <div style="font-size:14px;font-weight:700;">
                Natija: ${result.correctCount} / ${result.totalQuestions} (${result.percent}%)
              </div>
              ${scoreLine}
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="submit-btn btn-blue" id="btn-retry-lesson-quiz" style="flex:1;">🔄 Qayta yechish</button>
              <button type="button" class="submit-btn btn-emerald" id="btn-done-lesson-quiz" style="flex:1;">✅ Yopish</button>
            </div>
          `;

          triggerHaptic(passed ? 'success' : 'warning');
          if (result.scoreEarned > 0) {
            loadUserProfile();
          }

          document.getElementById('btn-retry-lesson-quiz')?.addEventListener('click', () => openLessonQuizModal());
          document.getElementById('btn-done-lesson-quiz')?.addEventListener('click', closeLessonQuizModal);
        } catch (submitErr) {
          notify('❌ Server bilan bog‘lanishda xatolik.');
          btnSubmit.disabled = false;
          btnSubmit.textContent = origLabel;
        }
      });
    } catch (err) {
      lessonQuizBodyEl.innerHTML = '<div class="empty-state-text">Bu dars uchun test savollari hali qo‘shilmagan.</div>';
    }
  }

  function closeLessonQuizModal() {
    lessonQuizModal?.classList.add('hidden');
  }

  btnCloseLessonQuiz?.addEventListener('click', closeLessonQuizModal);
  lessonQuizBackdrop?.addEventListener('click', closeLessonQuizModal);

  cardLessonQuiz?.addEventListener('click', () => {
    if (!activeCourseVideo) return;
    const unlocked = Boolean(activeCourseVideo.isCompleted || getCourseWatchedPercent() >= 80);
    if (!unlocked) {
      triggerHaptic('warning');
      openLockedModal(
        'Test bloklangan',
        'Ushbu testni yechish uchun avval video darsni kamida 80% ko‘rib chiqing.'
      );
      return;
    }
    triggerHaptic('light');
    openLessonQuizModal();
  });

  function openExternalOrTelegramUrl(url) {
    if (!url) return;
    if (tg?.openTelegramLink && url.includes('t.me')) {
      tg.openTelegramLink(url);
    } else if (tg?.openLink) {
      tg.openLink(url);
    } else {
      window.open(url, '_blank');
    }
  }

  function openLessonHomeworkModal() {
    if (!activeCourseVideo || !lessonHwBodyEl) return;
    const hwText = activeCourseVideo.homeworkText || activeCourseVideo.homeworkDescription || '';
    const hwUrl = activeCourseVideo.homeworkUrl || '';

    let html = hwText
      ? `<div class="lesson-notes-body">${escapeHtml(hwText).replace(/\n/g, '<br>')}</div>`
      : '<div class="empty-state-text">Ushbu dars uchun uy vazifasi hali biriktirilmagan.</div>';

    if (hwUrl) {
      html += `<button type="button" class="submit-btn btn-blue" id="btn-open-hw-link">📤 Uy vazifasini topshirish</button>`;
    }

    lessonHwBodyEl.innerHTML = html;
    lessonHomeworkModal?.classList.remove('hidden');

    if (hwUrl) {
      document.getElementById('btn-open-hw-link')?.addEventListener('click', () => {
        openExternalOrTelegramUrl(hwUrl);
      });
    }
  }

  function closeLessonHomeworkModal() {
    lessonHomeworkModal?.classList.add('hidden');
  }

  btnCloseLessonHw?.addEventListener('click', closeLessonHomeworkModal);
  lessonHomeworkBackdrop?.addEventListener('click', closeLessonHomeworkModal);

  cardLessonHomework?.addEventListener('click', () => {
    if (!activeCourseVideo) return;
    const unlocked = Boolean(activeCourseVideo.isCompleted || getCourseWatchedPercent() >= 80);
    if (!unlocked) {
      triggerHaptic('warning');
      openLockedModal(
        'Uy vazifasi bloklangan',
        'Uy vazifasini ko‘rish va topshirish uchun avval video darsni kamida 80% ko‘rib chiqing.'
      );
      return;
    }
    triggerHaptic('light');
    openLessonHomeworkModal();
  });

  btnLessonMentor?.addEventListener('click', () => {
    triggerHaptic('light');
    const url = activeCourseVideo?.mentorUrl || '';
    if (url) {
      openExternalOrTelegramUrl(url);
    } else {
      notify('💬 Ushbu dars uchun mentor havolasi kiritilmagan.');
    }
  });

  btnCourseMute?.addEventListener('click', () => {
    if (!courseVideoEl) return;
    triggerHaptic('light');
    courseVideoEl.muted = !courseVideoEl.muted;
    if (courseMuteIconEl) {
      courseMuteIconEl.textContent = courseVideoEl.muted ? '🔇' : '🔊';
    }
  });

  function parseBitmapToArray(bitmapStr) {
    const arr = Array(100).fill(0);
    if (!bitmapStr) return arr;
    for (let i = 0; i < 100 && i < bitmapStr.length; i++) {
      if (bitmapStr[i] === '1') arr[i] = 1;
    }
    return arr;
  }

  function getCourseWatchedPercent() {
    return courseBitmapArr.reduce((acc, v) => acc + v, 0);
  }

  function renderCourseSegmentStrip() {
    const pct = getCourseWatchedPercent();
    if (courseWatchPctEl) courseWatchPctEl.textContent = `${pct}% / 80% kerak`;
    syncLessonTaskLocks();
    if (!courseSegmentStripEl) return;

    let html = '';
    for (let i = 0; i < 100; i += 2) {
      const watched = courseBitmapArr[i] === 1 || courseBitmapArr[i + 1] === 1;
      html += `<div class="course-segment-cell ${watched ? 'is-watched' : ''}"></div>`;
    }
    courseSegmentStripEl.innerHTML = html;
  }

  function destroyCoursePlayerMedia() {
    if (courseHlsInstance) {
      courseHlsInstance.destroy();
      courseHlsInstance = null;
    }
    if (courseVideoEl) {
      courseVideoEl.pause();
      courseVideoEl.removeAttribute('src');
      courseVideoEl.load();
    }
  }

  function openCoursePlayer(video) {
    if (!courseVideoEl || !video.videoUrl) return;
    triggerHaptic('medium');

    activeCourseVideo = video;
    courseBitmapArr = parseBitmapToArray(video.watchedBitmap);
    pendingCourseSegments.clear();
    lastCoursePlayTime = 0;
    lastCourseFlushTs = Date.now();
    isScrubbingCourse = false;

    if (coursePlayerTitleEl) coursePlayerTitleEl.textContent = video.title;
    if (coursePlayerSubtitleEl) coursePlayerSubtitleEl.textContent = `${video.level} • ${video.orderIndex}-dars`;
    if (courseCurTimeEl) courseCurTimeEl.textContent = '00:00';
    if (courseDurTimeEl) courseDurTimeEl.textContent = '00:00';
    if (courseScrubberEl) courseScrubberEl.value = '0';
    if (courseMuteIconEl) courseMuteIconEl.textContent = courseVideoEl.muted ? '🔇' : '🔊';
    syncPlayButtonsUi(false);
    courseUnlockBannerEl?.classList.add('hidden');
    courseVideoLoadingEl?.classList.remove('hidden');

    renderCourseSegmentStrip();
    renderLessonNotes(video);
    syncLessonTaskLocks();
    loadLessonComments(video.id);
    coursePlayerModal?.classList.remove('hidden');

    destroyCoursePlayerMedia();
    const fullUrl = getCourseVideoUrl(video.videoUrl);
    const isHls = video.videoFormat === 'hls' || fullUrl.toLowerCase().includes('.m3u8');

    if (isHls && window.Hls && window.Hls.isSupported()) {
      courseHlsInstance = new window.Hls({ enableWorker: true });
      courseHlsInstance.loadSource(fullUrl);
      courseHlsInstance.attachMedia(courseVideoEl);
      courseHlsInstance.on(window.Hls.Events.MANIFEST_PARSED, () => {
        courseVideoLoadingEl?.classList.add('hidden');
        courseVideoEl.currentTime = 0;
        courseVideoEl.playbackRate = coursePlaybackRate;
      });
      courseHlsInstance.on(window.Hls.Events.ERROR, (_, data) => {
        if (data?.fatal) {
          courseVideoLoadingEl?.classList.add('hidden');
          notify('⚠️ Video oqimini yuklashda xatolik yuz berdi.');
        }
      });
    } else {
      courseVideoEl.src = fullUrl;
      courseVideoEl.load();
    }
  }

  async function closeCoursePlayer() {
    triggerHaptic('light');
    exitCourseFullscreen();
    closeCommentsModal();
    closeLessonQuizModal();
    closeLessonHomeworkModal();
    closeLockedModal();
    courseVideoEl?.pause();
    await flushCourseProgress(true);
    destroyCoursePlayerMedia();
    activeCourseVideo = null;
    coursePlayerModal?.classList.add('hidden');
    loadCourses();
  }

  btnCloseCoursePlayer?.addEventListener('click', closeCoursePlayer);
  coursePlayerBackdrop?.addEventListener('click', closeCoursePlayer);

  // Fullscreen & Overlay elementlari
  const courseFsOverlay = document.getElementById('course-fs-overlay');
  const courseFsTopEl = document.getElementById('course-fs-top');
  const courseFsTitleEl = document.getElementById('course-fs-title');
  const btnFsExit = document.getElementById('btn-fs-exit');
  const btnFsRotate = document.getElementById('btn-fs-rotate');
  const btnFsBack10 = document.getElementById('btn-fs-back10');
  const btnFsPlay = document.getElementById('btn-fs-play');
  const btnFsFwd10 = document.getElementById('btn-fs-fwd10');
  const courseFsCurTimeEl = document.getElementById('course-fs-cur-time');
  const courseFsDurTimeEl = document.getElementById('course-fs-dur-time');
  const courseFsScrubberEl = document.getElementById('course-fs-scrubber');
  const btnFsSpeed = document.getElementById('btn-fs-speed');

  const courseSpeedList = [0.75, 1, 1.25, 1.5, 2];
  let isCourseFullscreen = false;
  let isCourseRotated = false;
  let courseFsHideTimer = null;

  function isMobileClient() {
    const p = tg?.platform;
    return p === 'android' || p === 'ios' || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  }

  function syncPlayButtonsUi(isPlaying) {
    const iconHtml = isPlaying ? SVG_PAUSE_ICON : SVG_PLAY_ICON;
    if (btnCoursePlay) btnCoursePlay.innerHTML = iconHtml;
    if (btnFsPlay) btnFsPlay.innerHTML = iconHtml;
  }

  function syncTimeDisplays(curSeconds, durSeconds) {
    const curText = formatQuizTime(curSeconds);
    if (courseCurTimeEl) courseCurTimeEl.textContent = curText;
    if (courseFsCurTimeEl) courseFsCurTimeEl.textContent = curText;

    if (durSeconds > 0 && !isNaN(durSeconds)) {
      const ratioVal = String(Math.round((curSeconds / durSeconds) * 1000));
      if (courseScrubberEl) courseScrubberEl.value = ratioVal;
      if (courseFsScrubberEl) courseFsScrubberEl.value = ratioVal;
    }
  }

  function setCourseSpeed(spd) {
    coursePlaybackRate = spd;
    courseSpeedOptions.forEach(opt => opt.classList.toggle('active', parseFloat(opt.getAttribute('data-speed') || '1') === spd));
    if (btnCourseSpeedToggle) btnCourseSpeedToggle.textContent = `${spd}x`;
    if (btnFsSpeed) btnFsSpeed.textContent = `${spd}x`;
    if (courseVideoEl) courseVideoEl.playbackRate = spd;
  }

  function closeCourseSpeedMenu() {
    courseSpeedMenu?.classList.add('hidden');
  }

  function clearCourseFsHideTimer() {
    if (courseFsHideTimer) {
      clearTimeout(courseFsHideTimer);
      courseFsHideTimer = null;
    }
  }

  function scheduleCourseFsAutoHide() {
    clearCourseFsHideTimer();
    if (!isCourseFullscreen || !courseVideoEl || courseVideoEl.paused) return;
    courseFsHideTimer = setTimeout(() => {
      if (isCourseFullscreen && courseVideoEl && !courseVideoEl.paused) {
        courseVideoWrap?.classList.remove('controls-visible');
      }
    }, 3000);
  }

  function showCourseFsControls(autoHide = true) {
    if (!isCourseFullscreen) return;
    courseVideoWrap?.classList.add('controls-visible');
    if (autoHide) {
      scheduleCourseFsAutoHide();
    } else {
      clearCourseFsHideTimer();
    }
  }

  function toggleCourseFsControls() {
    if (!isCourseFullscreen || !courseVideoWrap) return;
    if (courseVideoWrap.classList.contains('controls-visible')) {
      clearCourseFsHideTimer();
      courseVideoWrap.classList.remove('controls-visible');
    } else {
      showCourseFsControls(true);
    }
  }

  function enterCourseFullscreen() {
    if (!courseVideoEl || !courseVideoWrap || isCourseFullscreen) return;
    isCourseFullscreen = true;
    isCourseRotated = isMobileClient() && window.innerHeight > window.innerWidth;
    closeCourseSpeedMenu();

    coursePlayerModal?.classList.add('is-course-fullscreen');
    courseVideoWrap.classList.add('is-fullscreen');
    courseVideoWrap.classList.toggle('is-rotated', isCourseRotated);
    courseFsOverlay?.classList.remove('hidden');

    if (courseFsTitleEl && activeCourseVideo) {
      courseFsTitleEl.textContent = `${activeCourseVideo.orderIndex}. ${activeCourseVideo.title}`;
    }
    if (courseFsDurTimeEl && !isNaN(courseVideoEl.duration)) {
      courseFsDurTimeEl.textContent = formatQuizTime(courseVideoEl.duration);
    }
    syncPlayButtonsUi(!courseVideoEl.paused);
    syncTimeDisplays(courseVideoEl.currentTime || 0, courseVideoEl.duration || 0);
    setCourseSpeed(coursePlaybackRate);
    showCourseFsControls(true);

    const hasTgBackBtn = Boolean(tg?.BackButton?.show && tg?.initData);
    btnFsExit?.classList.toggle('hidden', hasTgBackBtn);
    courseFsTopEl?.classList.toggle('has-tg-back', hasTgBackBtn);

    try {
      if (tg?.isVersionAtLeast?.('8.0') && tg?.requestFullscreen) {
        tg.requestFullscreen();
      } else {
        tg?.expand?.();
      }
      if (hasTgBackBtn) {
        tg.BackButton.show();
      }
    } catch (e) {}

    if (!isMobileClient() && courseVideoWrap.requestFullscreen) {
      courseVideoWrap.requestFullscreen().catch(() => {});
    }
  }

  function exitCourseFullscreen() {
    if (!isCourseFullscreen) return;
    isCourseFullscreen = false;
    isCourseRotated = false;
    clearCourseFsHideTimer();

    coursePlayerModal?.classList.remove('is-course-fullscreen');
    courseVideoWrap?.classList.remove('is-fullscreen', 'is-rotated', 'controls-visible');
    courseFsOverlay?.classList.add('hidden');
    courseFsTopEl?.classList.remove('has-tg-back');
    btnFsExit?.classList.remove('hidden');

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    try {
      if (tg?.isFullscreen && tg?.exitFullscreen) {
        tg.exitFullscreen();
      }
      tg?.BackButton?.hide?.();
    } catch (e) {}
  }

  tg?.BackButton?.onClick?.(() => {
    if (isCourseFullscreen) {
      exitCourseFullscreen();
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isCourseFullscreen && !isMobileClient()) {
      exitCourseFullscreen();
    }
  });

  window.addEventListener('resize', () => {
    if (isCourseFullscreen && isMobileClient() && window.innerWidth > window.innerHeight && isCourseRotated) {
      isCourseRotated = false;
      courseVideoWrap?.classList.remove('is-rotated');
    }
  });

  // Pleyer hodisalari
  courseVideoEl?.addEventListener('loadedmetadata', () => {
    courseVideoLoadingEl?.classList.add('hidden');
    courseVideoEl.currentTime = 0;
    courseVideoEl.playbackRate = coursePlaybackRate;
    if (!isNaN(courseVideoEl.duration)) {
      const durText = formatQuizTime(courseVideoEl.duration);
      if (courseDurTimeEl) courseDurTimeEl.textContent = durText;
      if (courseFsDurTimeEl) courseFsDurTimeEl.textContent = durText;
    }
  });

  courseVideoEl?.addEventListener('waiting', () => {
    courseVideoLoadingEl?.classList.remove('hidden');
  });

  courseVideoEl?.addEventListener('canplay', () => {
    courseVideoLoadingEl?.classList.add('hidden');
  });

  courseVideoEl?.addEventListener('play', () => {
    courseVideoEl.playbackRate = coursePlaybackRate;
    lastCoursePlayTime = courseVideoEl.currentTime || 0;
    syncPlayButtonsUi(true);
    scheduleCourseFsAutoHide();
  });

  courseVideoEl?.addEventListener('pause', () => {
    syncPlayButtonsUi(false);
    showCourseFsControls(false);
    flushCourseProgress(true);
  });

  courseVideoEl?.addEventListener('ended', () => {
    syncPlayButtonsUi(false);
    showCourseFsControls(false);
    flushCourseProgress(true);
  });

  courseVideoEl?.addEventListener('timeupdate', () => {
    if (!courseVideoEl || isNaN(courseVideoEl.duration) || courseVideoEl.duration <= 0) return;

    const cur = courseVideoEl.currentTime;
    const dur = courseVideoEl.duration;

    if (!isScrubbingCourse) {
      syncTimeDisplays(cur, dur);
    }

    if (!courseVideoEl.paused && !courseVideoEl.seeking && !courseVideoEl.ended) {
      const delta = cur - lastCoursePlayTime;
      const currentSeg = Math.min(99, Math.max(0, Math.floor((cur / dur) * 100)));
      const maxContinuousStep = Math.max(2.5, 2.0 * coursePlaybackRate);

      let newlyMarked = false;
      if (delta >= 0 && delta <= maxContinuousStep) {
        const startSeg = Math.min(99, Math.max(0, Math.floor((lastCoursePlayTime / dur) * 100)));
        for (let s = startSeg; s <= currentSeg; s++) {
          if (courseBitmapArr[s] === 0) {
            courseBitmapArr[s] = 1;
            pendingCourseSegments.add(s);
            newlyMarked = true;
          }
        }
      } else if (courseBitmapArr[currentSeg] === 0) {
        courseBitmapArr[currentSeg] = 1;
        pendingCourseSegments.add(currentSeg);
        newlyMarked = true;
      }

      lastCoursePlayTime = cur;

      if (newlyMarked) {
        renderCourseSegmentStrip();
        const nowPct = getCourseWatchedPercent();
        const crossedThreshold = nowPct >= 80 && activeCourseVideo && !activeCourseVideo.isCompleted;
        const intervalElapsed = Date.now() - lastCourseFlushTs >= 10000;
        if (crossedThreshold || intervalElapsed) {
          flushCourseProgress(crossedThreshold);
        }
      }
    }
  });

  function toggleCoursePlay() {
    if (!courseVideoEl) return;
    triggerHaptic('light');
    if (courseVideoEl.paused) {
      courseVideoEl.play().catch(err => console.warn('Video ijro xatosi:', err));
    } else {
      courseVideoEl.pause();
    }
  }

  btnCoursePlay?.addEventListener('click', toggleCoursePlay);

  function seekCourseBy(deltaSeconds) {
    if (!courseVideoEl || isNaN(courseVideoEl.duration) || courseVideoEl.duration <= 0) return;
    const nextTime = Math.min(courseVideoEl.duration, Math.max(0, courseVideoEl.currentTime + deltaSeconds));
    courseVideoEl.currentTime = nextTime;
    lastCoursePlayTime = nextTime;
    syncTimeDisplays(nextTime, courseVideoEl.duration);
  }

  btnCourseBack10?.addEventListener('click', () => {
    triggerHaptic('light');
    seekCourseBy(-10);
  });

  btnCourseFwd10?.addEventListener('click', () => {
    triggerHaptic('light');
    seekCourseBy(10);
  });

  function bindScrubberEvents(scrubberEl) {
    scrubberEl?.addEventListener('input', () => {
      if (!courseVideoEl || isNaN(courseVideoEl.duration) || courseVideoEl.duration <= 0) return;
      isScrubbingCourse = true;
      clearCourseFsHideTimer();
      const targetTime = (Number(scrubberEl.value) / 1000) * courseVideoEl.duration;
      syncTimeDisplays(targetTime, courseVideoEl.duration);
    });

    scrubberEl?.addEventListener('change', () => {
      if (!courseVideoEl || isNaN(courseVideoEl.duration) || courseVideoEl.duration <= 0) {
        isScrubbingCourse = false;
        return;
      }
      const targetTime = (Number(scrubberEl.value) / 1000) * courseVideoEl.duration;
      courseVideoEl.currentTime = targetTime;
      lastCoursePlayTime = targetTime;
      isScrubbingCourse = false;
      scheduleCourseFsAutoHide();
    });
  }

  bindScrubberEvents(courseScrubberEl);
  bindScrubberEvents(courseFsScrubberEl);

  btnCourseSpeedToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerHaptic('light');
    courseSpeedMenu?.classList.toggle('hidden');
  });

  courseSpeedOptions.forEach(opt => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      const spd = parseFloat(opt.getAttribute('data-speed') || '1');
      setCourseSpeed(spd);
      closeCourseSpeedMenu();
      triggerHaptic('light');
    });
  });

  document.addEventListener('click', (e) => {
    if (courseSpeedMenu && !courseSpeedMenu.classList.contains('hidden')) {
      if (!courseSpeedPicker?.contains(e.target)) {
        closeCourseSpeedMenu();
      }
    }
  });

  btnCourseFullscreen?.addEventListener('click', () => {
    triggerHaptic('light');
    if (isCourseFullscreen) {
      exitCourseFullscreen();
    } else {
      enterCourseFullscreen();
    }
  });

  // Fullscreen ekran ustiga bosish: tugmalarni ko'rsatish / yashirish
  courseVideoWrap?.addEventListener('click', (e) => {
    if (!isCourseFullscreen) return;
    if (e.target.closest('#course-fs-overlay button, #course-fs-overlay input')) {
      scheduleCourseFsAutoHide();
      return;
    }
    toggleCourseFsControls();
  });

  btnFsExit?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerHaptic('light');
    exitCourseFullscreen();
  });

  btnFsRotate?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerHaptic('light');
    isCourseRotated = !isCourseRotated;
    courseVideoWrap?.classList.toggle('is-rotated', isCourseRotated);
    scheduleCourseFsAutoHide();
  });

  btnFsPlay?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCoursePlay();
  });

  btnFsBack10?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerHaptic('light');
    seekCourseBy(-10);
    scheduleCourseFsAutoHide();
  });

  btnFsFwd10?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerHaptic('light');
    seekCourseBy(10);
    scheduleCourseFsAutoHide();
  });

  btnFsSpeed?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerHaptic('light');
    const nextIdx = (courseSpeedList.indexOf(coursePlaybackRate) + 1) % courseSpeedList.length;
    setCourseSpeed(courseSpeedList[nextIdx]);
    scheduleCourseFsAutoHide();
  });

  let pendingFlushAfterSync = false;

  async function flushCourseProgress(force = false) {
    if (!activeCourseVideo || !tg?.initData) return;
    if (pendingCourseSegments.size === 0) return;
    if (isSyncingCourseProgress) {
      if (force) pendingFlushAfterSync = true;
      return;
    }

    const segmentsToSend = Array.from(pendingCourseSegments);
    pendingCourseSegments.clear();
    isSyncingCourseProgress = true;
    lastCourseFlushTs = Date.now();

    try {
      const res = await fetch('/api/courses/progress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': tg.initData
        },
        body: JSON.stringify({
          initData: tg.initData,
          videoId: activeCourseVideo.id,
          watchedSegments: segmentsToSend
        })
      });

      if (!res.ok) {
        segmentsToSend.forEach(s => pendingCourseSegments.add(s));
        return;
      }

      const data = await res.json();
      if (activeCourseVideo && activeCourseVideo.id === data.videoId) {
        const wasCompleted = activeCourseVideo.isCompleted;
        activeCourseVideo.watchedPercent = data.watchedPercent;
        activeCourseVideo.watchedBitmap = data.watchedBitmap;
        activeCourseVideo.isCompleted = data.isCompleted;
        courseBitmapArr = parseBitmapToArray(data.watchedBitmap);
        renderCourseSegmentStrip();

        if (data.userStats) {
          const statScore = document.getElementById('stat-score');
          const statLevel = document.getElementById('stat-level');
          const statStreak = document.getElementById('stat-streak');
          if (statScore) statScore.textContent = data.userStats.score;
          if (statLevel) statLevel.textContent = data.userStats.level;
          if (statStreak) statStreak.textContent = `${data.userStats.streakDays || 1}-kunlik seriya`;
        }

        if (data.isCompleted && !wasCompleted) {
          triggerHaptic('success');
          if (courseUnlockTextEl) {
            const rewardPart = data.scoreEarned > 0 ? `+${data.scoreEarned} ball qo‘shildi` : 'Dars tugallandi';
            courseUnlockTextEl.textContent = data.nextVideoUnlocked
              ? `🎉 Dars 80%+ ko‘rildi! ${rewardPart} va keyingi dars ochildi.`
              : `🎉 Tabriklaymiz! Darajadagi ushbu dars tugallandi (${rewardPart}).`;
          }
          if (btnCourseNextLesson) {
            btnCourseNextLesson.classList.toggle('hidden', !data.nextVideoId);
            btnCourseNextLesson.setAttribute('data-next-id', data.nextVideoId || '');
          }
          courseUnlockBannerEl?.classList.remove('hidden');
          syncLessonTaskLocks();
          loadCourses();
          syncHomeCurrentCourse(currentCourseLevel);
        }
      }
    } catch (err) {
      segmentsToSend.forEach(s => pendingCourseSegments.add(s));
      console.warn('Kurs progressini saqlashda xatolik:', err);
    } finally {
      isSyncingCourseProgress = false;
      if (pendingFlushAfterSync && pendingCourseSegments.size > 0) {
        pendingFlushAfterSync = false;
        flushCourseProgress(true);
      }
    }
  }

  btnCourseNextLesson?.addEventListener('click', async () => {
    const nextId = parseInt(btnCourseNextLesson.getAttribute('data-next-id'), 10);
    if (!nextId) return;
    courseVideoEl?.pause();
    await flushCourseProgress(true);
    await loadCourses();
    const nextVideo = loadedCourseVideos.find(v => v.id === nextId);
    if (nextVideo && nextVideo.isUnlocked) {
      openCoursePlayer(nextVideo);
    } else {
      closeCoursePlayer();
    }
  });

  // ==========================================
  // ADMIN PANEL: KURSLARNI BOSHQARISH & SINXRONLASH
  // ==========================================
  let allAdminCourses = [];
  let currentAdminCourseFilter = 'ALL';
  let editingCourseId = null;

  const btnSyncCourses = document.getElementById('btn-sync-courses');
  const adminCourseEditCard = document.getElementById('admin-course-edit-card');
  const btnCancelEditCourse = document.getElementById('btn-cancel-edit-course');
  const btnSaveCourse = document.getElementById('btn-save-course');
  const adminCoursesListEl = document.getElementById('admin-courses-list');
  const adminCoursesCountEl = document.getElementById('admin-courses-count');
  const adminCourseFilterBtns = document.querySelectorAll('.btn-admin-course-filter');

  adminCourseFilterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      currentAdminCourseFilter = btn.getAttribute('data-level') || 'ALL';
      adminCourseFilterBtns.forEach(b => b.classList.toggle('active', b === btn));
      renderAdminCoursesList();
    });
  });

  async function loadAdminCourses() {
    if (!adminCoursesListEl) return;
    adminCoursesListEl.innerHTML = '<div class="empty-state-text">⏳ Yuklanmoqda...</div>';

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch('/api/courses/admin', { headers });
      if (!res.ok) throw new Error('Yuklab bo‘lmadi');
      allAdminCourses = await res.json();
      renderAdminCoursesList();
    } catch (err) {
      adminCoursesListEl.innerHTML = '<div class="empty-state-text">❌ Video darslarni yuklab bo‘lmadi.</div>';
    }
  }

  function renderAdminCoursesList() {
    if (!adminCoursesListEl) return;
    const filtered = allAdminCourses.filter(c =>
      currentAdminCourseFilter === 'ALL' || (c.level && c.level.toUpperCase() === currentAdminCourseFilter)
    );

    if (adminCoursesCountEl) adminCoursesCountEl.textContent = `${filtered.length} ta`;
    if (filtered.length === 0) {
      adminCoursesListEl.innerHTML = '<div class="empty-state-text">Video darslar topilmadi. Avval papkani sinxronlang.</div>';
      return;
    }

    adminCoursesListEl.innerHTML = filtered.map(c => `
      <div class="crud-item">
        <div class="crud-item-info" style="min-width:0; padding-right:8px;">
          <strong>${escapeHtml(c.orderIndex)}. ${escapeHtml(c.title)}</strong>
          <small>${escapeHtml(c.level)} • ${escapeHtml((c.videoFormat || 'mp4').toUpperCase())} • ${c.isActive ? '🟢 Faol' : '⚪ Nofaol'}</small>
        </div>
        <div class="crud-actions">
          <button type="button" class="action-btn-sm btn-quiz-course" data-id="${c.id}" title="Dars testi savollari" style="background:rgba(124,58,237,0.16); color:var(--accent-purple);">📝</button>
          <button type="button" class="action-btn-sm btn-edit-course" data-id="${c.id}" title="Darsni tahrirlash" style="background:rgba(46,166,255,0.18); color:var(--link-color);">✏️</button>
          <button type="button" class="action-btn-sm btn-del-course" data-id="${c.id}" title="O‘chirish">🗑</button>
        </div>
      </div>
    `).join('');

    adminCoursesListEl.querySelectorAll('.btn-quiz-course').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-id'), 10);
        const item = allAdminCourses.find(x => x.id === id);
        if (item) openAdminQuizModal(item);
      });
    });

    adminCoursesListEl.querySelectorAll('.btn-edit-course').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-id'), 10);
        const item = allAdminCourses.find(x => x.id === id);
        if (!item) return;
        editingCourseId = id;
        document.getElementById('inp-course-title').value = item.title || '';
        document.getElementById('inp-course-level').value = item.level || 'A1';
        document.getElementById('inp-course-order').value = item.orderIndex || 1;
        document.getElementById('inp-course-active').checked = !!item.isActive;
        const notesEl = document.getElementById('inp-course-notes');
        const rememberEl = document.getElementById('inp-course-remember');
        const hwTextEl = document.getElementById('inp-course-homework-text');
        const hwUrlEl = document.getElementById('inp-course-homework-url');
        const mentorUrlEl = document.getElementById('inp-course-mentor-url');
        if (notesEl) notesEl.value = item.notes || '';
        if (rememberEl) rememberEl.value = item.rememberRules || '';
        if (hwTextEl) hwTextEl.value = item.homeworkText || '';
        if (hwUrlEl) hwUrlEl.value = item.homeworkUrl || '';
        if (mentorUrlEl) mentorUrlEl.value = item.mentorUrl || '';
        adminCourseEditCard?.classList.remove('hidden');
        adminCourseEditCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    adminCoursesListEl.querySelectorAll('.btn-del-course').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.getAttribute('data-id'), 10);
        if (!confirm('Haqiqatan ham ushbu video darsni bazadan o‘chirmoqchimisiz?')) return;
        triggerHaptic('heavy');

        const headers = {};
        if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

        try {
          const res = await fetch(`/api/courses/${id}`, { method: 'DELETE', headers });
          if (res.ok) {
            notify('🗑 Video dars o‘chirildi.');
            if (editingCourseId === id) cancelEditCourse();
            loadAdminCourses();
          } else {
            notify('⚠️ O‘chirib bo‘lmadi.');
          }
        } catch (err) {
          notify('❌ Server bilan bog‘lanishda xatolik.');
        }
      });
    });
  }

  function cancelEditCourse() {
    editingCourseId = null;
    adminCourseEditCard?.classList.add('hidden');
  }

  btnCancelEditCourse?.addEventListener('click', cancelEditCourse);

  btnSaveCourse?.addEventListener('click', async () => {
    if (!editingCourseId) return;
    const title = document.getElementById('inp-course-title')?.value.trim();
    const level = document.getElementById('inp-course-level')?.value || 'A1';
    const orderIndex = parseInt(document.getElementById('inp-course-order')?.value || '1', 10);
    const isActive = !!document.getElementById('inp-course-active')?.checked;
    const notes = document.getElementById('inp-course-notes')?.value.trim() ?? '';
    const rememberRules = document.getElementById('inp-course-remember')?.value.trim() ?? '';
    const homeworkText = document.getElementById('inp-course-homework-text')?.value.trim() ?? '';
    const homeworkUrl = document.getElementById('inp-course-homework-url')?.value.trim() ?? '';
    const mentorUrl = document.getElementById('inp-course-mentor-url')?.value.trim() ?? '';

    if (!title) {
      notify('⚠️ Dars nomini kiriting.');
      return;
    }

    const headers = { 'Content-Type': 'application/json' };
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch(`/api/courses/${editingCourseId}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          level,
          title,
          orderIndex,
          isActive,
          notes,
          rememberRules,
          homeworkText,
          homeworkUrl,
          mentorUrl
        })
      });
      if (res.ok) {
        notify('✅ Video dars yangilandi.');
        cancelEditCourse();
        loadAdminCourses();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(`⚠️ Xatolik: ${err.message || 'Saqlab bo‘lmadi'}`);
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik.');
    }
  });

  // ==========================================
  // ADMIN PANEL: DARS TESTI SAVOLLARINI BOSHQARISH
  // ==========================================
  let activeAdminQuizVideoId = null;

  const adminCourseQuizModal = document.getElementById('admin-course-quiz-modal');
  const adminQuizBackdrop = document.getElementById('admin-quiz-backdrop');
  const btnCloseAdminQuiz = document.getElementById('btn-close-admin-quiz');
  const adminQuizVideoTitleEl = document.getElementById('admin-quiz-video-title');
  const adminQuizListEl = document.getElementById('admin-quiz-list');
  const adminQuizCountEl = document.getElementById('admin-quiz-count');
  const inpAdminQuizQuestion = document.getElementById('inp-admin-quiz-question');
  const inpAdminQuizOptA = document.getElementById('inp-admin-quiz-opt-a');
  const inpAdminQuizOptB = document.getElementById('inp-admin-quiz-opt-b');
  const inpAdminQuizOptC = document.getElementById('inp-admin-quiz-opt-c');
  const inpAdminQuizOptD = document.getElementById('inp-admin-quiz-opt-d');
  const selAdminQuizCorrect = document.getElementById('sel-admin-quiz-correct');
  const inpAdminQuizOrder = document.getElementById('inp-admin-quiz-order');
  const btnAddAdminQuiz = document.getElementById('btn-add-admin-quiz');

  function resetAdminQuizForm(nextOrder = 1) {
    if (inpAdminQuizQuestion) inpAdminQuizQuestion.value = '';
    if (inpAdminQuizOptA) inpAdminQuizOptA.value = '';
    if (inpAdminQuizOptB) inpAdminQuizOptB.value = '';
    if (inpAdminQuizOptC) inpAdminQuizOptC.value = '';
    if (inpAdminQuizOptD) inpAdminQuizOptD.value = '';
    if (selAdminQuizCorrect) selAdminQuizCorrect.value = '0';
    if (inpAdminQuizOrder) inpAdminQuizOrder.value = String(nextOrder);
  }

  function closeAdminQuizModal() {
    adminCourseQuizModal?.classList.add('hidden');
    activeAdminQuizVideoId = null;
  }

  btnCloseAdminQuiz?.addEventListener('click', closeAdminQuizModal);
  adminQuizBackdrop?.addEventListener('click', closeAdminQuizModal);

  function openAdminQuizModal(video) {
    activeAdminQuizVideoId = video.id;
    if (adminQuizVideoTitleEl) {
      adminQuizVideoTitleEl.textContent = `${video.orderIndex}. ${video.title} • ${video.level}`;
    }
    resetAdminQuizForm(1);
    adminCourseQuizModal?.classList.remove('hidden');
    loadAdminQuizQuestions(video.id);
  }

  async function loadAdminQuizQuestions(videoId) {
    if (!adminQuizListEl) return;
    adminQuizListEl.innerHTML = '<div class="empty-state-text">⏳ Savollar yuklanmoqda...</div>';

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch(`/api/courses/${videoId}/quiz/admin`, { headers });
      if (!res.ok) {
        adminQuizListEl.innerHTML = '<div class="empty-state-text">❌ Test savollarini yuklab bo‘lmadi.</div>';
        return;
      }

      const items = await res.json();
      const list = Array.isArray(items) ? items : [];
      if (adminQuizCountEl) adminQuizCountEl.textContent = `${list.length} ta`;
      if (inpAdminQuizOrder) inpAdminQuizOrder.value = String(list.length + 1);

      if (list.length === 0) {
        adminQuizListEl.innerHTML = '<div class="empty-state-text">Hozircha bu dars uchun test savoli qo‘shilmagan.</div>';
        return;
      }

      const labels = ['A', 'B', 'C', 'D'];
      adminQuizListEl.innerHTML = list.map((q, idx) => {
        const opts = [q.optionA, q.optionB, q.optionC, q.optionD];
        const optsHtml = opts
          .map((val, optIdx) => {
            if (!val) return '';
            const isCorrect = q.correctOption === optIdx;
            return `<div class="admin-quiz-opt-line ${isCorrect ? 'is-correct' : ''}">${isCorrect ? '✅' : '•'} ${labels[optIdx]}: ${escapeHtml(val)}</div>`;
          })
          .filter(Boolean)
          .join('');

        return `
          <div class="admin-quiz-item">
            <div class="admin-quiz-item-info">
              <div class="admin-quiz-item-title">${q.orderIndex || idx + 1}. ${escapeHtml(q.question)}</div>
              <div class="admin-quiz-options-grid">${optsHtml}</div>
            </div>
            <div class="crud-actions">
              <button type="button" class="action-btn-sm btn-del-admin-quiz" data-id="${q.id}" title="O‘chirish">🗑</button>
            </div>
          </div>
        `;
      }).join('');

      adminQuizListEl.querySelectorAll('.btn-del-admin-quiz').forEach(btn => {
        btn.addEventListener('click', async () => {
          const qId = parseInt(btn.getAttribute('data-id'), 10);
          if (!confirm('Haqiqatan ham ushbu test savolini o‘chirmoqchimisiz?')) return;
          triggerHaptic('heavy');

          const delHeaders = {};
          if (tg?.initData) delHeaders['X-Telegram-Init-Data'] = tg.initData;

          try {
            const delRes = await fetch(`/api/courses/quiz/questions/${qId}`, {
              method: 'DELETE',
              headers: delHeaders
            });
            if (delRes.ok) {
              notify('🗑 Test savoli o‘chirildi.');
              loadAdminQuizQuestions(videoId);
            } else {
              notify('⚠️ Savolni o‘chirib bo‘lmadi.');
            }
          } catch (delErr) {
            notify('❌ Server bilan bog‘lanishda xatolik.');
          }
        });
      });
    } catch (err) {
      adminQuizListEl.innerHTML = '<div class="empty-state-text">❌ Server bilan bog‘lanishda xatolik.</div>';
    }
  }

  btnAddAdminQuiz?.addEventListener('click', async () => {
    if (!activeAdminQuizVideoId) return;
    const question = inpAdminQuizQuestion?.value.trim() || '';
    const optionA = inpAdminQuizOptA?.value.trim() || '';
    const optionB = inpAdminQuizOptB?.value.trim() || '';
    const optionC = inpAdminQuizOptC?.value.trim() || null;
    const optionD = inpAdminQuizOptD?.value.trim() || null;
    const correctOption = parseInt(selAdminQuizCorrect?.value || '0', 10);
    const orderIndex = parseInt(inpAdminQuizOrder?.value || '1', 10);

    if (!question || !optionA || !optionB) {
      notify('⚠️ Savol matni va kamida A, B variantlarni kiriting.');
      return;
    }
    if (correctOption === 2 && !optionC) {
      notify('⚠️ To‘g‘ri javob C tanlangan, lekin Variant C bo‘sh.');
      return;
    }
    if (correctOption === 3 && !optionD) {
      notify('⚠️ To‘g‘ri javob D tanlangan, lekin Variant D bo‘sh.');
      return;
    }

    btnAddAdminQuiz.disabled = true;
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

      const res = await fetch(`/api/courses/${activeAdminQuizVideoId}/quiz/questions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          initData: tg?.initData || '',
          question,
          optionA,
          optionB,
          optionC,
          optionD,
          correctOption,
          orderIndex: orderIndex > 0 ? orderIndex : 1
        })
      });

      if (res.ok) {
        notify('✅ Test savoli qo‘shildi.');
        triggerHaptic('success');
        resetAdminQuizForm((orderIndex > 0 ? orderIndex : 1) + 1);
        loadAdminQuizQuestions(activeAdminQuizVideoId);
      } else {
        const err = await res.json().catch(() => ({}));
        notify(`⚠️ Xatolik: ${err.message || 'Saqlab bo‘lmadi'}`);
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik.');
    } finally {
      btnAddAdminQuiz.disabled = false;
    }
  });

  btnSyncCourses?.addEventListener('click', async () => {
    const origText = btnSyncCourses.innerHTML;
    btnSyncCourses.disabled = true;
    btnSyncCourses.innerHTML = '⏳';

    const headers = {};
    if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;

    try {
      const res = await fetch('/api/courses/sync', { method: 'POST', headers });
      if (res.ok) {
        const data = await res.json();
        notify(`✅ Sinxronlandi: +${data.addedCount} yangi, ${data.reactivatedCount} qayta faollashdi, ${data.deactivatedCount} nofaol, jami faol: ${data.totalActiveCount} ta.`);
        triggerHaptic('success');
        loadAdminCourses();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(`⚠️ Sinxronlashda xatolik: ${err.message || 'Ruxsat yo‘q'}`);
      }
    } catch (err) {
      notify('❌ Server bilan bog‘lanishda xatolik.');
    } finally {
      btnSyncCourses.disabled = false;
      btnSyncCourses.innerHTML = origText;
    }
  });

});
