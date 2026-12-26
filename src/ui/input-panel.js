import { parseTransactions, validateTransactionFields } from '../wasm/engine.js';
import { SAMPLES } from '../data/samples.js';
import { formatMoney } from './format.js';

const FIELD_NAMES = ['from', 'to', 'money', 'timePoint', 'atm'];

/**
 * Tính trước thông tin tóm tắt cho từng bộ dữ liệu mẫu trực tiếp từ parser để nhãn không bị lệch.
 */
function buildSampleMetadata() {
  return Object.values(SAMPLES).map((sample) => {
    const parsed = parseTransactions(sample.data);
    const accounts = new Set();
    for (const tx of parsed.transactions) {
      accounts.add(tx.from);
      accounts.add(tx.to);
    }
    return {
      ...sample,
      accountCount: accounts.size,
      validCount: parsed.summary.validCount,
      warningCount: parsed.summary.warningCount,
      errorCount: parsed.summary.errorCount,
    };
  });
}

function createBadge(text, className) {
  const span = document.createElement('span');
  span.className = `badge ${className}`;
  span.textContent = text;
  return span;
}

/**
 * Bộ điều khiển cột nhập liệu bên trái:
 * - Bộ dữ liệu mẫu dựng sẵn
 * - Dán văn bản thô & phân tích
 * - Biểu mẫu thêm từng giao dịch kèm kiểm tra tại chỗ & hộp tóm tắt lỗi hỗ trợ bàn phím
 * - Chẩn đoán lỗi/cảnh báo theo dòng có hỗ trợ nhảy thẳng tới dòng lỗi
 */
export class InputPanel {
  /**
   * @param {import('./state.js').AppState} appState
   */
  constructor(appState) {
    this.appState = appState;
    this.sampleMeta = buildSampleMetadata();

    this.tabButtons = Array.from(document.querySelectorAll('[data-input-tab]'));
    this.tabPanels = {
      samples: document.getElementById('input-panel-samples'),
      paste: document.getElementById('input-panel-paste'),
      form: document.getElementById('input-panel-form'),
    };

    this.sampleListEl = document.getElementById('sample-list');
    this.textareaEl = document.getElementById('raw-text-input');
    this.applyTextBtn = document.getElementById('apply-text-btn');
    this.clearDataBtn = document.getElementById('clear-data-btn');

    this.formEl = document.getElementById('tx-form');
    this.formErrorSummaryEl = document.getElementById('form-error-summary');
    this.formFeedbackEl = document.getElementById('form-feedback');
    this.accountDatalistEl = document.getElementById('account-datalist');
    this.atmDatalistEl = document.getElementById('atm-datalist');

    this.inputs = {
      from: document.getElementById('tx-from'),
      to: document.getElementById('tx-to'),
      money: document.getElementById('tx-money'),
      timePoint: document.getElementById('tx-time'),
      atm: document.getElementById('tx-atm'),
    };

    this.fieldErrors = {
      from: document.getElementById('tx-from-error'),
      to: document.getElementById('tx-to-error'),
      money: document.getElementById('tx-money-error'),
      timePoint: document.getElementById('tx-time-error'),
      atm: document.getElementById('tx-atm-error'),
    };

    this.diagCountsEl = document.getElementById('diag-counts');
    this.diagListEl = document.getElementById('diag-list');

    this.lastSyncedRawText = null;
    this.#bindEvents();
  }

  #bindEvents() {
    for (let idx = 0; idx < this.tabButtons.length; idx += 1) {
      const btn = this.tabButtons[idx];
      btn.addEventListener('click', () => {
        const tab = btn.dataset.inputTab;
        if (tab) {
          this.appState.setActiveInputTab(tab);
        }
      });
      btn.addEventListener('keydown', (event) => {
        let nextIdx = -1;
        if (event.key === 'ArrowRight') nextIdx = (idx + 1) % this.tabButtons.length;
        else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + this.tabButtons.length) % this.tabButtons.length;
        else if (event.key === 'Home') nextIdx = 0;
        else if (event.key === 'End') nextIdx = this.tabButtons.length - 1;
        if (nextIdx >= 0) {
          event.preventDefault();
          const target = this.tabButtons[nextIdx];
          target.focus();
          if (target.dataset.inputTab) {
            this.appState.setActiveInputTab(target.dataset.inputTab);
          }
        }
      });
    }

    this.applyTextBtn.addEventListener('click', () => {
      this.appState.loadRawText(this.textareaEl.value, { sampleId: null });
    });

    this.textareaEl.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        this.appState.loadRawText(this.textareaEl.value, { sampleId: null });
      }
    });

    this.clearDataBtn.addEventListener('click', () => {
      this.#clearAllFieldErrors();
      this.formFeedbackEl.classList.add('hidden');
      this.appState.clearData();
      this.textareaEl.focus();
    });

    // Chỉ kiểm tra tại chỗ khi rời ô nếu người dùng đã nhập giá trị (tránh báo lỗi quá sớm)
    for (const name of FIELD_NAMES) {
      const input = this.inputs[name];
      input.addEventListener('blur', () => {
        if (input.value.trim() === '') {
          return;
        }
        this.#validateSingleFieldOnBlur(name);
      });
      input.addEventListener('input', () => {
        this.#clearFieldError(name);
        this.formFeedbackEl.classList.add('hidden');
        // Tự xóa cảnh báo tự chuyển giữa ô nguồn và ô đích khi người dùng sửa một trong hai ô
        if (name === 'from' && this.fieldErrors.to.classList.contains('field-warning')) {
          this.#clearFieldError('to');
        } else if (name === 'to' && this.fieldErrors.from.classList.contains('field-warning')) {
          this.#clearFieldError('from');
        }
      });
    }

    this.formEl.addEventListener('submit', (event) => {
      event.preventDefault();
      this.#handleFormSubmit();
    });
  }

  #getFormValues() {
    return {
      from: this.inputs.from.value,
      to: this.inputs.to.value,
      money: this.inputs.money.value,
      timePoint: this.inputs.timePoint.value,
      atm: this.inputs.atm.value,
    };
  }

  #clearAllFieldErrors() {
    for (const name of FIELD_NAMES) {
      this.#clearFieldError(name);
    }
    this.formErrorSummaryEl.classList.add('hidden');
    this.formErrorSummaryEl.replaceChildren();
  }

  #clearFieldError(name) {
    const input = this.inputs[name];
    const errEl = this.fieldErrors[name];
    input.classList.remove('is-invalid', 'is-warning');
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    errEl.classList.add('hidden');
    errEl.textContent = '';
    errEl.className = 'field-error hidden';
  }

  #setFieldFeedback(name, message, severity = 'error') {
    const input = this.inputs[name];
    const errEl = this.fieldErrors[name];
    input.classList.toggle('is-invalid', severity === 'error');
    input.classList.toggle('is-warning', severity === 'warning');
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', errEl.id);
    errEl.className = severity === 'warning' ? 'field-warning' : 'field-error';
    errEl.textContent = message;
  }

  #validateSingleFieldOnBlur(name) {
    const values = this.#getFormValues();
    const otherEndpoint =
      name === 'from'
        ? values.to.trim() || `${values.from.trim()}_OTHER`
        : values.from.trim() || `${values.to.trim()}_OTHER`;

    const probe = {
      from: name === 'from' ? values.from : otherEndpoint,
      to: name === 'to' ? values.to : otherEndpoint,
      money: name === 'money' ? values.money : values.money.trim() || '1',
      timePoint: name === 'timePoint' ? values.timePoint : values.timePoint.trim() || '00:00:00',
      atm: name === 'atm' ? values.atm : values.atm.trim() || 'ATM',
    };

    const result = validateTransactionFields(probe);
    if (!result.ok) {
      const target = result.issue.field ?? 'from';
      if (target === name || (result.severity === 'warning' && (name === 'from' || name === 'to') && values.from.trim() && values.from.trim() === values.to.trim())) {
        this.#setFieldFeedback(name, result.issue.message, result.severity);
      }
    }
  }

  #handleFormSubmit() {
    this.#clearAllFieldErrors();
    this.formFeedbackEl.classList.add('hidden');

    const values = this.#getFormValues();
    const result = this.appState.addTransactionFromForm(values);

    if (!result.ok) {
      // Giữ nguyên mọi giá trị người dùng đã nhập để tiện chỉnh sửa lại
      const targetField = result.issue.field ?? 'from';
      this.#setFieldFeedback(targetField, result.issue.message, result.severity);

      this.formErrorSummaryEl.className = `alert-box ${result.severity === 'warning' ? 'is-warning' : 'is-error'}`;
      this.formErrorSummaryEl.replaceChildren();

      const msgPrefix = document.createElement('strong');
      msgPrefix.textContent =
        result.severity === 'warning' ? 'Cảnh báo: ' : 'Chưa thể thêm giao dịch: ';
      const msgText = document.createTextNode(`${result.issue.message} `);
      const jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'inline-link-btn';
      jumpBtn.textContent = 'Đi tới ô cần sửa';
      jumpBtn.addEventListener('click', () => this.inputs[targetField].focus());

      this.formErrorSummaryEl.append(msgPrefix, msgText, jumpBtn);
      this.formErrorSummaryEl.classList.remove('hidden');
      this.formErrorSummaryEl.focus();
      return;
    }

    const tx = result.transaction;
    this.formFeedbackEl.textContent = `Đã thêm: ${tx.from} → ${tx.to} · ${formatMoney(tx.money)} · ${tx.timePoint} (${tx.atm})`;
    this.formFeedbackEl.classList.remove('hidden');

    // Xóa trống ô số tiền để nhập nhanh giao dịch tiếp theo, giữ lại các ô còn lại cho tiện chỉnh sửa
    this.inputs.money.value = '';
    this.inputs.money.focus();
  }

  #jumpToLine(lineNumber) {
    if (!Number.isInteger(lineNumber) || lineNumber < 1) return;
    this.appState.setActiveInputTab('paste');

    const text = this.textareaEl.value;
    const lines = text.split('\n');
    let start = 0;
    for (let i = 0; i < lineNumber - 1 && i < lines.length; i += 1) {
      start += lines[i].length + 1;
    }
    const lineText = lines[lineNumber - 1] ?? '';
    const end = start + lineText.length;

    requestAnimationFrame(() => {
      this.textareaEl.focus();
      this.textareaEl.setSelectionRange(start, end);
      const computedLineHeight = parseFloat(getComputedStyle(this.textareaEl).lineHeight);
      const lineHeight = Number.isFinite(computedLineHeight) ? computedLineHeight : 20;
      this.textareaEl.scrollTop = Math.max(0, (lineNumber - 3) * lineHeight);
    });
  }

  #renderSamples(activeSampleId) {
    this.sampleListEl.replaceChildren();

    for (const sample of this.sampleMeta) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sample-card${activeSampleId === sample.id ? ' is-active' : ''}`;
      btn.setAttribute('aria-pressed', String(activeSampleId === sample.id));

      const head = document.createElement('div');
      head.className = 'sample-card-head';

      const title = document.createElement('span');
      title.className = 'sample-card-title';
      title.textContent = sample.name;
      head.appendChild(title);

      if (activeSampleId === sample.id) {
        head.appendChild(createBadge('Đang dùng', 'badge-accent'));
      }

      const desc = document.createElement('p');
      desc.className = 'sample-card-desc';
      desc.textContent = sample.description;

      const meta = document.createElement('div');
      meta.className = 'sample-card-meta';
      meta.appendChild(createBadge(`${sample.accountCount} TK`, 'badge-info'));
      meta.appendChild(createBadge(`${sample.validCount} GD`, 'badge-neutral'));
      if (sample.warningCount > 0) {
        meta.appendChild(createBadge(`${sample.warningCount} cảnh báo`, 'badge-warning'));
      }
      if (sample.errorCount > 0) {
        meta.appendChild(createBadge(`${sample.errorCount} lỗi`, 'badge-danger'));
      }

      btn.append(head, desc, meta);
      btn.addEventListener('click', () => {
        this.appState.loadSample(sample.id);
      });

      this.sampleListEl.appendChild(btn);
    }
  }

  #renderDatalists(graph) {
    const accounts = graph.getAccounts().sort();
    this.accountDatalistEl.replaceChildren();
    for (const acc of accounts) {
      const option = document.createElement('option');
      option.value = acc;
      this.accountDatalistEl.appendChild(option);
    }

    const atms = Array.from(graph.atms).sort();
    this.atmDatalistEl.replaceChildren();
    for (const atm of atms) {
      const option = document.createElement('option');
      option.value = atm;
      this.atmDatalistEl.appendChild(option);
    }
  }

  #renderDiagnostics(parseResult) {
    const { summary, errors, warnings } = parseResult;
    this.diagCountsEl.replaceChildren();
    this.diagCountsEl.appendChild(createBadge(`${summary.validCount} hợp lệ`, 'badge-accent'));
    if (summary.warningCount > 0) {
      this.diagCountsEl.appendChild(createBadge(`${summary.warningCount} cảnh báo`, 'badge-warning'));
    }
    if (summary.errorCount > 0) {
      this.diagCountsEl.appendChild(createBadge(`${summary.errorCount} lỗi`, 'badge-danger'));
    }

    this.diagListEl.replaceChildren();
    if (errors.length === 0 && warnings.length === 0) {
      const okBox = document.createElement('div');
      okBox.className = 'alert-box is-success';
      okBox.textContent =
        summary.validCount > 0
          ? 'Dữ liệu sạch — không phát hiện lỗi cú pháp hay cảnh báo biên.'
          : 'Sẵn sàng nhận dữ liệu giao dịch.';
      this.diagListEl.appendChild(okBox);
      return;
    }

    const combined = [
      ...errors.map((issue) => ({ ...issue, severity: 'error' })),
      ...warnings.map((issue) => ({ ...issue, severity: 'warning' })),
    ].sort((a, b) => (a.lineNumber ?? 0) - (b.lineNumber ?? 0));

    for (const issue of combined) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `issue-item is-${issue.severity}`;
      item.title = 'Nhấn để nhảy tới dòng này trong tab Dán text';

      const line = document.createElement('span');
      line.className = 'issue-line';
      const prefix = issue.severity === 'error' ? 'LỖI' : 'CẢNH BÁO';
      line.textContent = `${prefix} · Dòng ${issue.lineNumber ?? '?'}`;

      const msg = document.createElement('span');
      msg.textContent = issue.message;

      item.append(line, msg);

      if (issue.raw) {
        const raw = document.createElement('span');
        raw.className = 'issue-raw';
        raw.textContent = issue.raw;
        item.appendChild(raw);
      }

      item.addEventListener('click', () => this.#jumpToLine(issue.lineNumber));
      this.diagListEl.appendChild(item);
    }
  }

  render(state, meta) {
    // Đồng bộ trạng thái các tab và roving tabindex
    for (const btn of this.tabButtons) {
      const isActive = btn.dataset.inputTab === state.activeInputTab;
      btn.setAttribute('aria-selected', String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
    }
    for (const [key, panel] of Object.entries(this.tabPanels)) {
      panel.classList.toggle('hidden', key !== state.activeInputTab);
    }

    // Giữ ô văn bản đồng bộ khi dữ liệu thay đổi từ bộ mẫu hoặc biểu mẫu
    if (this.lastSyncedRawText !== state.rawText) {
      this.textareaEl.value = state.rawText;
      this.lastSyncedRawText = state.rawText;
    }

    if (!meta || meta.graphChanged || meta.reason === 'init') {
      this.#renderSamples(state.activeSampleId);
      this.#renderDatalists(state.graph);
      this.#renderDiagnostics(state.parseResult);
    }
  }
}
