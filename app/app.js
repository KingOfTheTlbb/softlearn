"use strict";

const storageKey = "ruankao-notebook-v1";
const main = document.querySelector("#main");
const navigation = document.querySelector("#navigation");
const alertBox = document.querySelector("#alert");
const letters = "ABCD";
const maximumScore = 75;
const passingScore = 45;
const blank = { attempts: {}, wrong: [], saved: [], history: [], imported: [], session: null, result: null };

let alertTimeout;
function notify(message) {
  alertBox.textContent = message;
  alertBox.hidden = false;
  clearTimeout(alertTimeout);
  alertTimeout = setTimeout(() => { alertBox.hidden = true; }, 3800);
}

let state;
try {
  state = { ...blank, ...JSON.parse(localStorage.getItem(storageKey)) };
} catch {
  state = { ...blank };
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    notify("浏览器无法保存记录，本次练习仍可继续。");
  }
}

const bank = () => [...builtInBank, ...state.imported];
const questionIndex = () => new Map(bank().map(question => [question.id, question]));
const chapterName = id => chapters.find(chapter => chapter.id === id)?.name ?? "导入题目";
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

const heading = (title, detail) => `<div class="page-heading"><h1>${title}</h1><p class="muted">${detail}</p></div>`;
const button = (label, action, attributes = "", secondary = false) =>
  `<button class="button${secondary ? " secondary" : ""}" type="button" data-action="${action}" ${attributes}>${label}</button>`;
const link = (label, route, secondary = false) =>
  `<a class="button${secondary ? " secondary" : ""}" href="#${route}">${label}</a>`;
const empty = (title, message, cta = "") =>
  `<div class="panel empty"><h3>${title}</h3><p class="muted">${message}</p>${cta}</div>`;
const formatDate = value => new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" }).format(value);

let filter = "all";
let reviewTab = "wrong";
const screens = ["home", "chapters", "mock", "annual", "review", "history", "library", "quiz", "result"];
let page;

function chapterCards(type) {
  return `<div class="card-grid">${chapters.map(chapter => {
    const questions = bank().filter(question => question.chapter === chapter.id && matchesType(question, type));
    if (!questions.length) return "";
    const attempted = questions.filter(question => state.attempts[question.id]).length;
    return `<button type="button" data-action="chapter" data-id="${chapter.id}" class="panel chapter" style="text-align:left">
      <span class="chapter-icon" aria-hidden="true">${chapter.icon}</span>
      <span><strong class="chapter-name">${chapter.name}</strong><span class="chapter-summary">${chapter.summary}</span></span>
      <span class="chapter-total">${attempted}/${questions.length} 题</span>
    </button>`;
  }).join("")}</div>`;
}

function homePage() {
  const totals = Object.values(state.attempts).reduce((result, attempt) => ({
    correct: result.correct + attempt.correct, total: result.total + attempt.total,
  }), { correct: 0, total: 0 });
  const statistics = [
    ["已练题目", Object.keys(state.attempts).length, "chapters"],
    ["选择题正确率", totals.total ? `${Math.round(totals.correct * 100 / totals.total)}%` : "—", "history"],
    ["待复习错题", state.wrong.length, "review"],
    ["收藏题目", state.saved.length, "review"],
  ];
  return `<section class="hero">
    <div><span class="eyebrow">系统集成项目管理工程师</span><h1>软考备考，从这里开始</h1>
    <p>按章节巩固考点，用限时练习检验掌握程度。</p>
    <div class="actions">${state.session ? link("继续练习", "quiz") : button("开始刷题", "quick")}${link("模拟考试", "mock", true)}</div></div>
    <div class="hero-art" aria-hidden="true"><i class="paper"></i><span class="paper front"><i></i><i></i><i></i><i></i></span><span class="spark">✧</span></div>
  </section>
  <section class="stats" aria-label="学习统计">${statistics.map(([label, value, route]) =>
    `<a class="stat" href="#${route}" ${label === "收藏题目" ? 'data-action="open-saved"' : ""}><span>${label}</span><strong>${value}</strong></a>`).join("")}</section>
  <section class="section"><div class="section-heading"><h2>章节练习</h2><a href="#chapters">全部章节</a></div>${chapterCards("all")}</section>
  <section class="section panel list-row"><div><h3>历年专题</h3><p class="muted">按年份刷基础知识考点，交卷即得分，也可查看回忆版试题。</p></div>${link("选择年份", "annual", true)}</section>`;
}

function matchesType(question, type) {
  return type === "all" || (type === "choice" ? question.options !== null : question.options === null);
}

function chaptersPage() {
  return heading("章节练习", "按科目筛选题型，选择一个章节开始练习。") + 
    `<div class="actions filters" aria-label="科目筛选">${[["all", "全部题型"], ["choice", "基础知识"], ["case", "应用技术"]].map(([id, label]) =>
      button(label, "filter", `data-id="${id}" aria-pressed="${id === filter}"`, true)).join("")}</div>${chapterCards(filter)}`;
}

function mockPage() {
  const available = bank().filter(question => question.options).length;
  const choices = [10, 20, 75].filter(count => count <= available);
  return heading("模拟考试", `基础知识限时测验 · 满分 ${maximumScore} 分 · ${passingScore} 分及格。交卷后查看答案和解析。`) + `
    <div class="panel">
      <h2>基础知识限时练习</h2><p class="muted">从基础知识题库随机抽题，每题分配 2 分钟。</p>
      <label for="mock-count">题量和限时</label>
      <select id="mock-count">${choices.map(count => `<option value="${count}">${count} 题 · ${count * 2} 分钟</option>`).join("")}</select>
      <div class="actions">${state.session?.kind === "mock" ? link("继续未交卷测验", "quiz") : ""}${button("开始限时测验", "mock", "", state.session?.kind === "mock")}</div>
    </div>`;
}

const isExam = kind => kind === "mock" || kind === "annual";
const scoreFor = record => Math.round(record.correct * maximumScore * 100 / record.choiceCount) / 100;

function annualPage() {
  const activePaper = state.session?.kind === "annual" ? state.session.paperId : null;
  return heading("历年专题", "系统集成项目管理工程师 · 基础知识") +
    `<div class="annual-overview panel">
      <div><h2>按年份练习</h2><p class="muted">专题根据历年回忆资料的考点重新编写。每套 25 题，每题 3 分，限时 50 分钟。交卷后立即判分。</p></div>
      <div class="actions"><span class="chip">满分 ${maximumScore} 分</span><span class="chip">${passingScore} 分及格</span></div>
    </div>
    <div class="card-grid annual-grid">${annualPapers.map(paper => {
      const scores = state.history.filter(record => record.paperId === paper.id).map(scoreFor);
      return `<article class="panel annual-card">
        <div class="section-heading"><h2>${paper.name}</h2><span class="chip">考点改编</span></div>
        <p class="muted">${paper.topics}</p>
        <div class="actions">${activePaper === paper.id ? link("继续作答", "quiz") : button("开始答题", "annual", `data-id="${paper.id}"`)}
          ${scores.length ? `<span class="muted">最高 ${Math.max(...scores)} 分</span>` : ""}</div>
        <ul class="link-list">${paper.links.map(([label, url]) => `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a></li>`).join("")}</ul>
      </article>`;
    }).join("")}</div>`;
}

function reviewPage() {
  const items = state[reviewTab].map(id => questionIndex().get(id)).filter(Boolean);
  return heading("错题与收藏", "选择题答错后自动加入错题。应用技术可在对照答案后标记错题。") +
    `<div class="actions filters">${[["wrong", "错题"], ["saved", "收藏"]].map(([id, title]) =>
      button(`${title} · ${state[id].length}`, "review-tab", `data-id="${id}" aria-pressed="${id === reviewTab}"`, true)).join("")}
      ${items.length ? button("练习本组", "review-all") : ""}</div>` +
    (items.length ? `<div class="list">${items.map(question =>
      `<div class="panel list-row"><div><p class="muted">${chapterName(question.chapter)}</p><h3>${escape(question.prompt)}</h3></div>${button("练习", "review-one", `data-id="${escape(question.id)}"`, true)}</div>`).join("")}</div>`
      : empty(reviewTab === "wrong" ? "暂无错题" : "暂无收藏", reviewTab === "wrong" ? "答错的题目会在这里出现。" : "答题时点击收藏，即可在这里回看。", link("进入章节练习", "chapters")));
}

function historyPage() {
  return heading("练习记录", "回看完成的章节练习、错题练习和限时测验。") +
    (state.history.length ? `<div class="list">${state.history.map((record, index) =>
      `<div class="panel list-row"><div><h3>${escape(record.title)}</h3><p class="muted">${formatDate(record.date)} · ${record.total} 题</p></div>
      <div class="actions"><strong>${isExam(record.kind) && record.choiceCount ? `${scoreFor(record)} / ${maximumScore} 分` :
        record.choiceCount ? `选择题 ${record.correct}/${record.choiceCount}` : `已作答 ${record.answered}/${record.total}`}</strong>
      ${record.ids ? button("查看结果", "history-result", `data-id="${index}"`, true) : ""}</div></div>`).join("")}</div>`
      : empty("暂无练习记录", "交卷或完成一组练习后，可在这里查看结果。", link("进入章节练习", "chapters")));
}

function libraryPage() {
  return heading("真题与导入", `当前题库包含 ${builtInBank.length} 道内置练习题和 ${state.imported.length} 道已导入题目。`) + `
    <div class="stack">
      <section class="panel"><h2>2026 年下半年真题入口</h2><p class="muted">四个批次的考生回忆版题目和机构参考答案。</p>
        <ul class="link-list">
          <li><a href="https://www.hqwx.com/rkzjzc-kaoshi/news/17926380186376.html" target="_blank" rel="noopener noreferrer">基础知识汇总</a></li>
          <li><a href="https://www.hqwx.com/rkzjzc-kaoshi/news/17926378727264.html" target="_blank" rel="noopener noreferrer">应用技术汇总</a></li>
          <li><a href="https://www.cnitpm.com/pm2/192342agvoj1umu6.html" target="_blank" rel="noopener noreferrer">信管网四批次汇总</a></li>
        </ul>
      </section>
      <section class="panel"><h2>导入自有题目</h2><p class="muted">用 JSON 模板整理题目。导入后可按章节练习，选择题也会进入限时测验。</p>
        <div class="actions">${button("下载 JSON 模板", "template", "", true)}${button("选择 JSON 文件", "import")}</div>
        <input type="file" id="question-file" accept=".json,application/json" hidden>
      </section>
    </div>`;
}

function caseEditor(question, response, checked) {
  return `<label for="draft">作答区</label><textarea id="draft" placeholder="输入你的解题步骤或要点" ${checked ? "readonly" : ""}>${escape(response ?? "")}</textarea>
    ${checked ? `<div class="feedback"><strong>参考要点</strong><p>${escape(question.explanation)}</p></div>
      ${button(state.wrong.includes(question.id) ? "移出错题" : "标记错题", "case-wrong", "", true)}`
      : button("查看参考答案", "check")}`;
}

function choiceEditor(question, response, checked, mock) {
  const correct = response === question.answer;
  return `<fieldset class="options" aria-label="选择答案">${question.options.map((option, index) => {
    const style = checked && index === question.answer ? " correct" : checked && index === response ? " incorrect" : "";
    return `<label class="option${style}"><input type="radio" name="choice" value="${index}" ${index === response ? "checked" : ""} ${checked ? "disabled" : ""}><b>${letters[index]}</b><span>${escape(option)}</span></label>`;
  }).join("")}</fieldset>${checked ? `<div class="feedback${correct ? "" : " incorrect"}"><strong>${correct ? "回答正确" : "回答有误"} · 正确答案 ${letters[question.answer]}</strong><p>${escape(question.explanation)}</p></div>` :
    mock ? "" : button("提交答案", "check", response === undefined ? "disabled" : "")}`;
}

function quizPage() {
  const session = state.session;
  if (!session) return empty("暂无进行中的练习", "请选择章节或开始一次模拟考试。", link("进入章节练习", "chapters"));
  const question = questionIndex().get(session.ids[session.position]);
  const exam = isExam(session.kind);
  const checked = !!session.checked[question.id];
  const position = session.position + 1;
  const answered = Object.keys(exam ? session.responses : session.checked).length;
  const isLast = position === session.ids.length;
  const response = session.responses[question.id];
  return `<div class="quiz">
    <div class="quiz-top"><a href="#${exam ? session.kind : "home"}">${exam ? "保存并返回" : "暂停并返回"}</a><strong>${escape(session.title)}</strong>${exam ? '<span class="timer" id="timer" aria-label="剩余时间"></span>' : ""}</div>
    <div class="progress" role="progressbar" aria-label="已答题目" aria-valuenow="${answered}" aria-valuemin="0" aria-valuemax="${session.ids.length}"><span style="width:${answered * 100 / session.ids.length}%"></span></div>
    <section class="panel quiz-panel">
      <div class="section-heading"><span class="chip">${question.options ? "单项选择题" : "案例分析"} · ${chapterName(question.chapter)}</span><span class="muted">第 ${position} / ${session.ids.length} 题</span></div>
      <h1>${escape(question.prompt)}</h1>
      ${question.options ? choiceEditor(question, response, checked, exam) : caseEditor(question, response, checked)}
      <div class="actions quiz-actions"><div class="actions">${button("上一题", "previous", position === 1 ? "disabled" : "", true)}
      ${button(state.saved.includes(question.id) ? "已收藏" : "收藏题目", "favorite", `aria-pressed="${state.saved.includes(question.id)}"`, true)}</div>
      <div class="actions">${!isLast ? button("下一题", "next", "", exam) : ""}${isLast || exam ? button(exam ? "交卷" : "完成练习", "finish") : ""}</div></div>
      ${exam ? `<div class="answer-nav" aria-label="答题卡">${session.ids.map((id, index) =>
        `<button type="button" data-action="jump" data-id="${index}" aria-label="第 ${index + 1} 题${id in session.responses ? "，已答" : "，未答"}" ${index === session.position ? 'aria-current="step"' : ""} class="${id in session.responses ? "answered" : ""}">${index + 1}</button>`).join("")}</div>` : ""}
    </section>
  </div>`;
}

function resultPage() {
  const record = state.result;
  if (!record) return historyPage();
  const questions = questionIndex();
  const exam = isExam(record.kind);
  const score = exam && record.choiceCount ? scoreFor(record) : null;
  return heading(exam ? "测验结果" : "练习结果", `${escape(record.title)} · 已作答 ${record.answered}/${record.total} 题`) +
    `<div class="panel">
    ${score !== null ? `<div class="score-hero"><h2><strong>${score}</strong> / ${maximumScore} 分</h2>
      <span class="chip${score >= passingScore ? "" : " below"}">${score >= passingScore ? "及格" : "未及格"}</span></div>
      <p class="muted">${passingScore} 分及格 · 答对 ${record.correct}/${record.choiceCount} 题 · 未作答 ${record.total - record.answered} 题</p>`
      : `<h2>${record.choiceCount ? `选择题答对 ${record.correct} / ${record.choiceCount} 题` : "案例题可对照参考要点自查"}</h2>`}
    <div class="actions">${link("错题回顾", "review")}${link("我的练习记录", "history", true)}
      ${record.kind === "annual" ? link("返回历年专题", "annual", true) : ""}</div></div>
    ${exam ? `<section class="section list"><h2>逐题解析</h2>${record.ids.map((id, index) => {
      const question = questions.get(id);
      if (!question) return "";
      const response = record.responses[id];
      return `<details class="panel"><summary>${index + 1}. ${response === question.answer ? "正确" : response === undefined ? "未作答" : "错误"} · ${escape(question.prompt)}</summary>
        <ol class="result-options" type="A">${question.options.map((option, optionIndex) => `<li${optionIndex === question.answer ? ' class="key-option"' : ""}>${escape(option)}${optionIndex === response ? "（你选的）" : ""}</li>`).join("")}</ol>
        <div class="feedback"><strong>你的答案 ${letters[response] ?? "—"} · 正确答案 ${letters[question.answer]}</strong>
        <p>${escape(question.explanation)}</p></div></details>`;
    }).join("")}</section>` : ""}`;
}

const views = { home: homePage, chapters: chaptersPage, mock: mockPage, annual: annualPage, review: reviewPage, history: historyPage, library: libraryPage, quiz: quizPage, result: resultPage };

function render(focus = false) {
  const hash = location.hash.slice(1);
  const nextPage = screens.includes(hash) ? hash : "home";
  const changed = page !== nextPage;
  page = nextPage;
  const selected = page === "quiz" ? (isExam(state.session?.kind) ? state.session.kind : "chapters") : page === "result" ? "history" : page;
  for (const item of navigation.querySelectorAll("[data-page]")) {
    if (item.dataset.page === selected) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
  const active = document.activeElement;
  main.innerHTML = views[page]();
  updateTimer();
  if (changed || focus) {
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
  } else if (active?.dataset.action) {
    [...main.querySelectorAll("[data-action]")].find(item => item.dataset.action === active.dataset.action &&
      item.dataset.id === active.dataset.id)?.focus();
  }
}

function navigate(route) {
  if (location.hash === `#${route}`) render(true);
  else location.hash = route;
}

function startSession(questions, title, kind = "practice", minutes = 0, paperId = null) {
  if (!questions.length) return notify("这个分组还没有可练习的题目。");
  if (state.session && !confirm("你有一组未完成的练习。开始新练习会替换当前进度，已提交的错题和收藏会保留。")) return;
  state.session = {
    ids: questions.map(question => question.id), title, kind, paperId, position: 0,
    responses: {}, checked: {}, deadline: minutes ? Date.now() + minutes * 60000 : null,
  };
  persist();
  navigate("quiz");
}

function track(question, correct) {
  const attempt = state.attempts[question.id] ?? { total: 0, correct: 0 };
  if (question.options) {
    attempt.total++;
    attempt.correct += Number(correct);
    state.wrong = state.wrong.filter(id => id !== question.id);
    if (!correct) state.wrong.push(question.id);
  }
  state.attempts[question.id] = attempt;
}

function checkAnswer() {
  const session = state.session;
  const question = questionIndex().get(session.ids[session.position]);
  const response = session.responses[question.id];
  if (session.checked[question.id] || (question.options && response === undefined)) return;
  session.checked[question.id] = true;
  track(question, response === question.answer);
  persist();
  render();
  main.querySelector(".feedback")?.setAttribute("role", "status");
}

function finishSession(expired = false) {
  const session = state.session;
  if (!session) return;
  const exam = isExam(session.kind);
  const questions = questionIndex();
  const submitted = exam ? session.responses : session.checked;
  const answered = Object.keys(submitted).length;
  if (!expired && answered < session.ids.length && !confirm(`还有 ${session.ids.length - answered} 题未提交，确定结束本次${exam ? "测验" : "练习"}吗？`)) return;
  let correct = 0;
  let choiceCount = 0;
  for (const id of session.ids) {
    const question = questions.get(id);
    if (!question?.options || (!exam && !(id in submitted))) continue;
    choiceCount++;
    const right = session.responses[id] === question.answer;
    correct += Number(right);
    if (exam && id in submitted) track(question, right);
  }
  const record = { title: session.title, kind: session.kind, date: Date.now(), correct, choiceCount, answered, total: session.ids.length };
  if (exam) Object.assign(record, { responses: session.responses, ids: session.ids, paperId: session.paperId });
  state.history = [record, ...state.history].slice(0, 100);
  state.result = record;
  state.session = null;
  persist();
  if (!expired || page === "quiz") navigate("result");
  if (expired) {
    if (page !== "quiz") render();
    notify("考试时间已到，系统已自动交卷。");
  }
}

function updateTimer() {
  if (!state.session?.deadline) return;
  const seconds = Math.max(0, Math.ceil((state.session.deadline - Date.now()) / 1000));
  const timer = document.querySelector("#timer");
  if (timer) timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  if (seconds === 0) finishSession(true);
}

function makeTemplate() {
  const example = [sampleBank[0], sampleBank[20]].map(({ id, ...question }) => question);
  const url = URL.createObjectURL(new Blob([JSON.stringify(example, null, 2)], { type: "application/json" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = "ruankao-question-template.json";
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function validateImport(rows) {
  const validText = value => typeof value === "string" && value.trim() && value.length <= 4000;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 1000) throw new Error("JSON 需要包含 1 至 1000 道题组成的数组。");
  return rows.map((row, index) => {
    if (!row || !chapters.some(chapter => chapter.id === row.chapter) || !validText(row.prompt) || !validText(row.explanation)) {
      throw new Error(`第 ${index + 1} 题的章节、题干或解析有误，请参考模板。`);
    }
    const { chapter, prompt, explanation, options, answer } = row;
    const multipleOptions = Array.isArray(options) && options.length === 4 && options.every(validText);
    const validIndex = Number.isInteger(answer) && answer >= 0 && answer < 4;
    if (!(multipleOptions && validIndex) && !(options === null && answer === null)) {
      throw new Error(`第 ${index + 1} 题的选项或答案格式有误，请参考模板。`);
    }
    return { chapter, prompt: prompt.trim(), explanation: explanation.trim(), options, answer };
  });
}

async function importFile(file) {
  try {
    if (file.size > 2_000_000) throw new Error("请选择 2 MB 以内的 JSON 文件。");
    const rows = validateImport(JSON.parse((await file.text()).replace(/^\uFEFF/, "")));
    const keys = new Set(bank().map(question => `${question.chapter}\n${question.prompt}`));
    const now = Date.now();
    const imported = [];
    for (const row of rows) {
      const key = `${row.chapter}\n${row.prompt}`;
      if (keys.has(key)) continue;
      keys.add(key);
      imported.push({ ...row, id: `import-${now}-${imported.length}` });
    }
    const nextState = { ...state, imported: [...state.imported, ...imported] };
    localStorage.setItem(storageKey, JSON.stringify(nextState));
    state = nextState;
    if (page === "library") render();
    notify(`已导入 ${imported.length} 题，跳过 ${rows.length - imported.length} 道重复题。`);
  } catch (error) {
    notify(error instanceof SyntaxError ? "文件内容不是有效的 JSON，请参考模板。" : `导入失败：${error.message}`);
  }
}

main.addEventListener("change", event => {
  if (event.target.id === "question-file" && event.target.files[0]) {
    const file = event.target.files[0];
    event.target.value = "";
    void importFile(file);
  }
  if (event.target.name === "choice" && state.session) {
    const session = state.session;
    session.responses[session.ids[session.position]] = Number(event.target.value);
    persist();
    const submit = main.querySelector('[data-action="check"]');
    if (submit) submit.disabled = false;
    const marker = main.querySelector(`[data-action="jump"][data-id="${session.position}"]`);
    if (marker) {
      marker.classList.add("answered");
      marker.setAttribute("aria-label", `第 ${session.position + 1} 题，已答`);
      const progress = main.querySelector('[role="progressbar"]');
      const count = Object.keys(session.responses).length;
      progress.setAttribute("aria-valuenow", count);
      progress.firstElementChild.style.width = `${count * 100 / session.ids.length}%`;
    }
  }
});

main.addEventListener("input", event => {
  const session = state.session;
  if (event.target.id !== "draft" || !session) return;
  session.responses[session.ids[session.position]] = event.target.value;
  persist();
});

function toggle(list, id) {
  state[list] = state[list].includes(id) ? state[list].filter(entry => entry !== id) : [...state[list], id];
  persist();
  render();
}

main.addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (!control || control.disabled) return;
  const { action, id } = control.dataset;
  const session = state.session;
  switch (action) {
    case "open-saved": reviewTab = "saved"; break;
    case "filter": filter = id; render(); break;
    case "review-tab": reviewTab = id; render(); break;
    case "quick": {
      const choices = bank().filter(question => question.options);
      const fresh = choices.filter(question => !state.attempts[question.id]);
      startSession(fresh.concat(choices.filter(question => state.attempts[question.id])).slice(0, 10), "快速练习");
      break;
    }
    case "chapter": startSession(bank().filter(question => question.chapter === id && matchesType(question, page === "home" ? "all" : filter)), chapterName(id)); break;
    case "mock": {
      const count = Number(document.querySelector("#mock-count").value);
      const choices = bank().filter(question => question.options);
      for (let index = choices.length - 1; index > 0; index--) {
        const random = Math.floor(Math.random() * (index + 1));
        [choices[index], choices[random]] = [choices[random], choices[index]];
      }
      startSession(choices.slice(0, count), "基础知识限时测验", "mock", count * 2);
      break;
    }
    case "annual": {
      const paper = annualPapers.find(entry => entry.id === id);
      if (paper) startSession(paper.questions, `${paper.name}基础知识专题`, "annual", 50, paper.id);
      break;
    }
    case "review-all": case "review-one": {
      const questions = questionIndex();
      startSession((id ? [id] : state[reviewTab]).map(key => questions.get(key)).filter(Boolean), reviewTab === "wrong" ? "错题回顾" : "收藏练习");
      break;
    }
    case "history-result":
      state.result = state.history[Number(id)];
      persist();
      navigate("result");
      break;
    case "check": checkAnswer(); break;
    case "finish": finishSession(); break;
    case "favorite": toggle("saved", session.ids[session.position]); break;
    case "case-wrong": toggle("wrong", session.ids[session.position]); break;
    case "previous": case "next": case "jump":
      session.position = action === "jump" ? Number(id) : session.position + (action === "next" ? 1 : -1);
      persist();
      render(true);
      break;
    case "template": makeTemplate(); break;
    case "import": document.querySelector("#question-file").click(); break;
  }
});

document.querySelector("#today").textContent = formatDate(Date.now());
window.addEventListener("hashchange", () => render());
setInterval(updateTimer, 1000);
render();
