(() => {
  const data = window.RSI_WEB_DATA;
  const main = document.querySelector('#main');
  const breadcrumb = document.querySelector('#breadcrumb');
  const STORAGE_KEY = 'rsi-agents:web:progress:v1';

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const progress = (() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      return { completed: Array.isArray(parsed.completed) ? parsed.completed : [], notes: parsed.notes ?? {} };
    } catch {
      return { completed: [], notes: {} };
    }
  })();

  const saveProgress = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  const findTrack = (id) => data.manifest.tracks.find((track) => track.id === id);
  const findStep = (id) => data.snapshots[id];

  const route = () => {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (parts[0] === 'track' && parts[1] && parts[2] === 'step' && parts[3]) {
      return { trackId: parts[1], stepId: parts[3] };
    }
    if (parts[0] === 'track' && parts[1]) return { trackId: parts[1] };
    return {};
  };

  const statusLabel = (status) => ({
    implemented: '已实现',
    implemented_mock: 'mock 已实现',
    not_run: '未实跑',
  })[status] ?? status;

  const renderBreadcrumb = (track, step) => {
    const parts = [];
    if (track) parts.push(`<a href="#/">首页</a><span aria-hidden="true"> / </span>${escapeHtml(track.title)}`);
    if (step) parts.push(`<span aria-hidden="true"> / </span>${escapeHtml(step.title)}`);
    breadcrumb.innerHTML = parts.join('') || '离线学习工具';
  };

  const renderLanding = () => {
    renderBreadcrumb(null, null);
    main.innerHTML = `
      <section class="page" aria-labelledby="landing-title">
        <p class="tag status">本地 · 只读 · 全合成</p>
        <h1 id="landing-title">一步一步看懂付款 Agent 的 RSI 过程</h1>
        <p class="lead">所有证据都来自仓库中已提交、已通过的 Artifact Snapshot。你可以先看一个跑通的版本发生了什么，再决定是否自己运行命令；页面不会执行代码、调用模型或保存业务数据。</p>
        <div class="grid tracks">
          ${data.manifest.tracks.map((track) => `
            <article class="card">
              <h2>${escapeHtml(track.title)}</h2>
              <p>${escapeHtml(track.summary)}</p>
              <p class="progress-line">${track.steps.length} 步 · ${track.steps.filter((step) => step.status === 'implemented').length} 步已实现</p>
              <div class="actions"><a class="btn" href="#/track/${escapeHtml(track.id)}">进入${escapeHtml(track.id === 'main' ? '主线' : '进阶')}</a></div>
            </article>
          `).join('')}
        </div>
      </section>`;
  };

  const renderTrack = (track) => {
    renderBreadcrumb(track, null);
    main.innerHTML = `
      <div class="layout">
        <nav class="sidebar" aria-label="${escapeHtml(track.title)}步骤">
          <a class="btn secondary" href="#/">← 返回首页</a>
          <ol>${track.steps.map((step, i) => `
            <li><a href="#/track/${escapeHtml(track.id)}/step/${escapeHtml(step.id)}" class="${progress.completed.includes(step.id) ? 'done' : ''}">
              <span>${String(i + 1).padStart(2, '0')}</span><span>${escapeHtml(step.title)}</span>
            </a></li>`).join('')}</ol>
        </nav>
        <section class="panel" aria-labelledby="track-title">
          <p class="tag status">${escapeHtml(track.id === 'main' ? '主线闭环' : '进阶实验')}</p>
          <h1 id="track-title">${escapeHtml(track.title)}</h1>
          <p class="lead">${escapeHtml(track.summary)}</p>
          <ol>
            ${track.steps.map((step) => `<li><a href="#/track/${escapeHtml(track.id)}/step/${escapeHtml(step.id)}">${escapeHtml(step.title)}</a> — ${escapeHtml(statusLabel(step.status))}</li>`).join('')}
          </ol>
        </section>
      </div>`;
  };

  const renderStep = (track, stepId) => {
    const snapshot = findStep(stepId);
    const index = track.steps.findIndex((step) => step.id === stepId);
    const meta = track.steps[index];
    if (!snapshot || !meta) return renderTrack(track);
    renderBreadcrumb(track, meta);
    const previous = track.steps[index - 1];
    const next = track.steps[index + 1];
    const note = progress.notes[stepId] ?? '';
    main.innerHTML = `
      <div class="layout">
        <nav class="sidebar" aria-label="步骤导航">
          <a class="btn secondary" href="#/track/${escapeHtml(track.id)}">← ${escapeHtml(track.title)}</a>
          <ol>${track.steps.map((step, i) => `
            <li><a href="#/track/${escapeHtml(track.id)}/step/${escapeHtml(step.id)}" class="${step.id === stepId ? 'current' : ''} ${progress.completed.includes(step.id) ? 'done' : ''}">
              <span>${String(i + 1).padStart(2, '0')}</span><span>${escapeHtml(step.title)}</span>
            </a></li>`).join('')}</ol>
        </nav>
        <article class="panel" aria-labelledby="step-title">
          <div class="step-head">
            <div>
              <p class="tag status">${escapeHtml(statusLabel(meta.status))}</p>
              <h1 id="step-title">${escapeHtml(meta.title)}</h1>
            </div>
            <ul class="concepts">${snapshot.concepts.map((concept) => `<li class="tag">${escapeHtml(concept)}</li>`).join('')}</ul>
          </div>

          <h2>目标</h2>
          <p class="lead">${escapeHtml(snapshot.input_summary)}</p>

          <h2>命令</h2>
          <pre class="command"><code>${escapeHtml(snapshot.command)}</code></pre>

          <h2>输出证据</h2>
          <pre class="evidence"><code>${escapeHtml(JSON.stringify(snapshot.output, null, 2))}</code></pre>

          <h2>判分结论</h2>
          <p>${escapeHtml(snapshot.checkpoints.length ? '用下面的自检确认你已经读懂这份输出；它不替代真实盲测。' : '本步骤无自检题。')}</p>

          <h2>自检</h2>
          ${snapshot.checkpoints.map((check, i) => `
            <details class="check"><summary>${i + 1}. ${escapeHtml(check.prompt)}</summary><p>${escapeHtml(check.answer)}</p></details>
          `).join('')}

          <h2>学习笔记</h2>
          <label for="note">只保存在本机浏览器，不含业务数据</label>
          <textarea class="note" id="note" placeholder="我在这一步看到的版本变化是…">${escapeHtml(note)}</textarea>
          <div class="actions">
            <button class="btn" id="complete" type="button">${progress.completed.includes(stepId) ? '取消完成标记' : '标记已完成'}</button>
          </div>

          <nav class="nav-row" aria-label="上一步下一步">
            ${previous ? `<a class="btn secondary" href="#/track/${escapeHtml(track.id)}/step/${escapeHtml(previous.id)}">← 上一步</a>` : '<span></span>'}
            ${next ? `<a class="btn" href="#/track/${escapeHtml(track.id)}/step/${escapeHtml(next.id)}">下一步 →</a>` : `<a class="btn" href="#/">返回首页</a>`}
          </nav>
        </article>
      </div>`;

    document.querySelector('#complete').addEventListener('click', () => {
      if (progress.completed.includes(stepId)) progress.completed = progress.completed.filter((id) => id !== stepId);
      else progress.completed.push(stepId);
      saveProgress();
      renderStep(track, stepId);
    });
    document.querySelector('#note').addEventListener('input', (event) => {
      progress.notes[stepId] = event.target.value;
      saveProgress();
    });
  };

  const render = () => {
    const { trackId, stepId } = route();
    if (!trackId) return renderLanding();
    const track = findTrack(trackId);
    if (!track) return renderLanding();
    if (!stepId) return renderTrack(track);
    return renderStep(track, stepId);
  };

  window.addEventListener('hashchange', render);
  document.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLTextAreaElement) return;
    const { trackId, stepId } = route();
    const track = findTrack(trackId);
    if (!track || !stepId) return;
    const index = track.steps.findIndex((step) => step.id === stepId);
    if (event.key === 'ArrowLeft' && track.steps[index - 1]) location.hash = `#/track/${trackId}/step/${track.steps[index - 1].id}`;
    if (event.key === 'ArrowRight' && track.steps[index + 1]) location.hash = `#/track/${trackId}/step/${track.steps[index + 1].id}`;
  });
  render();
})();
