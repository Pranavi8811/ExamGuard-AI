/* ==========================================================================
   ExamGuard AI — Frontend Interactions
   Handles: Home entry form, Exam navigation, Camera, Timer, Warnings,
            Auto-submit, and Result page dashboard enhancements.
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    studentName: 'examguard_student_name',
    examSummary: 'examguard_last_summary'
  };

  function safeSessionGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeSessionSet(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (_) {
      /* Ignore storage quota or privacy mode errors */
    }
  }

  function formatMMSS(totalSeconds) {
    const safe = Math.max(0, totalSeconds);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function formatClockNow() {
    const now = new Date();
    return now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function getInitials(name) {
    if (!name) return 'ST';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* ------------------------------------------------------------------------
     HOME PAGE (index.html)
     ------------------------------------------------------------------------ */
  function initHomePage() {
    const form = document.getElementById('student-entry-form');
    const nameInput = document.getElementById('student-name');
    const errorEl = document.getElementById('entry-error');
    const focusTriggers = document.querySelectorAll('[data-focus-entry]');
    const checklistInputs = document.querySelectorAll('.checklist-item input[type="checkbox"]');

    if (nameInput) {
      const savedName = safeSessionGet(STORAGE_KEYS.studentName);
      if (savedName && !nameInput.value) {
        nameInput.value = savedName;
      }

      nameInput.addEventListener('input', function () {
        if (errorEl) errorEl.classList.remove('is-visible');
      });
    }

    if (form && nameInput) {
      form.addEventListener('submit', function (event) {
        const trimmed = nameInput.value.trim();
        if (!trimmed) {
          event.preventDefault();
          if (errorEl) {
            errorEl.textContent = 'Please enter your full name to begin the examination.';
            errorEl.classList.add('is-visible');
          }
          nameInput.focus();
          return;
        }
        nameInput.value = trimmed;
        safeSessionSet(STORAGE_KEYS.studentName, trimmed);
      });
    }

    focusTriggers.forEach(function (trigger) {
      trigger.addEventListener('click', function (event) {
        if (!nameInput) return;
        event.preventDefault();
        const targetCard = document.getElementById('student-entry');
        if (targetCard) {
          targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        window.setTimeout(function () {
          nameInput.focus();
        }, 250);
      });
    });

    checklistInputs.forEach(function (checkbox) {
      const label = checkbox.closest('.checklist-item');
      const sync = function () {
        if (label) {
          label.classList.toggle('is-checked', checkbox.checked);
        }
      };
      checkbox.addEventListener('change', sync);
      sync();
    });
  }

  /* ------------------------------------------------------------------------
     EXAMINATION PAGE (exam.html)
     ------------------------------------------------------------------------ */
  function initExamPage() {
    const form = document.getElementById('exam-form');
    if (!form) return;

    const slides = Array.from(document.querySelectorAll('.question-slide'));
    const paletteButtons = Array.from(document.querySelectorAll('.palette-btn'));
    const totalQuestions = slides.length;

    const studentNameEl = document.getElementById('student-name-display');
    const studentAvatarEl = document.getElementById('student-avatar');
    const studentName = studentNameEl ? studentNameEl.textContent.trim() : '';

    if (studentName) {
      safeSessionSet(STORAGE_KEYS.studentName, studentName);
      if (studentAvatarEl) {
        studentAvatarEl.textContent = getInitials(studentName);
      }
    }

    // Core UI elements
    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');
    const progressText = document.getElementById('progress-text');
    const progressFill = document.getElementById('progress-fill');
    const statAnswered = document.getElementById('stat-answered');
    const statFlagged = document.getElementById('stat-flagged');
    const statRemaining = document.getElementById('stat-remaining');

    // Timer & monitoring elements (preserving original IDs: timer, warnings, status, cam)
    const timerEl = document.getElementById('timer');
    const timerChip = document.getElementById('timer-chip');
    const warningsEl = document.getElementById('warnings');
    const statusEl = document.getElementById('status');
    const statusBadge = document.getElementById('status-badge');
    const examStatusBadge = document.getElementById('exam-status-badge');
    const warningBox = document.getElementById('warning-box');
    const warningSegments = Array.from(document.querySelectorAll('.warning-seg'));
    const eventLogList = document.getElementById('event-log-list');
    const toastContainer = document.getElementById('toast-container');

    // Camera elements
    const videoEl = document.getElementById('cam');
    const camFallback = document.getElementById('webcam-fallback');
    const camFallbackTitle = document.getElementById('webcam-fallback-title');
    const camFallbackDesc = document.getElementById('webcam-fallback-desc');
    const camRetryBtn = document.getElementById('cam-retry-btn');
    const camOverlayPill = document.getElementById('cam-overlay-text');
    const camOverlayDot = document.getElementById('cam-overlay-dot');
    const camStatusBadge = document.getElementById('cam-status-badge');
    const camDeviceName = document.getElementById('cam-device-name');

    // Modal & overlay elements
    const submitModal = document.getElementById('submit-modal');
    const modalAnswered = document.getElementById('modal-answered');
    const modalUnanswered = document.getElementById('modal-unanswered');
    const modalFlagged = document.getElementById('modal-flagged');
    const modalWarningNote = document.getElementById('modal-warning-note');
    const cancelSubmitBtn = document.getElementById('cancel-submit-btn');
    const confirmSubmitBtn = document.getElementById('confirm-submit-btn');
    const openSubmitButtons = document.querySelectorAll('[data-open-submit]');

    const autoSubmitModal = document.getElementById('autosubmit-modal');
    const autoSubmitIcon = document.getElementById('autosubmit-icon');
    const autoSubmitTitle = document.getElementById('autosubmit-title');
    const autoSubmitDesc = document.getElementById('autosubmit-desc');

    // State
    let currentIndex = 0;
    const flaggedSet = new Set();
    let timeRemaining = 600; // 10 minutes
    const initialDuration = 600;
    let warnings = 0;
    const maxWarnings = 5;
    let isSubmitting = false;
    let timerInterval = null;
    let monitorInterval = null;
    let activeStream = null;

    function addLog(message, level) {
      if (!eventLogList) return;
      const item = document.createElement('div');
      item.className = 'event-log-item' + (level ? ' is-' + level : '');

      const msgSpan = document.createElement('span');
      msgSpan.textContent = message;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'event-log-time tabular';
      timeSpan.textContent = formatClockNow();

      item.appendChild(msgSpan);
      item.appendChild(timeSpan);
      eventLogList.insertBefore(item, eventLogList.firstChild);

      while (eventLogList.children.length > 12) {
        eventLogList.removeChild(eventLogList.lastChild);
      }
    }

    function showToast(title, message, isDanger) {
      if (!toastContainer) return;
      const toast = document.createElement('div');
      toast.className = 'toast' + (isDanger ? ' is-danger' : '');

      const body = document.createElement('div');
      const titleEl = document.createElement('div');
      titleEl.className = 'toast-title';
      titleEl.textContent = title;

      const msgEl = document.createElement('div');
      msgEl.className = 'toast-msg';
      msgEl.textContent = message;

      body.appendChild(titleEl);
      body.appendChild(msgEl);
      toast.appendChild(body);
      toastContainer.appendChild(toast);

      window.setTimeout(function () {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(12px)';
        toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
        window.setTimeout(function () {
          if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 200);
      }, 3600);
    }

    function isQuestionAnswered(idx) {
      const checked = form.querySelector('input[name="q' + idx + '"]:checked');
      return Boolean(checked);
    }

    function countAnswered() {
      let count = 0;
      for (let i = 0; i < totalQuestions; i++) {
        if (isQuestionAnswered(i)) count++;
      }
      return count;
    }

    function updateProgressAndCounts() {
      const answered = countAnswered();
      const flagged = flaggedSet.size;
      const remaining = Math.max(0, totalQuestions - answered);
      const pct = totalQuestions > 0 ? Math.round((answered / totalQuestions) * 100) : 0;

      if (progressText) progressText.textContent = answered + ' / ' + totalQuestions + ' Answered';
      if (progressFill) progressFill.style.width = pct + '%';
      if (statAnswered) statAnswered.textContent = String(answered);
      if (statFlagged) statFlagged.textContent = String(flagged);
      if (statRemaining) statRemaining.textContent = String(remaining);

      paletteButtons.forEach(function (btn, idx) {
        btn.classList.toggle('is-current', idx === currentIndex);
        btn.classList.toggle('is-answered', isQuestionAnswered(idx));
        btn.classList.toggle('is-flagged', flaggedSet.has(idx));
      });

      slides.forEach(function (slide, idx) {
        const answeredPill = slide.querySelector('[data-answered-pill]');
        const clearBtn = slide.querySelector('[data-clear-choice]');
        const flagBtn = slide.querySelector('[data-flag-btn]');
        const hasAnswer = isQuestionAnswered(idx);
        const isFlagged = flaggedSet.has(idx);

        if (answeredPill) {
          answeredPill.textContent = hasAnswer ? 'Answered' : 'Unanswered';
          answeredPill.className = hasAnswer ? 'badge badge-success' : 'badge badge-sage';
        }
        if (clearBtn) {
          clearBtn.classList.toggle('is-visible', hasAnswer);
        }
        if (flagBtn) {
          flagBtn.classList.toggle('is-flagged', isFlagged);
          const labelSpan = flagBtn.querySelector('[data-flag-label]');
          if (labelSpan) {
            labelSpan.textContent = isFlagged ? 'Flagged' : 'Flag for Review';
          }
        }
      });
    }

    function showQuestion(index) {
      if (index < 0 || index >= totalQuestions) return;
      currentIndex = index;

      slides.forEach(function (slide, idx) {
        slide.classList.toggle('is-active', idx === currentIndex);
      });

      if (prevBtn) {
        prevBtn.disabled = currentIndex === 0;
      }
      if (nextBtn) {
        const isLast = currentIndex === totalQuestions - 1;
        nextBtn.disabled = isLast;
        nextBtn.style.display = isLast ? 'none' : 'inline-flex';
      }

      updateProgressAndCounts();
    }

    // Bind option changes & card styling
    slides.forEach(function (slide, idx) {
      const optionCards = Array.from(slide.querySelectorAll('.option-card'));
      optionCards.forEach(function (card) {
        const radio = card.querySelector('input[type="radio"]');
        if (!radio) return;

        radio.addEventListener('change', function () {
          optionCards.forEach(function (c) {
            const r = c.querySelector('input[type="radio"]');
            c.classList.toggle('is-selected', Boolean(r && r.checked));
          });
          updateProgressAndCounts();
        });
      });

      const clearBtn = slide.querySelector('[data-clear-choice]');
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          const checked = slide.querySelector('input[type="radio"]:checked');
          if (checked) {
            checked.checked = false;
            optionCards.forEach(function (c) {
              c.classList.remove('is-selected');
            });
            updateProgressAndCounts();
          }
        });
      }

      const flagBtn = slide.querySelector('[data-flag-btn]');
      if (flagBtn) {
        flagBtn.addEventListener('click', function () {
          if (flaggedSet.has(idx)) {
            flaggedSet.delete(idx);
          } else {
            flaggedSet.add(idx);
          }
          updateProgressAndCounts();
        });
      }
    });

    // Bind palette clicks
    paletteButtons.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        showQuestion(idx);
      });
    });

    // Bind Prev / Next
    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        showQuestion(currentIndex - 1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        showQuestion(currentIndex + 1);
      });
    }

    // Keyboard shortcuts (ignore if modal open)
    document.addEventListener('keydown', function (event) {
      if (isSubmitting) return;
      if (submitModal && submitModal.classList.contains('is-open')) {
        if (event.key === 'Escape') closeSubmitModal();
        return;
      }

      const tag = (event.target && event.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      }

      if (event.key === 'ArrowRight' && currentIndex < totalQuestions - 1) {
        showQuestion(currentIndex + 1);
      } else if (event.key === 'ArrowLeft' && currentIndex > 0) {
        showQuestion(currentIndex - 1);
      } else if (['1', '2', '3', '4'].includes(event.key)) {
        const optionIdx = Number(event.key) - 1;
        const slide = slides[currentIndex];
        if (!slide) return;
        const radios = slide.querySelectorAll('input[type="radio"]');
        if (radios[optionIdx]) {
          radios[optionIdx].checked = true;
          radios[optionIdx].dispatchEvent(new Event('change'));
        }
      }
    });

    // Submit & modal handling
    function saveSummary(reason) {
      const elapsedSeconds = Math.max(0, initialDuration - Math.max(0, timeRemaining));
      safeSessionSet(
        STORAGE_KEYS.examSummary,
        JSON.stringify({
          studentName: studentName,
          answered: countAnswered(),
          total: totalQuestions,
          warnings: warnings,
          timeUsed: formatMMSS(elapsedSeconds),
          submissionType: reason
        })
      );
    }

    function stopCameraStream() {
      if (activeStream && typeof activeStream.getTracks === 'function') {
        activeStream.getTracks().forEach(function (track) {
          track.stop();
        });
      }
    }

    function finalizeSubmission(reason, title, desc, isDanger) {
      if (isSubmitting) return;
      isSubmitting = true;

      if (timerInterval) window.clearInterval(timerInterval);
      if (monitorInterval) window.clearInterval(monitorInterval);

      if (submitModal) submitModal.classList.remove('is-open');

      saveSummary(reason);

      if (examStatusBadge) {
        examStatusBadge.textContent = reason === 'Warning Limit' ? 'Terminated' : 'Submitting';
        examStatusBadge.className = isDanger ? 'badge badge-danger' : 'badge badge-emerald';
      }

      if (autoSubmitModal) {
        if (autoSubmitTitle) autoSubmitTitle.textContent = title;
        if (autoSubmitDesc) autoSubmitDesc.textContent = desc;
        if (autoSubmitIcon) {
          autoSubmitIcon.className = 'modal-icon' + (isDanger ? ' is-danger' : '');
        }
        autoSubmitModal.classList.add('is-open');
      }

      stopCameraStream();

      window.setTimeout(function () {
        form.submit();
      }, 650);
    }

    function openSubmitModal() {
      if (isSubmitting || !submitModal) return;
      const answered = countAnswered();
      const unanswered = Math.max(0, totalQuestions - answered);
      if (modalAnswered) modalAnswered.textContent = String(answered);
      if (modalUnanswered) modalUnanswered.textContent = String(unanswered);
      if (modalFlagged) modalFlagged.textContent = String(flaggedSet.size);
      if (modalWarningNote) {
        modalWarningNote.textContent =
          unanswered > 0
            ? 'You still have ' + unanswered + ' unanswered question' + (unanswered === 1 ? '' : 's') + '. Are you sure you want to submit now?'
            : 'All questions have been answered. Ready to submit your examination for scoring?';
      }
      submitModal.classList.add('is-open');
    }

    function closeSubmitModal() {
      if (submitModal) submitModal.classList.remove('is-open');
    }

    openSubmitButtons.forEach(function (btn) {
      btn.addEventListener('click', openSubmitModal);
    });
    if (cancelSubmitBtn) {
      cancelSubmitBtn.addEventListener('click', closeSubmitModal);
    }
    if (confirmSubmitBtn) {
      confirmSubmitBtn.addEventListener('click', function () {
        finalizeSubmission(
          'Manual Submission',
          'Submitting Examination',
          'Recording your responses and calculating your final score...',
          false
        );
      });
    }
    if (submitModal) {
      submitModal.addEventListener('click', function (event) {
        if (event.target === submitModal) closeSubmitModal();
      });
    }

    // ----------------------------------------------------------------------
    // Webcam Setup (Preserves built-in laptop camera selection logic)
    // ----------------------------------------------------------------------
    function setCameraUI(state, badgeText, deviceText, fallbackTitle, fallbackDesc) {
      if (camStatusBadge) {
        camStatusBadge.textContent = badgeText;
        if (state === 'connected') {
          camStatusBadge.className = 'badge badge-success';
        } else if (state === 'connecting') {
          camStatusBadge.className = 'badge badge-sage';
        } else {
          camStatusBadge.className = 'badge badge-danger';
        }
      }
      if (camOverlayPill) {
        camOverlayPill.textContent = state === 'connected' ? 'Live' : state === 'connecting' ? 'Connecting' : 'Offline';
      }
      if (camOverlayDot) {
        camOverlayDot.classList.toggle('is-active', state === 'connected');
        camOverlayDot.classList.toggle('is-error', state === 'error');
      }
      if (camDeviceName && deviceText) {
        camDeviceName.textContent = deviceText;
      }
      if (camFallback) {
        camFallback.classList.toggle('is-hidden', state === 'connected');
      }
      if (camFallbackTitle && fallbackTitle) {
        camFallbackTitle.textContent = fallbackTitle;
      }
      if (camFallbackDesc && fallbackDesc) {
        camFallbackDesc.textContent = fallbackDesc;
      }
      if (camRetryBtn) {
        camRetryBtn.style.display = state === 'error' ? 'inline-flex' : 'none';
      }
    }

    function requestLaptopCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraUI(
          'error',
          'Unsupported',
          'Camera API unavailable',
          'Camera Not Supported',
          'Open this exam on localhost or HTTPS in a modern browser to enable webcam monitoring.'
        );
        addLog('Browser camera API unavailable', 'danger');
        return;
      }

      setCameraUI(
        'connecting',
        'Connecting',
        'Detecting webcam...',
        'Initializing Webcam',
        'Please allow camera access in your browser prompt to start monitoring.'
      );

      stopCameraStream();

      navigator.mediaDevices
        .enumerateDevices()
        .then(function (devices) {
          const cameras = devices.filter(function (device) {
            return device.kind === 'videoinput';
          });

          const laptopCamera = cameras.find(function (camera) {
            return /integrated|built-in|internal|hd webcam/i.test(camera.label);
          });

          const preferredId = laptopCamera
            ? laptopCamera.deviceId
            : cameras.length > 0
              ? cameras[0].deviceId
              : '';

          // Use exact deviceId when available (preserving original logic);
          // fall back gracefully if browser hides deviceId before permission grant.
          if (preferredId) {
            return navigator.mediaDevices
              .getUserMedia({
                video: { deviceId: { exact: preferredId } }
              })
              .catch(function () {
                return navigator.mediaDevices.getUserMedia({
                  video: { facingMode: 'user' }
                });
              });
          }

          return navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user' }
          });
        })
        .then(function (stream) {
          activeStream = stream;
          if (videoEl) {
            videoEl.srcObject = stream;
            const playPromise = videoEl.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(function () {
                /* Autoplay handled by muted+playsinline */
              });
            }
          }

          const track = stream.getVideoTracks()[0];
          const label = track && track.label ? track.label : 'Built-in Webcam';

          setCameraUI('connected', 'Connected', label);
          addLog('Camera connected (' + label.slice(0, 28) + ')', 'ok');

          // Re-check device labels after permission grant to switch to integrated laptop camera if another was chosen
          if (navigator.mediaDevices.enumerateDevices) {
            navigator.mediaDevices.enumerateDevices().then(function (devices) {
              const cameras = devices.filter(function (d) { return d.kind === 'videoinput'; });
              const laptopCam = cameras.find(function (d) {
                return /integrated|built-in|internal|hd webcam/i.test(d.label);
              });
              if (laptopCam && laptopCam.deviceId && track && track.getSettings) {
                const currentDeviceId = track.getSettings().deviceId;
                if (currentDeviceId && currentDeviceId !== laptopCam.deviceId) {
                  navigator.mediaDevices
                    .getUserMedia({ video: { deviceId: { exact: laptopCam.deviceId } } })
                    .then(function (builtInStream) {
                      stopCameraStream();
                      activeStream = builtInStream;
                      if (videoEl) videoEl.srcObject = builtInStream;
                      const newTrack = builtInStream.getVideoTracks()[0];
                      const newLabel = (newTrack && newTrack.label) || laptopCam.label || 'Built-in Webcam';
                      setCameraUI('connected', 'Connected', newLabel);
                    })
                    .catch(function () {
                      /* Keep current active stream */
                    });
                }
              }
            }).catch(function () {});
          }
        })
        .catch(function (error) {
          console.error('Camera error:', error);
          setCameraUI(
            'error',
            'Permission Denied',
            'Not connected',
            'Camera Access Required',
            'Unable to access your laptop camera. Please allow browser camera permissions and retry.'
          );
          addLog('Camera access blocked or unavailable', 'danger');
        });
    }

    if (camRetryBtn) {
      camRetryBtn.addEventListener('click', requestLaptopCamera);
    }

    // ----------------------------------------------------------------------
    // 10-Minute Examination Timer (Preserves exact 600s auto-submit logic)
    // ----------------------------------------------------------------------
    function updateTimerDisplay() {
      if (timerEl) {
        timerEl.textContent = formatMMSS(timeRemaining);
      }
      if (timerChip) {
        timerChip.classList.toggle('is-warning', timeRemaining <= 120 && timeRemaining > 30);
        timerChip.classList.toggle('is-critical', timeRemaining <= 30);
      }
    }

    function startTimer() {
      updateTimerDisplay();
      timerInterval = window.setInterval(function () {
        if (isSubmitting) return;

        timeRemaining--;
        if (timeRemaining < 0) {
          finalizeSubmission(
            'Timer Expired',
            "Time's Up!",
            'The 10-minute examination period has ended. Submitting your answers automatically...',
            false
          );
          return;
        }
        updateTimerDisplay();
      }, 1000);
    }

    // ----------------------------------------------------------------------
    // Warning & Monitoring System (Preserves exact 3s / 5-warning logic)
    // ----------------------------------------------------------------------
    function updateWarningUI(statusTextValue, isNewWarning) {
      if (warningsEl) {
        warningsEl.textContent = String(warnings);
      }
      if (statusEl) {
        statusEl.textContent = statusTextValue;
      }

      if (statusBadge) {
        if (statusTextValue === 'Good') {
          statusBadge.className = 'badge badge-success';
        } else if (statusTextValue === 'Multiple Faces' || warnings >= 4) {
          statusBadge.className = 'badge badge-danger';
        } else {
          statusBadge.className = 'badge badge-warning';
        }
      }

      if (examStatusBadge && !isSubmitting) {
        if (warnings >= 3) {
          examStatusBadge.textContent = 'Under Review';
          examStatusBadge.className = 'badge badge-warning';
        } else {
          examStatusBadge.textContent = 'In Progress';
          examStatusBadge.className = 'badge badge-emerald';
        }
      }

      if (warningBox) {
        warningBox.classList.toggle('is-elevated', warnings >= 2 && warnings < 4);
        warningBox.classList.toggle('is-danger', warnings >= 4);
      }

      warningSegments.forEach(function (seg, idx) {
        seg.classList.remove('is-amber', 'is-red');
        if (idx < warnings) {
          seg.classList.add(warnings >= 4 ? 'is-red' : 'is-amber');
        }
      });

      if (isNewWarning) {
        const severe = warnings >= 4 || statusTextValue === 'Multiple Faces';
        addLog(statusTextValue + ' detected (Warning ' + warnings + '/' + maxWarnings + ')', severe ? 'danger' : 'warning');
        showToast(
          'Proctoring Alert · ' + warnings + '/' + maxWarnings,
          statusTextValue + ' detected. Please keep your face centered and remain alone.',
          severe
        );
      }
    }

    function startMonitoring() {
      addLog('AI monitoring session initialized', 'ok');
      monitorInterval = window.setInterval(function () {
        if (isSubmitting) return;

        const random = Math.random();
        let currentStatus = 'Good';
        let triggered = false;

        if (random < 0.1) {
          warnings++;
          currentStatus = 'Looking Away';
          triggered = true;
        } else if (random < 0.15) {
          warnings++;
          currentStatus = 'Multiple Faces';
          triggered = true;
        }

        updateWarningUI(currentStatus, triggered);

        if (warnings >= maxWarnings) {
          finalizeSubmission(
            'Warning Limit',
            'Maximum Warnings Reached',
            'Exam terminated after 5 proctoring warnings. Submitting your recorded answers automatically...',
            true
          );
        }
      }, 3000);
    }

    // Initialize Exam Page
    showQuestion(0);
    requestLaptopCamera();
    startTimer();
    startMonitoring();
  }

  /* ------------------------------------------------------------------------
     RESULT PAGE (result.html)
     ------------------------------------------------------------------------ */
  function initResultPage() {
    const ringProgress = document.getElementById('score-ring-progress');
    const perfBarFill = document.getElementById('perf-bar-fill');
    const resultStudentLine = document.getElementById('result-student-line');
    const resultStudentName = document.getElementById('result-student-name');
    const sessionSummaryStrip = document.getElementById('session-summary-strip');
    const retakeForm = document.getElementById('retake-form');
    const retakeNameInput = document.getElementById('retake-name');

    // Animate score ring
    if (ringProgress) {
      const targetPct = Number(ringProgress.getAttribute('data-pct') || '0');
      const radius = Number(ringProgress.getAttribute('r') || '68');
      const circumference = 2 * Math.PI * radius;
      ringProgress.style.strokeDasharray = String(circumference);
      ringProgress.style.strokeDashoffset = String(circumference);

      window.requestAnimationFrame(function () {
        window.setTimeout(function () {
          const offset = circumference - (Math.min(100, Math.max(0, targetPct)) / 100) * circumference;
          ringProgress.style.strokeDashoffset = String(offset);
        }, 80);
      });
    }

    // Animate performance bar
    if (perfBarFill) {
      const targetPct = Number(perfBarFill.getAttribute('data-pct') || '0');
      perfBarFill.style.width = '0%';
      window.setTimeout(function () {
        perfBarFill.style.width = Math.min(100, Math.max(0, targetPct)) + '%';
      }, 100);
    }

    // Hydrate optional session metadata without altering Flask backend
    const savedName = safeSessionGet(STORAGE_KEYS.studentName);
    if (savedName && resultStudentLine && resultStudentName) {
      resultStudentName.textContent = savedName;
      resultStudentLine.classList.add('is-visible');
    }

    const summaryRaw = safeSessionGet(STORAGE_KEYS.examSummary);
    if (summaryRaw && sessionSummaryStrip) {
      try {
        const summary = JSON.parse(summaryRaw);
        const chips = [];
        if (summary.timeUsed) {
          chips.push({ label: 'Time Used', value: summary.timeUsed });
        }
        if (typeof summary.warnings === 'number') {
          chips.push({ label: 'Warnings', value: summary.warnings + ' / 5' });
        }
        if (typeof summary.answered === 'number' && typeof summary.total === 'number') {
          chips.push({ label: 'Answered', value: summary.answered + ' / ' + summary.total });
        }
        if (summary.submissionType) {
          chips.push({ label: 'Submitted Via', value: summary.submissionType });
        }

        if (chips.length > 0) {
          sessionSummaryStrip.innerHTML = '';
          chips.forEach(function (chip) {
            const el = document.createElement('span');
            el.className = 'summary-chip';
            el.innerHTML = chip.label + ': <strong class="tabular"></strong>';
            el.querySelector('strong').textContent = chip.value;
            sessionSummaryStrip.appendChild(el);
          });
          sessionSummaryStrip.classList.add('is-visible');
        }
      } catch (_) {
        /* Ignore malformed summary */
      }
    }

    // Wire Retake Examination button safely with Flask POST /exam
    if (retakeForm && retakeNameInput) {
      if (savedName) {
        retakeNameInput.value = savedName;
      }
      retakeForm.addEventListener('submit', function (event) {
        const currentName = (retakeNameInput.value || safeSessionGet(STORAGE_KEYS.studentName) || '').trim();
        if (!currentName) {
          event.preventDefault();
          window.location.href = '/';
          return;
        }
        retakeNameInput.value = currentName;
      });
    }
  }

  /* ------------------------------------------------------------------------
     Bootstrap by Page
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', function () {
    const page = document.body.getAttribute('data-page');
    if (page === 'home') {
      initHomePage();
    } else if (page === 'exam') {
      initExamPage();
    } else if (page === 'result') {
      initResultPage();
    }
  });
})();
