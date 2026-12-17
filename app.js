(function () {
  "use strict";

  var QUESTIONS = window.QUESTIONS || [];
  var EXAMS = window.EXAMS || [];
  var META = window.META || { course: {}, parts: [], notebookLM: { url: "" }, examStructure: {} };
  var DOCS = window.DOCS || [];
  var KEY = "dnb_study_v1";
  var LETTERS = ["A", "B", "C", "D"];
  var MAIN = ["home", "random", "exams", "parts", "answers", "review", "stats", "docs"];

  var byId = new Map(QUESTIONS.map(function (q) { return [q.id, q]; }));
  var memoryMode = false;
  var state = {
    screen: "home",
    session: null,
    timerId: null,
    filters: { query: "", part: "all", uncertain: false, wrong: false },
    docsQuery: "",
    flashIds: [],
    flashIndex: 0,
    flashFlipped: false,
    dropped: {}
  };

  function blankStats() {
    return { questions: {}, wrongIds: [], exams: [], theme: null };
  }

  function loadStats() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blankStats();
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object") return blankStats();
      if (!data.questions || typeof data.questions !== "object") data.questions = {};
      if (!Array.isArray(data.wrongIds)) data.wrongIds = [];
      if (!Array.isArray(data.exams)) data.exams = [];
      data.wrongIds = data.wrongIds.map(Number).filter(function (n) { return byId.has(n); });
      if (data.theme !== "light" && data.theme !== "dark") data.theme = null;
      return data;
    } catch (err) {
      memoryMode = true;
      return blankStats();
    }
  }

  var stats = loadStats();

  function saveStats() {
    if (memoryMode) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(stats));
    } catch (err) {
      memoryMode = true;
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function norm(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function pct(part, total) {
    if (!total) return 0;
    return Math.round((part / total) * 100);
  }

  function score10(correct) {
    return Math.round(correct * 25) / 100;
  }

  function formatScore(n) {
    return (Math.round(Number(n) * 100) / 100).toFixed(2);
  }

  function formatClock(sec) {
    var s = Math.max(0, sec | 0);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var mm = String(m).padStart(2, "0");
    var ss = String(r).padStart(2, "0");
    return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
  }

  function formatPlayed(sec) {
    var s = Math.max(0, sec | 0);
    return Math.floor(s / 60) + " phút " + String(s % 60).padStart(2, "0") + " giây";
  }

  function getQuestion(id) {
    return byId.get(Number(id));
  }

  function partMeta(id) {
    var parts = META.parts || [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].id === id) return parts[i];
    }
    return { id: id, name: "Phần " + id, count: 0, uncertainCount: 0 };
  }

  function everWrong(id) {
    var st = stats.questions[id];
    return !!(st && st.wrong > 0);
  }

  function overall() {
    var done = 0;
    var attempts = 0;
    var correct = 0;
    QUESTIONS.forEach(function (q) {
      var st = stats.questions[q.id];
      if (!st || !st.attempts) return;
      done += 1;
      attempts += st.attempts;
      correct += st.correct;
    });
    return {
      done: done,
      total: QUESTIONS.length,
      attempts: attempts,
      correct: correct,
      rate: attempts ? Math.round((correct / attempts) * 100) : 0,
      wrong: stats.wrongIds.length
    };
  }

  function partProgress(partId) {
    var qs = QUESTIONS.filter(function (q) { return q.part === partId; });
    var done = 0;
    var lastOk = 0;
    var attempts = 0;
    var correct = 0;
    qs.forEach(function (q) {
      var st = stats.questions[q.id];
      if (!st || !st.attempts) return;
      done += 1;
      attempts += st.attempts;
      correct += st.correct;
      if (st.lastCorrect) lastOk += 1;
    });
    return {
      total: qs.length,
      done: done,
      lastOk: lastOk,
      lastWrong: done - lastOk,
      attempts: attempts,
      correct: correct,
      rate: attempts ? Math.round((correct / attempts) * 100) : 0,
      learned: qs.length ? Math.round((done / qs.length) * 100) : 0
    };
  }

  function bestScore(examId) {
    var best = null;
    stats.exams.forEach(function (row) {
      if (!row || row.examId !== examId) return;
      if (best === null || Number(row.score) > best) best = Number(row.score);
    });
    return best;
  }

  function toast(message, icon) {
    if (typeof Swal === "undefined") return;
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: icon || "success",
      title: message,
      showConfirmButton: false,
      timer: 2000,
      timerProgressBar: true
    });
  }

  function initTheme() {
    var theme = stats.theme;
    if (theme !== "light" && theme !== "dark") {
      theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.setAttribute("data-theme", theme);
  }

  function toggleTheme() {
    var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    var next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    stats.theme = next;
    saveStats();
    updateChrome();
    toast(next === "dark" ? "Đã chuyển sang giao diện tối" : "Đã chuyển sang giao diện sáng");
  }

  function updateChrome() {
    var active = state.screen;
    if ((state.screen === "quiz" || state.screen === "result") && state.session) {
      active = { random: "random", exam: "exams", part: "parts", review: "review" }[state.session.mode] || "home";
    }
    if (state.screen === "flash") active = "review";
    document.querySelectorAll(".nav button").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-nav") === active);
    });
    var badge = document.getElementById("wrong-badge");
    if (badge) {
      badge.textContent = String(stats.wrongIds.length);
      badge.hidden = stats.wrongIds.length === 0;
    }
    var themeBtn = document.getElementById("theme-btn");
    if (themeBtn) {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      themeBtn.textContent = dark ? "Sáng" : "Tối";
      themeBtn.setAttribute("aria-label", dark ? "Chuyển giao diện sáng" : "Chuyển giao diện tối");
    }
    var courseName = document.getElementById("course-name");
    if (courseName && META.course && META.course.name) courseName.textContent = META.course.name;
    var sum = overall();
    var progressLabel = document.getElementById("header-progress-label");
    var progressBar = document.getElementById("header-progress-bar");
    if (progressLabel) progressLabel.textContent = "Đã làm " + sum.done + "/" + sum.total;
    if (progressBar) progressBar.style.width = pct(sum.done, sum.total) + "%";
    var titles = {
      home: "Trang chủ",
      random: "Ngẫu nhiên",
      exams: "Học theo đề",
      parts: "Học theo phần",
      answers: "Đáp án",
      review: "Ôn câu sai",
      stats: "Thống kê",
      docs: "Tài liệu",
      quiz: "Làm bài",
      result: "Kết quả",
      flash: "Flashcard"
    };
    document.title = (titles[state.screen] || "Ôn tập") + " · KTCH009";
  }

  function navigate(screen) {
    if (screen !== "quiz") stopTimer();
    state.screen = screen;
    var url = "#" + screen;
    if (location.hash !== url) history.pushState({ screen: screen }, "", url);
    render();
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    var session = state.session;
    if (!session || session.submitted || state.screen !== "quiz") return;
    var tick = function () {
      if (!state.session || state.session.submitted || state.screen !== "quiz") {
        stopTimer();
        return;
      }
      var el = document.getElementById("timer");
      var peek = document.getElementById("timer-peek");
      if (!el) return;
      if (state.session.endAt) {
        var remain = Math.ceil((state.session.endAt - Date.now()) / 1000);
        var label = remain > 0 ? formatClock(remain) : "00:00";
        el.textContent = label;
        el.classList.toggle("danger", remain <= 60);
        if (peek) {
          peek.textContent = label;
          peek.classList.toggle("danger", remain <= 60);
        }
        if (remain <= 0) {
          stopTimer();
          finalizeSession(true);
        }
      } else {
        var gone = Math.floor((Date.now() - state.session.startedAt) / 1000);
        el.textContent = formatClock(gone);
        el.classList.remove("danger");
        if (peek) {
          peek.textContent = el.textContent;
          peek.classList.remove("danger");
        }
      }
    };
    tick();
    state.timerId = setInterval(tick, 1000);
  }

  function recordAttempt(id, ok) {
    var session = state.session;
    if (session) {
      if (session.recorded[id]) return;
      session.recorded[id] = true;
    }
    var cur = stats.questions[id] || { attempts: 0, correct: 0, wrong: 0, lastAt: null, lastCorrect: false };
    cur.attempts += 1;
    if (ok) cur.correct += 1;
    else cur.wrong += 1;
    cur.lastCorrect = !!ok;
    cur.lastAt = Date.now();
    stats.questions[id] = cur;
    if (!ok && stats.wrongIds.indexOf(id) === -1) stats.wrongIds.push(id);
    saveStats();
  }

  function removeWrong(id) {
    stats.wrongIds = stats.wrongIds.filter(function (x) { return Number(x) !== Number(id); });
  }

  function beginSession(cfg) {
    var items = cfg.questions.map(function (q) {
      return {
        id: q.id,
        order: cfg.shuffleO ? shuffle(LETTERS) : LETTERS.slice()
      };
    });
    state.dropped = {};
    state.session = {
      mode: cfg.mode,
      title: cfg.title,
      items: items,
      answers: {},
      flagged: {},
      revealed: {},
      recorded: {},
      index: 0,
      immediate: !!cfg.immediate,
      layout: cfg.layout || "single",
      shuffleO: !!cfg.shuffleO,
      limitSec: cfg.limitMin ? cfg.limitMin * 60 : null,
      startedAt: Date.now(),
      endAt: cfg.limitMin ? Date.now() + cfg.limitMin * 60000 : null,
      examId: cfg.examId || null,
      submitted: false,
      historySaved: false,
      finishedIn: null,
      correctCount: 0
    };
    state.screen = "quiz";
    if (location.hash !== "#quiz") history.pushState({ screen: "quiz" }, "", "#quiz");
    render();
  }

  function points10(correct, total) {
    if (!total) return 0;
    return Math.round((correct / total) * 1000) / 100;
  }

  function showResultScreen() {
    state.screen = "result";
    history.replaceState({ screen: "result" }, "", "#result");
    render();
  }

  function showResultPopup() {
    var session = state.session;
    if (!session || typeof Swal === "undefined") return;
    var total = session.items.length;
    var correct = session.correctCount || 0;
    var score = points10(correct, total);
    var passed = score >= 5;
    Swal.fire({
      icon: passed ? "success" : "error",
      title: passed ? "Kết quả: đạt" : "Kết quả: chưa đạt",
      html:
        "<p>Số câu đúng: <strong>" + correct + "/" + total + "</strong></p>" +
        "<p>Điểm hệ 10: <strong>" + formatScore(score) + "</strong></p>" +
        "<p>Thời gian làm: <strong>" + formatPlayed(session.finishedIn || 0) + "</strong></p>",
      confirmButtonText: "Xem lại bài",
      allowOutsideClick: false
    });
  }

  function finalizeSession(fromTimer) {
    var session = state.session;
    if (!session || session.submitted) return;
    session.submitted = true;
    stopTimer();
    session.finishedIn = Math.max(0, Math.round((Date.now() - session.startedAt) / 1000));
    var correct = 0;
    session.items.forEach(function (item) {
      var q = getQuestion(item.id);
      var pick = session.answers[item.id];
      var ok = !!(q && pick === q.answer);
      if (ok) correct += 1;
      if (!session.recorded[item.id]) recordAttempt(item.id, ok);
    });
    session.correctCount = correct;
    if (session.mode === "exam" && !session.historySaved) {
      session.historySaved = true;
      stats.exams.push({
        examId: session.examId,
        name: session.title,
        correct: correct,
        total: session.items.length,
        score: score10(correct),
        seconds: session.finishedIn,
        at: Date.now()
      });
      saveStats();
    }
    var openResult = function () {
      showResultScreen();
      showResultPopup();
    };
    if (fromTimer && typeof Swal !== "undefined") {
      Swal.fire({
        icon: "warning",
        title: "Hết giờ",
        text: "Bài đã được nộp tự động.",
        confirmButtonText: "Xem kết quả",
        allowOutsideClick: false
      }).then(openResult);
      return;
    }
    openResult();
  }

  function buildPrompt(q) {
    var lines = [
      "Dựa trên các nguồn trong notebook, hãy cho biết đáp án đúng của câu hỏi sau và giải thích ngắn gọn, kèm trích dẫn nguồn:",
      "",
      "Câu " + q.id + ". " + q.question,
      "A. " + q.options.A,
      "B. " + q.options.B,
      "C. " + q.options.C,
      "D. " + q.options.D
    ];
    if (q.uncertain && q.alternative) {
      lines.push("");
      lines.push("Trong file đáp án đang chọn " + q.answer + ", phương án thay thế là " + q.alternative + ". Phương án nào đúng hơn?");
    }
    return lines.join("\n");
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (err) {
      return false;
    }
  }

  function showCopyFallback(text, popupBlocked) {
    if (typeof Swal === "undefined") return;
    Swal.fire({
      icon: "warning",
      title: "Không sao chép tự động được",
      html: "<p>Hãy chọn toàn bộ nội dung bên dưới, sao chép (Ctrl+C) rồi dán vào NotebookLM.</p>" +
        (popupBlocked ? "<p>Trình duyệt đang chặn tab mới. Hãy cho phép popup để mở NotebookLM.</p>" : "") +
        '<textarea id="manual-copy" class="swal-copy" readonly></textarea>',
      confirmButtonText: "Đóng",
      didOpen: function () {
        var area = document.getElementById("manual-copy");
        if (!area) return;
        area.value = text;
        area.focus();
        area.select();
      }
    });
  }

  var NLM_PROMPTS = {
    p1: [
      'Dựa trên nguồn "CAU CO BAN (SV ON TAP) 2026.pdf", hãy làm đáp án cho TẤT CẢ câu hỏi nằm từ TRANG 1 ĐẾN TRANG 7 của file, đúng thứ tự xuất hiện, không bỏ câu nào, không gộp hay tóm tắt.',
      "",
      "Dùng các nguồn còn lại (slide bài giảng chương 1, chương 3, đề cương, Quyết định 615, quy hoạch TP.HCM, các bài báo) để xác định đáp án đúng. Câu nào trùng nội dung với câu đã làm ở trên thì vẫn ghi lại nhưng thêm chữ \"(trùng)\".",
      "",
      "Trình bày đúng định dạng sau cho từng câu: Câu [số thứ tự]. [nguyên văn câu hỏi]",
      "",
      "* A. ...",
      "* B. ...",
      "* C. ...",
      "* D. ...",
      "* Đáp án đúng: [chữ cái]",
      "* Căn cứ: [trích ngắn nguồn và vị trí; nếu không tìm thấy trong nguồn thì ghi \"Không có trong nguồn – suy luận\"]",
      "",
      "Cuối cùng làm \"Bảng đáp án tổng hợp\" dạng bảng gồm 2 cột Câu | Đáp án cho các câu trong lượt này. Nếu sắp hết giới hạn độ dài, dừng ở cuối một câu hoàn chỉnh và ghi \"DỪNG Ở CÂU [số]\" để tôi yêu cầu làm tiếp."
    ].join("\n"),
    more: [
      "Tiếp tục đúng quy tắc và định dạng lượt trước. Làm nốt các câu còn lại từ sau câu [ĐIỀN SỐ CÂU VỪA DỪNG] đến hết trang của lượt đang làm, đúng thứ tự, không bỏ câu, không gộp. Câu trùng nội dung vẫn ghi lại và thêm \"(trùng)\".",
      "",
      "Nếu lại sắp hết độ dài, dừng ở cuối một câu hoàn chỉnh và ghi \"DỪNG Ở CÂU [số]\". Cuối lượt làm \"Bảng đáp án tổng hợp\" (Câu | Đáp án) cho các câu vừa làm trong lượt này."
    ].join("\n")
  };

  function nlmPagePrompt(fromPage, toPage, last) {
    var range = "TRANG " + fromPage + " ĐẾN TRANG " + toPage + (last ? " (hết file)" : "");
    return NLM_PROMPTS.p1.replace("TRANG 1 ĐẾN TRANG 7", range);
  }

  NLM_PROMPTS.p2 = nlmPagePrompt(8, 14, false);
  NLM_PROMPTS.p3 = nlmPagePrompt(15, 21, false);
  NLM_PROMPTS.p4 = nlmPagePrompt(22, 26, true);

  function copyPlainText(text, okMessage) {
    var finish = function (ok) {
      if (ok) toast(okMessage);
      else showCopyFallback(text, false);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { finish(true); }).catch(function () {
        finish(fallbackCopy(text));
      });
    } else {
      finish(fallbackCopy(text));
    }
  }

  function askNotebookLM(q) {
    if (!q) return;
    var text = buildPrompt(q);
    var popup = window.open(META.notebookLM.url, "_blank");
    var finish = function (ok) {
      if (ok) {
        toast(popup
          ? "Đã sao chép câu hỏi – dán (Ctrl+V) vào ô chat của NotebookLM"
          : "Đã sao chép câu hỏi – dán (Ctrl+V) vào ô chat của NotebookLM. Hãy cho phép mở tab mới nếu notebook chưa hiện.");
      } else {
        showCopyFallback(text, !popup);
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { finish(true); }).catch(function () {
        finish(fallbackCopy(text));
      });
    } else {
      finish(fallbackCopy(text));
    }
  }

  function askConfirm(message, onYes) {
    if (typeof Swal === "undefined") {
      if (onYes) onYes();
      return;
    }
    Swal.fire({
      icon: "warning",
      text: message,
      showCancelButton: true,
      confirmButtonText: "Đồng ý",
      cancelButtonText: "Huỷ",
      reverseButtons: true,
      focusCancel: true
    }).then(function (result) {
      if (result.isConfirmed && onYes) onYes();
    });
  }

  function warnIcon() {
    return '<svg class="unc-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 3.2 1.8 21h20.4L12 3.2zm0 6.2a1 1 0 0 1 1 1v5.2a1 1 0 1 1-2 0V10.4a1 1 0 0 1 1-1zm0 9.2a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4z"/></svg>';
  }

  function uncertainBlock(q, detailed) {
    if (!q.uncertain) return "";
    if (!detailed) return '<p class="unc-label">' + warnIcon() + " Chưa chắc chắn</p>";
    return (
      '<div class="unc-box">' +
        '<p class="unc-label">' + warnIcon() + " Chưa chắc chắn</p>" +
        "<p><strong>Đáp án đã chọn: " + escapeHtml(q.answer) + "</strong></p>" +
        "<p><strong>Phương án thay thế cần lưu ý: " + escapeHtml(q.alternative || "—") + "</strong></p>" +
      "</div>"
    );
  }

  function nlmButton(q) {
    return '<button type="button" class="btn btn-nlm' + (q.uncertain ? " hot" : "") + '" data-action="nlm" data-qid="' + q.id + '">Hỏi NotebookLM</button>';
  }

  function optionButtons(q, order, pick, show, interactive) {
    var shuffled = order.join("") !== "ABCD";
    return order.map(function (orig, i) {
      var classes = ["opt"];
      if (pick === orig) classes.push("selected");
      if (show && orig === q.answer) classes.push("correct");
      if (show && pick && pick === orig && orig !== q.answer) classes.push("wrong");
      if (show && q.uncertain && orig === q.alternative) classes.push("alt");
      var tag = show && shuffled ? '<span class="orig">Gốc ' + orig + "</span>" : "";
      var mark = "";
      if (show && orig === q.answer) mark = '<span class="mark ok">Đúng</span>';
      else if (show && pick === orig && orig !== q.answer) mark = '<span class="mark bad">Sai</span>';
      var attrs = interactive
        ? 'data-action="pick" data-qid="' + q.id + '" data-orig="' + orig + '"'
        : "disabled";
      return (
        '<button type="button" class="' + classes.join(" ") + '" ' + attrs + ">" +
          '<span class="opt-key">' + LETTERS[i] + "</span>" +
          '<span class="opt-text">' + escapeHtml(q.options[orig]) + "</span>" +
          tag + mark +
        "</button>"
      );
    }).join("");
  }

  function questionCard(item, opts) {
    var q = getQuestion(item.id);
    if (!q) return "";
    var order = item.order || LETTERS.slice();
    var pick = opts.pick || null;
    var show = !!opts.showSolution;
    var interactive = !!opts.interactive;
    var detailed = opts.uncertainDetail !== false && (show || opts.alwaysUncertain);
    var html = '<article class="q-card' + (q.uncertain ? " uncertain" : "") + '" id="q-' + q.id + '">';
    html += '<p class="q-kicker">Câu ' + q.id + " · Phần " + q.part + ". " + escapeHtml(partMeta(q.part).name) + "</p>";
    html += uncertainBlock(q, detailed || !!opts.alwaysUncertain);
    html += "<h3>" + escapeHtml(q.question) + "</h3>";
    html += '<div class="opts" role="group" aria-label="Phương án câu ' + q.id + '">';
    html += optionButtons(q, order, pick, show, interactive);
    html += "</div>";
    if (show) {
      if (opts.showPick) {
        html += "<p><strong>Bạn chọn: " + (pick ? escapeHtml(pick) : "(bỏ trống)") + "</strong></p>";
      }
      html += "<p><strong>Đáp án đúng: " + escapeHtml(q.answer) + "</strong></p>";
      if (q.explanation) html += '<p class="explain"><strong>Căn cứ:</strong> ' + escapeHtml(q.explanation) + "</p>";
      if (q.uncertain && pick && pick === q.alternative) {
        html += '<p class="alt-note">Bạn chọn phương án thay thế – câu này chưa chắc chắn, hãy kiểm tra lại với NotebookLM.</p>';
      }
      if (opts.reviewActions && pick === q.answer) {
        if (state.dropped[q.id]) {
          html += '<p class="muted">Đã bỏ khỏi danh sách câu sai.</p>';
        } else {
          html += '<div class="row">' +
            '<button type="button" class="btn btn-primary" data-action="drop-wrong" data-qid="' + q.id + '">Bỏ khỏi danh sách câu sai</button>' +
            '<button type="button" class="btn" data-action="keep-wrong" data-qid="' + q.id + '">Giữ lại</button>' +
          "</div>";
        }
      } else if (opts.reviewActions && pick !== q.answer) {
        html += '<p class="muted">Câu này vẫn nằm trong danh sách ôn sai.</p>';
      }
    }
    html += '<div class="row">' + nlmButton(q) + "</div>";
    html += "</article>";
    return html;
  }

  function answeredCount(session) {
    return session.items.filter(function (item) { return !!session.answers[item.id]; }).length;
  }

  function paletteHtml() {
    var session = state.session;
    return session.items.map(function (item, index) {
      var q = getQuestion(item.id);
      var classes = [];
      if (session.layout !== "list" && index === session.index) classes.push("current");
      if (session.answers[item.id]) classes.push("answered");
      if (session.flagged[item.id]) classes.push("flagged");
      if (q && q.uncertain && !session.answers[item.id]) classes.push("unc");
      var action = session.layout === "list" ? "jump" : "goto";
      var extra = session.layout === "list" ? ' data-qid="' + item.id + '"' : ' data-index="' + index + '"';
      return '<button type="button" class="' + classes.join(" ") + '" data-action="' + action + '"' + extra + ">" + (index + 1) + "</button>";
    }).join("");
  }

  function quizBodyHtml() {
    var session = state.session;
    if (session.layout === "list") {
      return session.items.map(function (item) {
        var revealed = !!session.revealed[item.id];
        return questionCard(item, {
          pick: session.answers[item.id],
          showSolution: revealed,
          interactive: !(session.immediate && revealed),
          showPick: revealed,
          alwaysUncertain: true,
          reviewActions: session.mode === "review" && revealed
        });
      }).join("");
    }
    var item = session.items[session.index];
    var revealed = !!session.revealed[item.id];
    var card = questionCard(item, {
      pick: session.answers[item.id],
      showSolution: revealed,
      interactive: !(session.immediate && revealed),
      showPick: revealed,
      alwaysUncertain: true,
      reviewActions: session.mode === "review" && revealed
    });
    var last = session.index >= session.items.length - 1;
    card += '<div class="quiz-nav">' +
      '<button type="button" class="btn" data-action="prev"' + (session.index === 0 ? " disabled" : "") + ">Câu trước</button>" +
      '<button type="button" class="btn" data-action="flag" data-qid="' + item.id + '">' + (session.flagged[item.id] ? "Bỏ đánh dấu" : "Đánh dấu xem lại") + "</button>" +
      (last
        ? '<button type="button" class="btn btn-primary" data-action="submit">Nộp bài</button>'
        : '<button type="button" class="btn btn-primary" data-action="next">Câu tiếp</button>') +
    "</div>";
    card += '<p class="kbd-hint">Phím A/B/C/D hoặc 1/2/3/4 để chọn · mũi tên trái/phải để chuyển câu</p>';
    return card;
  }

  function topExamScore() {
    var best = null;
    stats.exams.forEach(function (row) {
      if (!row || row.score == null) return;
      if (best === null || Number(row.score) > best) best = Number(row.score);
    });
    return best;
  }

  function modeIcon(name) {
    var paths = {
      random: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h2v2h-2zM18 14h2v2h-2zM14 14h2v2h-2zM18 18h2v2h-2z",
      exams: "M6 3h9l3 3v15H6zM15 3v4h4M8 11h8M8 15h8",
      parts: "M4 6h16M4 12h16M4 18h10",
      answers: "M5 5h14v14H5zM8 9h8M8 13h5",
      review: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4",
      stats: "M5 19V10M12 19V5M19 19v-7",
      docs: "M6 3h8l4 4v14H6zM14 3v5h5M8 13h8M8 17h5"
    };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
  }

  function htmlHome() {
    var course = META.course || {};
    var sum = overall();
    var best = topExamScore();
    return (
      '<section class="hero">' +
        '<p class="kicker">' + escapeHtml(course.school || "") + "</p>" +
        "<h1>" + escapeHtml(course.name || "Ôn tập") + "</h1>" +
        '<p class="muted">' + escapeHtml(course.code || "") + " · " + escapeHtml(String(course.credits || "")) + " tín chỉ · " + escapeHtml(course.semester || "") + "</p>" +
        "<p>Giảng viên: <strong>" + escapeHtml(course.lecturer || "") + "</strong></p>" +
        "<p>Ngân hàng " + QUESTIONS.length + " câu · " + (META.uncertainCount || 0) + " câu chưa chắc chắn được tô vàng trong mọi chế độ.</p>" +
      "</section>" +
      '<section class="summary">' +
        '<div class="summary-tile"><span class="muted">Đã làm</span><strong>' + sum.done + "/" + sum.total + '</strong><span class="muted">câu</span></div>' +
        '<div class="summary-tile"><span class="muted">Tỷ lệ đúng</span><strong>' + sum.rate + '%</strong><span class="muted">theo số lượt làm</span></div>' +
        '<div class="summary-tile"><span class="muted">Câu sai cần ôn</span><strong>' + sum.wrong + '</strong><span class="muted">trong danh sách</span></div>' +
        '<div class="summary-tile"><span class="muted">Điểm đề cao nhất</span><strong>' + (best === null ? "—" : formatScore(best)) + '</strong><span class="muted">hệ 10</span></div>' +
      "</section>" +
      '<section class="menu-grid">' +
        menuCard("random", "Ngẫu nhiên", "Chọn số câu, lọc phần, xáo trộn, hẹn giờ") +
        menuCard("exams", "Theo đề", "6 đề thi thử, mỗi đề 40 câu") +
        menuCard("parts", "Theo phần", "6 phần chủ đề, từng câu hoặc danh sách") +
        menuCard("answers", "Xem đáp án", "199 câu, tìm kiếm và lọc") +
        menuCard("review", "Ôn câu sai", sum.wrong ? sum.wrong + " câu đang cần ôn" : "Chưa có câu sai") +
        menuCard("stats", "Thống kê", "Tiến độ theo phần và lịch sử đề") +
        menuCard("docs", "Tài liệu", "Hướng dẫn NotebookLM, " + docCount() + " file xem hoặc tải về") +
      "</section>"
    );
  }

  function menuCard(nav, title, desc) {
    return '<button type="button" class="menu-card" data-nav="' + nav + '"><span class="mode-icon">' + modeIcon(nav) + '</span><span class="mode-copy"><strong>' + escapeHtml(title) + "</strong><small>" + escapeHtml(desc) + "</small></span></button>";
  }

  function htmlRandom() {
    var parts = (META.parts || []).map(function (p) {
      return '<label class="check"><input type="checkbox" name="part" value="' + p.id + '" checked> Phần ' + p.id + ". " + escapeHtml(p.name) + " (" + p.count + ")</label>";
    }).join("");
    return (
      "<h1>Ngẫu nhiên</h1>" +
      '<form id="random-form" novalidate>' +
        "<fieldset><legend>Số câu</legend><div class=\"choices\">" +
          radioCount("10", true) + radioCount("20") + radioCount("40") + radioCount("50") +
          radioCount("199", false, "Tất cả (199)") +
          '<label class="check"><input type="radio" name="count" value="custom"> Nhập số</label>' +
        "</div>" +
        '<div id="custom-count-wrap" hidden><input type="number" name="customCount" min="1" max="199" value="15" aria-label="Số câu tuỳ ý"></div>' +
        "</fieldset>" +
        "<fieldset><legend>Phần</legend>" + parts + "</fieldset>" +
        "<fieldset><legend>Lọc thêm</legend>" +
          '<label class="check"><input type="checkbox" name="onlyUncertain"> Chỉ câu chưa chắc chắn</label>' +
          '<label class="check"><input type="checkbox" name="onlyWrong"> Chỉ câu từng làm sai</label>' +
        "</fieldset>" +
        "<fieldset><legend>Cách làm</legend>" +
          '<label class="check"><input type="checkbox" name="shuffleQ" checked> Xáo trộn câu hỏi</label>' +
          '<label class="check"><input type="checkbox" name="shuffleO" checked> Xáo trộn phương án</label>' +
          '<div class="choices">' +
            '<label class="check"><input type="radio" name="mode" value="practice" checked> Hiện đáp án ngay sau mỗi câu</label>' +
            '<label class="check"><input type="radio" name="mode" value="exam"> Chỉ hiện khi nộp bài</label>' +
          "</div>" +
        "</fieldset>" +
        "<fieldset><legend>Hẹn giờ</legend>" +
          '<select id="timer-select" name="timer">' +
            '<option value="none">Không giới hạn</option>' +
            '<option value="10">10 phút</option>' +
            '<option value="20">20 phút</option>' +
            '<option value="30">30 phút</option>' +
            '<option value="40">40 phút</option>' +
            '<option value="50">50 phút</option>' +
            '<option value="60">60 phút</option>' +
            '<option value="custom">Tuỳ chọn</option>' +
          "</select>" +
          '<div id="timer-custom-wrap" hidden><input type="number" name="customTimer" min="1" max="300" value="25" aria-label="Số phút tuỳ chọn"> phút</div>' +
        "</fieldset>" +
        '<button type="submit" class="btn btn-primary">Bắt đầu</button>' +
      "</form>"
    );
  }

  function radioCount(value, checked, label) {
    return '<label class="check"><input type="radio" name="count" value="' + value + '"' + (checked ? " checked" : "") + "> " + (label || value + " câu") + "</label>";
  }

  function htmlExams() {
    var es = META.examStructure || {};
    var note = (es.format ? escapeHtml(es.format) + ". " : "") +
      "Mỗi đề " + (es.questionsPerExam || 40) + " câu / " + (es.points || 10) + " điểm (mỗi câu 0,25). " +
      escapeHtml(es.durationNote || "");
    var cards = EXAMS.map(function (ex) {
      var best = bestScore(ex.id);
      var selected = function (min) { return ex.durationMinutes === min ? " selected" : ""; };
      return (
        '<article class="panel">' +
          "<h2>" + escapeHtml(ex.name) + "</h2>" +
          "<p>" + ex.count + " câu · mặc định " + ex.durationMinutes + " phút</p>" +
          "<p><strong>" + (best === null ? "Chưa làm" : "Cao nhất: " + formatScore(best) + "/10") + "</strong></p>" +
          '<label for="dur-' + ex.id + '">Thời gian</label>' +
          '<select id="dur-' + ex.id + '" data-role="exam-timer" data-exam="' + ex.id + '">' +
            '<option value="30"' + selected(30) + ">30 phút</option>" +
            '<option value="40"' + selected(40) + ">40 phút</option>" +
            '<option value="50"' + selected(50) + ">50 phút</option>" +
            '<option value="60"' + selected(60) + ">60 phút</option>" +
            '<option value="none">Không giới hạn</option>' +
            '<option value="custom">Tuỳ chọn</option>' +
          "</select>" +
          '<div id="dur-custom-' + ex.id + '" hidden><input id="dur-input-' + ex.id + '" type="number" min="1" max="300" value="' + ex.durationMinutes + '" aria-label="Phút tuỳ chọn cho ' + escapeHtml(ex.name) + '"> phút</div>' +
          '<label class="check"><input type="checkbox" id="shuf-' + ex.id + '"> Xáo trộn phương án</label>' +
          '<button type="button" class="btn btn-primary" data-action="start-exam" data-exam="' + ex.id + '">Vào đề</button>' +
        "</article>"
      );
    }).join("");
    return "<h1>Học theo đề</h1><p class=\"muted\">" + note + "</p><div class=\"card-grid\">" + cards + "</div>";
  }

  function htmlParts() {
    var cards = (META.parts || []).map(function (p) {
      var prog = partProgress(p.id);
      return (
        '<article class="panel">' +
          "<h2>Phần " + p.id + "</h2>" +
          "<p>" + escapeHtml(p.name) + "</p>" +
          "<p>" + p.count + " câu · " + p.uncertainCount + " câu chưa chắc chắn</p>" +
          "<p>Đã học " + prog.learned + "% · Đúng " + (prog.done ? pct(prog.lastOk, prog.done) : 0) + "% lần gần nhất</p>" +
          '<div class="bar" aria-hidden="true"><span style="width:' + prog.learned + '%"></span></div>' +
          '<label class="check"><input type="checkbox" id="part-shuf-' + p.id + '"> Xáo trộn câu hỏi</label>' +
          '<label class="check"><input type="checkbox" id="part-shuf-o-' + p.id + '"> Xáo trộn phương án</label>' +
          '<label class="check"><input type="checkbox" id="part-imm-' + p.id + '" checked> Hiện đáp án ngay sau mỗi câu</label>' +
          '<div class="row">' +
            '<button type="button" class="btn btn-primary" data-action="start-part" data-part="' + p.id + '" data-layout="single">Từng câu</button>' +
            '<button type="button" class="btn" data-action="start-part" data-part="' + p.id + '" data-layout="list">Danh sách</button>' +
          "</div>" +
        "</article>"
      );
    }).join("");
    return "<h1>Học theo phần</h1><p class=\"muted\">Làm theo thứ tự số câu gốc. Bật xáo trộn nếu muốn đảo câu hoặc phương án.</p><div class=\"card-grid\">" + cards + "</div>";
  }

  function matchQuery(q, raw) {
    var trimmed = String(raw || "").trim();
    var n = norm(trimmed);
    if (!n) return true;
    if (/^\d+$/.test(trimmed) || /^cau\s+\d+$/.test(n)) {
      var id = trimmed.match(/\d+/)[0];
      return String(q.id) === id;
    }
    var hay = norm([q.question, q.options.A, q.options.B, q.options.C, q.options.D].join(" "));
    return hay.indexOf(n) !== -1;
  }

  function filteredQuestions() {
    var f = state.filters;
    return QUESTIONS.filter(function (q) {
      if (f.part !== "all" && String(q.part) !== String(f.part)) return false;
      if (f.uncertain && !q.uncertain) return false;
      if (f.wrong && !everWrong(q.id)) return false;
      if (!matchQuery(q, f.query)) return false;
      return true;
    });
  }

  function htmlAnswers() {
    var f = state.filters;
    var options = '<option value="all"' + (f.part === "all" ? " selected" : "") + ">Tất cả</option>";
    (META.parts || []).forEach(function (p) {
      options += '<option value="' + p.id + '"' + (String(f.part) === String(p.id) ? " selected" : "") + ">Phần " + p.id + "</option>";
    });
    return (
      "<h1>Xem toàn bộ đáp án</h1>" +
      '<div class="answer-tools">' +
        '<div class="filters">' +
          '<input id="qsearch" type="search" placeholder="Tìm câu hỏi, phương án hoặc số câu" value="' + escapeHtml(f.query) + '" aria-label="Tìm kiếm">' +
          '<select id="part-filter" aria-label="Lọc theo phần">' + options + "</select>" +
        "</div>" +
        '<label class="check"><input type="checkbox" id="only-unc"' + (f.uncertain ? " checked" : "") + "> Chỉ câu chưa chắc chắn</label>" +
        '<label class="check"><input type="checkbox" id="only-wrong"' + (f.wrong ? " checked" : "") + "> Chỉ câu từng làm sai</label>" +
        '<p id="answer-count"></p>' +
      "</div>" +
      '<div id="answer-list"></div>'
    );
  }

  function paintAnswers() {
    var list = document.getElementById("answer-list");
    var count = document.getElementById("answer-count");
    if (!list || !count) return;
    var rows = filteredQuestions();
    count.textContent = "Hiển thị " + rows.length + "/" + QUESTIONS.length + " câu";
    if (!rows.length) {
      list.innerHTML = '<p class="muted">Không có câu nào khớp bộ lọc.</p>';
      return;
    }
    var grid = rows.map(function (q) {
      return '<button type="button" class="' + (q.uncertain ? "uncertain" : "") + '" data-action="jump" data-qid="' + q.id + '">' + q.id + "<small>" + q.answer + "</small></button>";
    }).join("");
    var cards = rows.map(function (q) {
      return questionCard({ id: q.id, order: LETTERS.slice() }, {
        showSolution: true,
        interactive: false,
        alwaysUncertain: true,
        showPick: false
      });
    }).join("");
    list.innerHTML = '<h2>Bảng tra nhanh</h2><div class="key-grid">' + grid + "</div>" + cards;
  }

  function docCount() {
    var n = 0;
    DOCS.forEach(function (group) { n += (group.files || []).length; });
    return n;
  }

  function docLabel(name) {
    return String(name || "").replace(/\.[^.]+$/, "").replace(/_/g, " ");
  }

  function docExt(name) {
    var parts = String(name || "").split(".");
    return (parts.length > 1 ? parts.pop() : "").toLowerCase();
  }

  function fileIcon(name) {
    var ext = docExt(name) === "docx" ? "docx" : "pdf";
    return '<span class="file-icon file-' + ext + '" aria-hidden="true">' + ext.toUpperCase() + "</span>";
  }

  function docMatches(file, query) {
    if (!query) return true;
    var hay = norm(file.name + " " + docLabel(file.name));
    return hay.indexOf(query) !== -1;
  }

  function docCard(file) {
    var href = encodeURI(file.path);
    var label = docLabel(file.name);
    return (
      '<article class="doc-card">' +
        fileIcon(file.name) +
        '<div class="doc-copy">' +
          "<strong>" + escapeHtml(label) + "</strong>" +
          '<span class="muted">' + escapeHtml(String(file.sizeKB)) + " KB · " + escapeHtml(docExt(file.name).toUpperCase()) + "</span>" +
        "</div>" +
        '<div class="doc-actions">' +
          '<a class="btn btn-primary" href="' + escapeHtml(href) + '" target="_blank" rel="noopener">Xem</a>' +
          '<a class="btn" href="' + escapeHtml(href) + '" download="' + escapeHtml(file.name) + '">Tải về</a>' +
        "</div>" +
      "</article>"
    );
  }

  function promptBlock(id, title) {
    return (
      '<div class="prompt-block">' +
        "<h3>" + escapeHtml(title) + "</h3>" +
        '<pre class="prompt-text">' + escapeHtml(NLM_PROMPTS[id]) + "</pre>" +
        '<button type="button" class="btn btn-primary" data-action="copy-prompt" data-prompt="' + id + '">Sao chép ' + escapeHtml(title.toLowerCase()) + "</button>" +
      "</div>"
    );
  }

  function htmlNlmGuide() {
    var url = (META.notebookLM && META.notebookLM.url) || "";
    return (
      '<section class="nlm-guide" aria-labelledby="nlm-guide-title">' +
        '<h2 id="nlm-guide-title">Dùng tài liệu với NotebookLM</h2>' +
        "<p>File câu hỏi có <strong>26 trang</strong> và không đánh số câu. NotebookLM cắt câu trả lời khi quá dài, nên hỏi <strong>4 lượt</strong>, mỗi lượt vài chục câu. Làm hết lượt này rồi mới sang lượt sau. Nếu giữa lượt thấy dòng <strong>DỪNG Ở CÂU</strong>, dán prompt làm tiếp và sửa số câu, đến hết trang của lượt đó.</p>" +
        '<ol class="guide-steps">' +
          "<li>" +
            "<strong>Mở notebook</strong>" +
            "<p>Notebook đã có sẵn nguồn. Mở tab mới, đăng nhập Google nếu được hỏi.</p>" +
            '<p><a class="btn btn-primary" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">Mở NotebookLM</a></p>' +
          "</li>" +
          "<li>" +
            "<strong>Bật nguồn</strong>" +
            "<p>Trong notebook, mở danh sách nguồn. Giữ bật file câu hỏi <strong>CAU CO BAN (SV ON TAP) 2026</strong> cùng slide chương 1, chương 3, đề cương, Quyết định 615, quy hoạch TP.HCM và các bài lịch sử. Có thể bấm <strong>Chọn tất cả</strong>.</p>" +
            "<p>Thiếu file thì bấm <strong>+ Thêm nguồn</strong>, tải file ở mục bên dưới rồi tải lên. Không đưa file đáp án Word vào notebook trước khi hỏi, vì notebook sẽ chép đáp án có sẵn thay vì đối chiếu bài giảng.</p>" +
          "</li>" +
          "<li>" +
            "<strong>Dán lần lượt 4 prompt</strong>" +
            "<p>Mỗi lần chỉ dán một prompt vào ô chat. Chờ bảng đáp án của lượt đó xong rồi mới dán lượt kế. Số câu là thứ tự xuất hiện trong file, tính từ trang 1.</p>" +
            promptBlock("p1", "Lượt 1 · trang 1–7") +
            promptBlock("p2", "Lượt 2 · trang 8–14") +
            promptBlock("p3", "Lượt 3 · trang 15–21") +
            promptBlock("p4", "Lượt 4 · trang 22–26, hết file") +
            promptBlock("more", "Làm tiếp khi bị dừng giữa lượt") +
          "</li>" +
          "<li>" +
            "<strong>Kiểm tra đã hết file</strong>" +
            "<p>Lượt 4 phải tới câu cuối của trang 26. Ghép bốn bảng đáp án lại. Đối chiếu với file đáp án Word trong mục Câu hỏi ôn tập nếu cần.</p>" +
          "</li>" +
        "</ol>" +
      "</section>"
    );
  }

  function htmlDocs() {
    return (
      "<h1>Tài liệu</h1>" +
      htmlNlmGuide() +
      '<div class="answer-tools">' +
        '<input id="doc-search" type="search" placeholder="Tìm theo tên file" value="' + escapeHtml(state.docsQuery) + '" aria-label="Tìm tài liệu">' +
        '<p id="doc-count"></p>' +
      "</div>" +
      '<div id="doc-list"></div>'
    );
  }

  function paintDocs() {
    var list = document.getElementById("doc-list");
    var count = document.getElementById("doc-count");
    if (!list || !count) return;
    var query = norm(state.docsQuery);
    var total = docCount();
    if (!DOCS.length) {
      count.textContent = "Hiển thị 0/0 tài liệu";
      list.innerHTML = '<p class="muted">Chưa có dữ liệu tài liệu.</p>';
      return;
    }
    var shown = 0;
    function filesOf(group) {
      return (group.files || []).filter(function (file) { return docMatches(file, query); });
    }
    function grid(files) {
      shown += files.length;
      return '<div class="doc-grid">' + files.map(docCard).join("") + "</div>";
    }
    var top = "";
    DOCS.forEach(function (group) {
      if (group.group !== "1-cau-hoi-on-tap") return;
      var files = filesOf(group);
      if (!files.length) return;
      top += '<section class="doc-group doc-feature"><h2>Câu hỏi ôn tập</h2>' + grid(files) + "</section>";
    });
    var groups = "";
    DOCS.forEach(function (group) {
      if (group.group === "1-cau-hoi-on-tap") return;
      var files = filesOf(group);
      if (!files.length) return;
      groups += '<section class="doc-group"><h3>' + escapeHtml(group.title) + "</h3>" + grid(files) + "</section>";
    });
    var bottom = groups ? '<section class="doc-library"><h2>Tài liệu tham khảo, tra cứu thông tin</h2>' + groups + "</section>" : "";
    count.textContent = "Hiển thị " + shown + "/" + total + " tài liệu";
    list.innerHTML = top + bottom || '<p class="muted">Không có tài liệu khớp từ khóa.</p>';
  }

  function htmlReview() {
    var n = stats.wrongIds.length;
    if (!n) {
      return "<h1>Ôn câu sai</h1><p>Chưa có câu sai. Câu làm sai hoặc bỏ trống khi nộp bài sẽ xuất hiện ở đây.</p>";
    }
    return (
      "<h1>Ôn câu sai</h1>" +
      "<p><strong>" + n + "</strong> câu đang cần ôn (gồm câu làm sai và câu bỏ trống khi nộp bài).</p>" +
      '<label class="check"><input type="checkbox" id="review-shuffle" checked> Xáo trộn câu hỏi</label>' +
      '<label class="check"><input type="checkbox" id="review-shuffle-o" checked> Xáo trộn phương án</label>' +
      '<div class="row">' +
        '<button type="button" class="btn btn-primary" data-action="start-review">Làm lại</button>' +
        '<button type="button" class="btn" data-action="open-flash">Flashcard</button>' +
        '<button type="button" class="btn btn-danger" data-action="clear-wrong">Xoá danh sách câu sai</button>' +
      "</div>"
    );
  }

  function htmlStats() {
    var sum = overall();
    var parts = (META.parts || []).map(function (p) {
      var prog = partProgress(p.id);
      return (
        '<div class="bar-row">' +
          "<strong>Phần " + p.id + ". " + escapeHtml(p.name) + "</strong>" +
          "<p class=\"muted\">Đã làm " + prog.done + "/" + prog.total +
            " · đúng " + prog.lastOk + " · sai " + prog.lastWrong +
            " (lần gần nhất) · tỷ lệ các lượt " + prog.rate + "%</p>" +
          '<div class="bar" aria-hidden="true"><span style="width:' + prog.rate + '%"></span></div>' +
        "</div>"
      );
    }).join("");
    var history = stats.exams.slice().reverse().map(function (row) {
      var when = row.at ? new Date(row.at).toLocaleString("vi-VN") : "";
      return "<li><strong>" + escapeHtml(row.name || "Đề") + "</strong> · " +
        formatScore(row.score) + "/10 · " + row.correct + "/" + row.total +
        " · " + formatPlayed(row.seconds || 0) + "<br><span class=\"muted\">" + escapeHtml(when) + "</span></li>";
    }).join("");
    return (
      "<h1>Thống kê</h1>" +
      (memoryMode ? '<p class="alt-note">Trình duyệt không cho lưu trên máy này. Thống kê chỉ giữ trong phiên làm việc.</p>' : "") +
      '<section class="summary">' +
        '<div class="summary-tile"><span class="muted">Đã làm</span><strong>' + sum.done + "/" + sum.total + "</strong></div>" +
        '<div class="summary-tile"><span class="muted">Tỷ lệ đúng</span><strong>' + sum.rate + "%</strong><span class=\"muted\">" + sum.correct + "/" + sum.attempts + " lượt</span></div>" +
        '<div class="summary-tile"><span class="muted">Cần ôn</span><strong>' + sum.wrong + "</strong></div>" +
      "</section>" +
      "<h2>Theo phần</h2>" + parts +
      "<h2>Lịch sử làm đề</h2>" +
      (history ? '<ul class="history">' + history + "</ul>" : "<p>Chưa làm đề nào.</p>") +
      '<p><button type="button" class="btn btn-danger" data-action="reset-stats">Đặt lại thống kê</button></p>'
    );
  }

  function htmlQuiz() {
    var session = state.session;
    var done = answeredCount(session);
    var total = session.items.length;
    var width = pct(done, total);
    var timerLabel = session.endAt ? formatClock(Math.max(0, Math.ceil((session.endAt - Date.now()) / 1000))) : formatClock(Math.floor((Date.now() - session.startedAt) / 1000));
    var timerCaption = session.endAt ? "Còn lại" : "Đã làm";
    return (
      '<div class="quiz-layout">' +
        '<div class="quiz-main">' +
          "<h1>" + escapeHtml(session.title) + "</h1>" +
          '<p id="progress" class="muted">Đã trả lời ' + done + "/" + total + " · Câu " + (session.layout === "list" ? "danh sách" : (session.index + 1) + "/" + total) + "</p>" +
          '<div class="track" aria-hidden="true"><span id="progress-bar" style="width:' + width + '%"></span></div>' +
          '<div id="quiz-body">' + quizBodyHtml() + "</div>" +
        "</div>" +
        '<aside class="quiz-side" id="quiz-side">' +
          '<button type="button" class="drawer-handle" data-action="toggle-drawer" aria-expanded="false" aria-controls="quiz-side-body"><span>Số câu</span><span class="timer' + (session.endAt && (session.endAt - Date.now()) <= 60000 ? " danger" : "") + '" id="timer-peek">' + timerLabel + "</span></button>" +
          '<div class="side-body" id="quiz-side-body">' +
            '<div class="side-head"><span class="muted">' + timerCaption + '</span><span class="timer' + (session.endAt && (session.endAt - Date.now()) <= 60000 ? " danger" : "") + '" id="timer">' + timerLabel + "</span></div>" +
            '<div class="row">' +
              '<button type="button" class="btn btn-primary" data-action="submit">Nộp bài</button>' +
              '<button type="button" class="btn" data-action="quit">Thoát</button>' +
            "</div>" +
            '<div class="palette" id="palette">' + paletteHtml() + "</div>" +
          "</div>" +
        "</aside>" +
      "</div>"
    );
  }

  function htmlResult() {
    var session = state.session;
    var total = session.items.length;
    var correct = session.correctCount || 0;
    var rate = pct(correct, total);
    var scoreBlock = "";
    if (session.mode === "exam") {
      scoreBlock = '<div><span class="muted">Điểm hệ 10</span><strong>' + formatScore(score10(correct)) + "</strong></div>";
    } else {
      scoreBlock = '<div><span class="muted">Tỷ lệ</span><strong>' + rate + "%</strong></div>";
    }
    var cards = session.items.map(function (item) {
      return questionCard(item, {
        pick: session.answers[item.id] || null,
        showSolution: true,
        interactive: false,
        showPick: true,
        alwaysUncertain: true,
        reviewActions: session.mode === "review"
      });
    }).join("");
    return (
      "<h1>Kết quả · " + escapeHtml(session.title) + "</h1>" +
      '<section class="score-grid">' +
        "<div><span class=\"muted\">Đúng</span><strong>" + correct + "/" + total + "</strong></div>" +
        scoreBlock +
        "<div><span class=\"muted\">Thời gian làm</span><strong>" + formatPlayed(session.finishedIn || 0) + "</strong></div>" +
      "</section>" +
      '<div class="row">' +
        '<button type="button" class="btn btn-primary" data-action="retry">Làm lại</button>' +
        '<button type="button" class="btn" data-nav="home">Về trang chủ</button>' +
      "</div>" +
      "<h2>Xem lại toàn bộ</h2>" + cards
    );
  }

  function htmlFlash() {
    var ids = state.flashIds;
    if (!ids.length) return "<h1>Flashcard</h1><p>Không còn câu sai.</p>";
    var id = ids[state.flashIndex];
    var q = getQuestion(id);
    if (!q) return "<h1>Flashcard</h1><p>Không đọc được câu hỏi.</p>";
    var face;
    if (!state.flashFlipped) {
      var opts = LETTERS.map(function (letter) {
        return "<p><strong>" + letter + ".</strong> " + escapeHtml(q.options[letter]) + "</p>";
      }).join("");
      face = '<div class="flash-face" data-action="flip"><p class="q-kicker">Câu ' + q.id + "</p>" +
        uncertainBlock(q, false) +
        "<h2>" + escapeHtml(q.question) + "</h2>" + opts +
        '<p class="muted">Bấm để lật</p></div>';
    } else {
      face = '<div class="flash-face" data-action="flip">' +
        questionCard({ id: q.id, order: LETTERS.slice() }, {
          showSolution: true,
          interactive: false,
          alwaysUncertain: true
        }) +
      "</div>";
    }
    return (
      "<h1>Flashcard</h1>" +
      "<p>Thẻ " + (state.flashIndex + 1) + "/" + ids.length + " · còn " + stats.wrongIds.length + " câu sai</p>" +
      face +
      '<div class="row">' +
        nlmButton(q) +
        '<button type="button" class="btn" data-action="flash-prev">Trước</button>' +
        '<button type="button" class="btn" data-action="flash-next">Sau</button>' +
        '<button type="button" class="btn btn-primary" data-action="flash-remember">Đã nhớ</button>' +
        '<button type="button" class="btn" data-action="flash-forget">Chưa nhớ</button>' +
      "</div>"
    );
  }

  function refreshQuiz(scrollToId) {
    var palette = document.getElementById("palette");
    var body = document.getElementById("quiz-body");
    var progress = document.getElementById("progress");
    var bar = document.getElementById("progress-bar");
    if (!palette || !body || !state.session) {
      render();
      return;
    }
    var session = state.session;
    var done = answeredCount(session);
    palette.innerHTML = paletteHtml();
    body.innerHTML = quizBodyHtml();
    if (progress) {
      var place = session.layout === "list" ? "danh sách" : (session.index + 1) + "/" + session.items.length;
      progress.textContent = "Đã trả lời " + done + "/" + session.items.length + " · Câu " + place;
    }
    if (bar) bar.style.width = pct(done, session.items.length) + "%";
    var peek = document.getElementById("timer-peek");
    var timer = document.getElementById("timer");
    if (peek && timer) peek.textContent = timer.textContent;
    updateChrome();
    if (scrollToId) {
      var el = document.getElementById("q-" + scrollToId);
      if (el) el.scrollIntoView({ block: "start" });
    }
  }

  function render() {
    updateChrome();
    var app = document.getElementById("app");
    if (!app) return;
    if (!QUESTIONS.length || !META.course) {
      app.innerHTML = "<p>Thiếu dữ liệu câu hỏi. Hãy mở đủ thư mục, gồm các file trong data/.</p>";
      return;
    }
    if (state.screen === "quiz" && (!state.session || state.session.submitted)) {
      state.screen = state.session && state.session.submitted ? "result" : "home";
    }
    if (state.screen === "result" && !state.session) state.screen = "home";
    switch (state.screen) {
      case "home": app.innerHTML = htmlHome(); break;
      case "random": app.innerHTML = htmlRandom(); break;
      case "exams": app.innerHTML = htmlExams(); break;
      case "parts": app.innerHTML = htmlParts(); break;
      case "answers":
        app.innerHTML = htmlAnswers();
        paintAnswers();
        break;
      case "review": app.innerHTML = htmlReview(); break;
      case "stats": app.innerHTML = htmlStats(); break;
      case "docs":
        app.innerHTML = htmlDocs();
        paintDocs();
        break;
      case "quiz":
        app.innerHTML = htmlQuiz();
        startTimer();
        break;
      case "result":
        stopTimer();
        app.innerHTML = htmlResult();
        break;
      case "flash": app.innerHTML = htmlFlash(); break;
      default:
        state.screen = "home";
        app.innerHTML = htmlHome();
    }
  }

  function startRandom(form) {
    var fd = new FormData(form);
    var parts = fd.getAll("part").map(Number);
    if (!parts.length) {
      toast("Chọn ít nhất một phần", "warning");
      return;
    }
    var countRaw = fd.get("count");
    var count;
    if (countRaw === "custom") {
      count = parseInt(fd.get("customCount"), 10);
      if (!count || count < 1 || count > 199) {
        toast("Nhập số câu từ 1 đến 199", "warning");
        return;
      }
    } else {
      count = parseInt(countRaw, 10);
    }
    var pool = QUESTIONS.filter(function (q) { return parts.indexOf(q.part) !== -1; });
    if (fd.get("onlyUncertain")) pool = pool.filter(function (q) { return q.uncertain; });
    if (fd.get("onlyWrong")) pool = pool.filter(function (q) { return everWrong(q.id); });
    if (!pool.length) {
      toast("Không có câu nào khớp bộ lọc", "warning");
      return;
    }
    if (count > pool.length) {
      toast("Chỉ có " + pool.length + " câu khớp bộ lọc – sẽ làm hết", "info");
      count = pool.length;
    }
    var list = fd.get("shuffleQ") ? shuffle(pool) : pool.slice();
    list = list.slice(0, count);
    var limit = null;
    var timer = fd.get("timer");
    if (timer === "custom") {
      limit = parseInt(fd.get("customTimer"), 10);
      if (!limit || limit < 1) {
        toast("Thời gian không hợp lệ", "warning");
        return;
      }
    } else if (timer && timer !== "none") {
      limit = parseInt(timer, 10);
    }
    beginSession({
      mode: "random",
      title: "Ngẫu nhiên · " + list.length + " câu",
      questions: list,
      shuffleO: !!fd.get("shuffleO"),
      immediate: fd.get("mode") !== "exam",
      layout: "single",
      limitMin: limit
    });
  }

  function startExam(id) {
    var ex = null;
    EXAMS.forEach(function (item) { if (item.id === id) ex = item; });
    if (!ex) return;
    var sel = document.getElementById("dur-" + id);
    var minutes = null;
    if (sel && sel.value === "custom") {
      minutes = parseInt(document.getElementById("dur-input-" + id).value, 10);
      if (!minutes || minutes < 1) {
        toast("Nhập số phút hợp lệ", "warning");
        return;
      }
    } else if (sel && sel.value !== "none") {
      minutes = parseInt(sel.value, 10);
    }
    var shuffleBox = document.getElementById("shuf-" + id);
    var questions = ex.questionIds.map(getQuestion).filter(Boolean);
    beginSession({
      mode: "exam",
      title: ex.name,
      examId: ex.id,
      questions: questions,
      shuffleO: !!(shuffleBox && shuffleBox.checked),
      immediate: false,
      layout: "single",
      limitMin: minutes
    });
  }

  function startPart(partId, layout) {
    var questions = QUESTIONS.filter(function (q) { return q.part === partId; })
      .sort(function (a, b) { return a.id - b.id; });
    var shuffleQ = document.getElementById("part-shuf-" + partId);
    var shuffleO = document.getElementById("part-shuf-o-" + partId);
    var immediate = document.getElementById("part-imm-" + partId);
    if (shuffleQ && shuffleQ.checked) questions = shuffle(questions);
    var part = partMeta(partId);
    beginSession({
      mode: "part",
      title: "Phần " + partId + ". " + part.name,
      questions: questions,
      shuffleO: !!(shuffleO && shuffleO.checked),
      immediate: !immediate || immediate.checked,
      layout: layout,
      limitMin: null
    });
  }

  function startReview() {
    if (!stats.wrongIds.length) {
      toast("Chưa có câu sai", "info");
      return;
    }
    var shuffleQ = document.getElementById("review-shuffle");
    var shuffleO = document.getElementById("review-shuffle-o");
    var questions = stats.wrongIds.map(getQuestion).filter(Boolean);
    if (shuffleQ && shuffleQ.checked) questions = shuffle(questions);
    beginSession({
      mode: "review",
      title: "Ôn câu sai · " + questions.length + " câu",
      questions: questions,
      shuffleO: !shuffleO || shuffleO.checked,
      immediate: true,
      layout: "single",
      limitMin: null
    });
  }

  function openFlash() {
    if (!stats.wrongIds.length) {
      toast("Chưa có câu sai", "info");
      return;
    }
    var box = document.getElementById("review-shuffle");
    var ids = stats.wrongIds.slice();
    if (!box || box.checked) ids = shuffle(ids);
    state.flashIds = ids;
    state.flashIndex = 0;
    state.flashFlipped = false;
    navigate("flash");
  }

  function onPick(qid, orig) {
    var session = state.session;
    if (!session || session.submitted || state.screen !== "quiz") return;
    var q = getQuestion(qid);
    if (!q) return;
    if (session.immediate && session.revealed[q.id]) return;
    session.answers[q.id] = orig;
    if (session.immediate) {
      session.revealed[q.id] = true;
      recordAttempt(q.id, orig === q.answer);
    }
    refreshQuiz();
  }

  function retrySession() {
    var session = state.session;
    if (!session) return;
    session.answers = {};
    session.flagged = {};
    session.revealed = {};
    session.recorded = {};
    session.submitted = false;
    session.index = 0;
    session.historySaved = false;
    session.finishedIn = null;
    session.correctCount = 0;
    session.startedAt = Date.now();
    session.endAt = session.limitSec ? Date.now() + session.limitSec * 1000 : null;
    if (session.shuffleO) {
      session.items.forEach(function (item) { item.order = shuffle(LETTERS); });
    }
    state.dropped = {};
    state.screen = "quiz";
    if (location.hash !== "#quiz") history.pushState({ screen: "quiz" }, "", "#quiz");
    render();
  }

  function applyHash() {
    var name = (location.hash || "#home").replace(/^#/, "") || "home";
    stopTimer();
    if (name === "quiz") {
      if (state.session && !state.session.submitted) state.screen = "quiz";
      else if (state.session && state.session.submitted) state.screen = "result";
      else state.screen = "home";
    } else if (name === "result") {
      state.screen = state.session ? "result" : "home";
    } else if (name === "flash") {
      state.screen = state.flashIds && state.flashIds.length ? "flash" : "review";
    } else {
      state.screen = MAIN.indexOf(name) !== -1 ? name : "home";
    }
    render();
  }

  function bind() {
    document.addEventListener("click", function (event) {
      var el = event.target.closest("[data-action], [data-nav], #theme-btn");
      if (!el) return;
      if (el.id === "theme-btn") {
        toggleTheme();
        return;
      }
      var nav = el.getAttribute("data-nav");
      if (nav) {
        if (state.screen === "quiz" && state.session && !state.session.submitted) {
          askConfirm("Thoát bài đang làm? Câu chưa nộp sẽ không được tính vào kết quả.", function () {
            stopTimer();
            state.session = null;
            navigate(nav);
          });
          return;
        }
        navigate(nav);
        return;
      }
      var action = el.getAttribute("data-action");
      if (!action || action === "noop") return;
      if (action === "nlm") {
        askNotebookLM(getQuestion(el.getAttribute("data-qid")));
        return;
      }
      if (action === "copy-prompt") {
        var promptText = NLM_PROMPTS[el.getAttribute("data-prompt")];
        if (promptText) copyPlainText(promptText, "Đã sao chép prompt – dán (Ctrl+V) vào ô chat NotebookLM");
        return;
      }
      if (action === "pick") {
        onPick(Number(el.getAttribute("data-qid")), el.getAttribute("data-orig"));
        return;
      }
      if (action === "toggle-drawer") {
        var side = document.getElementById("quiz-side");
        if (!side) return;
        var open = side.classList.toggle("open");
        el.setAttribute("aria-expanded", open ? "true" : "false");
        return;
      }
      if (action === "goto") {
        state.session.index = Number(el.getAttribute("data-index"));
        var drawer = document.getElementById("quiz-side");
        if (drawer) drawer.classList.remove("open");
        refreshQuiz(state.session.items[state.session.index].id);
        return;
      }
      if (action === "jump") {
        var target = document.getElementById("q-" + el.getAttribute("data-qid"));
        if (target) target.scrollIntoView({ block: "start" });
        return;
      }
      if (action === "next" && state.session) {
        if (state.session.index < state.session.items.length - 1) {
          state.session.index += 1;
          refreshQuiz(state.session.items[state.session.index].id);
        }
        return;
      }
      if (action === "prev" && state.session) {
        if (state.session.index > 0) {
          state.session.index -= 1;
          refreshQuiz(state.session.items[state.session.index].id);
        }
        return;
      }
      if (action === "flag" && state.session) {
        var fid = Number(el.getAttribute("data-qid"));
        state.session.flagged[fid] = !state.session.flagged[fid];
        refreshQuiz();
        return;
      }
      if (action === "submit") {
        askConfirm("Nộp bài và xem kết quả?", finalizeSession);
        return;
      }
      if (action === "quit") {
        askConfirm("Thoát bài đang làm? Câu chưa nộp sẽ không được tính vào kết quả.", function () {
          stopTimer();
          var back = "home";
          if (state.session) {
            back = { random: "random", exam: "exams", part: "parts", review: "review" }[state.session.mode] || "home";
          }
          state.session = null;
          navigate(back);
        });
        return;
      }
      if (action === "start-exam") {
        startExam(Number(el.getAttribute("data-exam")));
        return;
      }
      if (action === "start-part") {
        startPart(Number(el.getAttribute("data-part")), el.getAttribute("data-layout"));
        return;
      }
      if (action === "start-review") {
        startReview();
        return;
      }
      if (action === "open-flash") {
        openFlash();
        return;
      }
      if (action === "clear-wrong") {
        askConfirm("Xoá hết danh sách câu sai đang ôn?", function () {
          stats.wrongIds = [];
          saveStats();
          toast("Đã xoá danh sách câu sai");
          render();
        });
        return;
      }
      if (action === "reset-stats") {
        askConfirm("Xoá toàn bộ thống kê, lịch sử đề và danh sách câu sai?", function () {
          var theme = stats.theme;
          stats = blankStats();
          stats.theme = theme;
          saveStats();
          toast("Đã đặt lại thống kê");
          render();
        });
        return;
      }
      if (action === "drop-wrong") {
        var dropId = Number(el.getAttribute("data-qid"));
        removeWrong(dropId);
        state.dropped[dropId] = true;
        saveStats();
        toast("Đã bỏ khỏi danh sách câu sai");
        if (state.screen === "quiz") refreshQuiz();
        else {
          var y = window.scrollY;
          render();
          window.scrollTo(0, y);
        }
        return;
      }
      if (action === "keep-wrong") {
        toast("Giữ trong danh sách câu sai", "info");
        return;
      }
      if (action === "retry") {
        retrySession();
        return;
      }
      if (action === "flip") {
        state.flashFlipped = !state.flashFlipped;
        render();
        return;
      }
      if (action === "flash-prev") {
        if (!state.flashIds.length) return;
        state.flashIndex = (state.flashIndex - 1 + state.flashIds.length) % state.flashIds.length;
        state.flashFlipped = false;
        render();
        return;
      }
      if (action === "flash-next" || action === "flash-forget") {
        if (!state.flashIds.length) return;
        state.flashIndex = (state.flashIndex + 1) % state.flashIds.length;
        state.flashFlipped = false;
        render();
        return;
      }
      if (action === "flash-remember") {
        var rememberId = state.flashIds[state.flashIndex];
        removeWrong(rememberId);
        state.flashIds = state.flashIds.filter(function (x) { return x !== rememberId; });
        saveStats();
        toast("Đã bỏ khỏi danh sách câu sai");
        if (!state.flashIds.length) {
          navigate("review");
          return;
        }
        if (state.flashIndex >= state.flashIds.length) state.flashIndex = 0;
        state.flashFlipped = false;
        render();
      }
    });

    document.addEventListener("submit", function (event) {
      if (event.target && event.target.id === "random-form") {
        event.preventDefault();
        startRandom(event.target);
      }
    });

    document.addEventListener("change", function (event) {
      var target = event.target;
      if (!target) return;
      if (target.id === "timer-select") {
        var wrap = document.getElementById("timer-custom-wrap");
        if (wrap) wrap.hidden = target.value !== "custom";
      }
      if (target.name === "count") {
        var countWrap = document.getElementById("custom-count-wrap");
        if (countWrap) countWrap.hidden = target.value !== "custom";
      }
      if (target.dataset && target.dataset.role === "exam-timer") {
        var custom = document.getElementById("dur-custom-" + target.dataset.exam);
        if (custom) custom.hidden = target.value !== "custom";
      }
      if (target.id === "part-filter" || target.id === "only-unc" || target.id === "only-wrong") {
        if (target.id === "part-filter") state.filters.part = target.value;
        if (target.id === "only-unc") state.filters.uncertain = target.checked;
        if (target.id === "only-wrong") state.filters.wrong = target.checked;
        paintAnswers();
      }
    });

    document.addEventListener("input", function (event) {
      if (event.target && event.target.id === "qsearch") {
        state.filters.query = event.target.value;
        paintAnswers();
      }
      if (event.target && event.target.id === "doc-search") {
        state.docsQuery = event.target.value;
        paintDocs();
      }
    });

    document.addEventListener("keydown", function (event) {
      var target = event.target;
      if (target && target.nodeType === 1 && target.closest("input, textarea, select, .swal2-popup")) return;
      if (typeof Swal !== "undefined" && Swal.isVisible()) return;
      if (state.screen === "flash") {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          var nextBtn = document.querySelector('[data-action="flash-next"]');
          if (nextBtn) nextBtn.click();
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          var prevBtn = document.querySelector('[data-action="flash-prev"]');
          if (prevBtn) prevBtn.click();
        } else if (event.key === " ") {
          event.preventDefault();
          state.flashFlipped = !state.flashFlipped;
          render();
        }
        return;
      }
      if (state.screen !== "quiz" || !state.session || state.session.layout !== "single" || state.session.submitted) return;
      var key = event.key.toLowerCase();
      var pos = { a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3 }[key];
      if (pos != null) {
        var item = state.session.items[state.session.index];
        if (item && item.order[pos]) onPick(item.id, item.order[pos]);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        if (state.session.index < state.session.items.length - 1) {
          state.session.index += 1;
          refreshQuiz(state.session.items[state.session.index].id);
        }
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (state.session.index > 0) {
          state.session.index -= 1;
          refreshQuiz(state.session.items[state.session.index].id);
        }
      }
    });

    window.addEventListener("hashchange", applyHash);
    window.addEventListener("popstate", applyHash);
  }

  initTheme();
  bind();
  var initial = (location.hash || "#home").replace(/^#/, "") || "home";
  state.screen = MAIN.indexOf(initial) !== -1 ? initial : "home";
  history.replaceState({ screen: state.screen }, "", "#" + state.screen);
  render();
})();
