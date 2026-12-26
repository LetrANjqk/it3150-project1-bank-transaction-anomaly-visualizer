import { PLAYBACK_SPEEDS } from './playback.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createIcon(pathDefs, sizeClass = 'icon-sm') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', `icon ${sizeClass}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const def of pathDefs) {
    const el = document.createElementNS(SVG_NS, def.tag ?? 'path');
    for (const [k, v] of Object.entries(def.attrs)) {
      el.setAttribute(k, v);
    }
    svg.appendChild(el);
  }
  return svg;
}

const ICONS = {
  first: () =>
    createIcon([
      { attrs: { d: 'm17 18-6-6 6-6' } },
      { attrs: { d: 'M7 6v12' } },
    ]),
  prev: () => createIcon([{ attrs: { d: 'm15 18-6-6 6-6' } }]),
  play: () => createIcon([{ tag: 'polygon', attrs: { points: '6 4 20 12 6 20 6 4' } }]),
  pause: () =>
    createIcon([
      { tag: 'rect', attrs: { x: '6', y: '4', width: '4', height: '16' } },
      { tag: 'rect', attrs: { x: '14', y: '4', width: '4', height: '16' } },
    ]),
  next: () => createIcon([{ attrs: { d: 'm9 18 6-6-6-6' } }]),
  last: () =>
    createIcon([
      { attrs: { d: 'm7 18 6-6-6-6' } },
      { attrs: { d: 'M17 6v12' } },
    ]),
};

/**
 * Thành phần giao diện trình phát mô phỏng dùng chung cho Chức năng 2 và Chức năng 3.
 * Mọi phần tử DOM được tạo an toàn bằng createElement/textContent (không dùng innerHTML).
 */
export class PlaybackBar {
  /**
   * @param {HTMLElement} container
   * @param {import('./playback.js').PlaybackController} controller
   * @param {{
   *   idPrefix: string,
   *   stepTypeLabels?: Record<string, { label: string, badgeClass: string }>,
   *   formatMeta?: (step: object) => string | null,
   *   emptyText?: string,
   * }} options
   */
  constructor(container, controller, options) {
    this.container = container;
    this.controller = controller;
    this.idPrefix = options.idPrefix;
    this.stepTypeLabels = options.stepTypeLabels ?? {};
    this.formatMeta = typeof options.formatMeta === 'function' ? options.formatMeta : null;
    this.emptyText =
      options.emptyText ?? 'Chạy thuật toán để tạo danh sách bước mô phỏng.';

    this.renderedStepsRef = null;
    this.logButtons = [];
    this.lastActiveIndex = -1;

    this.#buildDom();
    this.#bindEvents();
    this.render(this.controller.getState());
  }

  #buildDom() {
    this.container.replaceChildren();
    this.container.classList.add('playback-bar');

    // Dòng trạng thái: số bước, nhãn loại bước và tốc độ phát
    const statusRow = document.createElement('div');
    statusRow.className = 'playback-status-row';

    const leftMeta = document.createElement('div');
    leftMeta.className = 'playback-status-left';

    this.counterEl = document.createElement('span');
    this.counterEl.className = 'playback-counter mono tabular';
    this.counterEl.textContent = 'Bước 0 / 0';

    this.typeBadgeEl = document.createElement('span');
    this.typeBadgeEl.className = 'badge badge-neutral hidden';

    leftMeta.append(this.counterEl, this.typeBadgeEl);

    const speedWrap = document.createElement('div');
    speedWrap.className = 'playback-speed-wrap';

    const speedLabel = document.createElement('label');
    speedLabel.className = 'field-hint';
    speedLabel.htmlFor = `${this.idPrefix}-speed-select`;
    speedLabel.textContent = 'Tốc độ';

    this.speedSelectEl = document.createElement('select');
    this.speedSelectEl.id = `${this.idPrefix}-speed-select`;
    this.speedSelectEl.className = 'select playback-speed-select';
    for (const s of PLAYBACK_SPEEDS) {
      const opt = document.createElement('option');
      opt.value = String(s);
      opt.textContent = `${s}×`;
      if (s === this.controller.speed) {
        opt.selected = true;
      }
      this.speedSelectEl.appendChild(opt);
    }

    speedWrap.append(speedLabel, this.speedSelectEl);
    statusRow.append(leftMeta, speedWrap);

    // Thanh trượt tiến độ
    const sliderLabel = document.createElement('label');
    sliderLabel.className = 'sr-only';
    sliderLabel.htmlFor = `${this.idPrefix}-slider`;
    sliderLabel.textContent = 'Tua tới bước mô phỏng';

    this.sliderEl = document.createElement('input');
    this.sliderEl.id = `${this.idPrefix}-slider`;
    this.sliderEl.type = 'range';
    this.sliderEl.className = 'playback-slider';
    this.sliderEl.min = '0';
    this.sliderEl.max = '0';
    this.sliderEl.value = '0';
    this.sliderEl.step = '1';

    // Nhóm 5 nút điều khiển mô phỏng
    const controlsRow = document.createElement('div');
    controlsRow.className = 'playback-controls';
    controlsRow.setAttribute('role', 'group');
    controlsRow.setAttribute('aria-label', 'Điều khiển phát từng bước');

    this.firstBtn = document.createElement('button');
    this.firstBtn.type = 'button';
    this.firstBtn.className = 'btn btn-sm btn-icon';
    this.firstBtn.setAttribute('aria-label', 'Về bước đầu tiên');
    this.firstBtn.title = 'Bước đầu';
    this.firstBtn.appendChild(ICONS.first());

    this.prevBtn = document.createElement('button');
    this.prevBtn.type = 'button';
    this.prevBtn.className = 'btn btn-sm btn-icon';
    this.prevBtn.setAttribute('aria-label', 'Lùi một bước');
    this.prevBtn.title = 'Lùi bước';
    this.prevBtn.appendChild(ICONS.prev());

    this.playBtn = document.createElement('button');
    this.playBtn.type = 'button';
    this.playBtn.className = 'btn btn-sm btn-primary playback-play-btn';
    this.playIconWrap = document.createElement('span');
    this.playIconWrap.className = 'playback-btn-icon';
    this.playLabelEl = document.createElement('span');
    this.playBtn.append(this.playIconWrap, this.playLabelEl);
    this.#updatePlayButton(false);

    this.nextBtn = document.createElement('button');
    this.nextBtn.type = 'button';
    this.nextBtn.className = 'btn btn-sm btn-icon';
    this.nextBtn.setAttribute('aria-label', 'Tiến một bước');
    this.nextBtn.title = 'Tiến bước';
    this.nextBtn.appendChild(ICONS.next());

    this.lastBtn = document.createElement('button');
    this.lastBtn.type = 'button';
    this.lastBtn.className = 'btn btn-sm btn-icon';
    this.lastBtn.setAttribute('aria-label', 'Tới bước cuối cùng');
    this.lastBtn.title = 'Bước cuối';
    this.lastBtn.appendChild(ICONS.last());

    controlsRow.append(this.firstBtn, this.prevBtn, this.playBtn, this.nextBtn, this.lastBtn);

    // Hộp giải thích bước hiện tại
    this.calloutEl = document.createElement('div');
    this.calloutEl.className = 'step-callout';
    this.calloutEl.setAttribute('aria-live', 'polite');

    this.calloutMessageEl = document.createElement('p');
    this.calloutMessageEl.className = 'step-callout-message';
    this.calloutMessageEl.textContent = this.emptyText;

    this.calloutMetaEl = document.createElement('div');
    this.calloutMetaEl.className = 'step-callout-meta mono hidden';

    this.calloutEl.append(this.calloutMessageEl, this.calloutMetaEl);

    // Danh sách nhật ký các bước (nhấn để nhảy trực tiếp)
    const logHead = document.createElement('div');
    logHead.className = 'section-head';
    const logTitle = document.createElement('h4');
    logTitle.className = 'section-title';
    logTitle.textContent = 'Nhật ký các bước';
    this.logHintEl = document.createElement('span');
    this.logHintEl.className = 'field-hint';
    this.logHintEl.textContent = 'Nhấn vào bước để nhảy tới';
    logHead.append(logTitle, this.logHintEl);

    this.logListEl = document.createElement('ul');
    this.logListEl.className = 'step-log-list';

    this.container.append(
      statusRow,
      sliderLabel,
      this.sliderEl,
      controlsRow,
      this.calloutEl,
      logHead,
      this.logListEl,
    );
  }

  #bindEvents() {
    this.firstBtn.addEventListener('click', () => this.controller.first());
    this.prevBtn.addEventListener('click', () => this.controller.prev());
    this.playBtn.addEventListener('click', () => this.controller.togglePlay());
    this.nextBtn.addEventListener('click', () => this.controller.next());
    this.lastBtn.addEventListener('click', () => this.controller.last());

    this.sliderEl.addEventListener('input', () => {
      this.controller.seek(Number(this.sliderEl.value));
    });

    this.speedSelectEl.addEventListener('change', () => {
      this.controller.setSpeed(Number(this.speedSelectEl.value));
    });

    // Ủy quyền sự kiện click cho toàn bộ nhật ký thay vì gắn listener riêng lẻ trên từng bước
    this.logListEl.addEventListener('click', (event) => {
      const btn = event.target?.closest?.('button[data-step-index]');
      if (!btn || !this.logListEl.contains(btn)) return;
      const stepIdx = Number(btn.dataset.stepIndex);
      if (Number.isInteger(stepIdx) && stepIdx >= 0) {
        this.controller.seek(stepIdx);
      }
    });
  }

  #updatePlayButton(playing) {
    this.playIconWrap.replaceChildren(playing ? ICONS.pause() : ICONS.play());
    this.playLabelEl.textContent = playing ? 'Tạm dừng' : 'Phát';
    this.playBtn.setAttribute('aria-label', playing ? 'Tạm dừng mô phỏng' : 'Bắt đầu phát mô phỏng');
  }

  #getTypeInfo(type) {
    return (
      this.stepTypeLabels[type] ?? {
        label: type || 'Bước',
        badgeClass: 'badge-neutral',
      }
    );
  }

  #rebuildLogList(steps) {
    this.logListEl.replaceChildren();
    this.logButtons = [];
    this.renderedStepsRef = steps;
    this.lastActiveIndex = -1;

    if (steps.length === 0) {
      const li = document.createElement('li');
      const empty = document.createElement('div');
      empty.className = 'step-log-empty';
      empty.textContent = 'Chưa có bước mô phỏng nào.';
      li.appendChild(empty);
      this.logListEl.appendChild(li);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      const info = this.#getTypeInfo(step.type);

      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `step-log-item is-${step.type}`;
      btn.dataset.stepIndex = String(i);

      const head = document.createElement('div');
      head.className = 'step-log-head';

      const idxEl = document.createElement('span');
      idxEl.className = 'step-log-index mono';
      idxEl.textContent = `#${i + 1}`;

      const tagEl = document.createElement('span');
      tagEl.className = `badge ${info.badgeClass} step-log-tag`;
      tagEl.textContent = info.label;

      head.append(idxEl, tagEl);

      const msgEl = document.createElement('span');
      msgEl.className = 'step-log-msg';
      msgEl.textContent = step.message ?? '';

      btn.append(head, msgEl);
      li.appendChild(btn);

      this.logButtons.push(btn);
      fragment.appendChild(li);
    }

    this.logListEl.appendChild(fragment);
  }

  #scrollLogToActive(activeBtn) {
    if (!activeBtn || !this.logListEl) return;
    const listHeight = this.logListEl.clientHeight;
    if (listHeight <= 0) return;
    const listTop = this.logListEl.scrollTop;
    const itemTop = activeBtn.offsetTop;
    const itemBottom = itemTop + activeBtn.offsetHeight;

    // Chỉ cuộn nội bộ trong khung nhật ký, tránh giật cả trang web
    if (itemTop < listTop) {
      this.logListEl.scrollTop = Math.max(0, itemTop - 4);
    } else if (itemBottom > listTop + listHeight) {
      this.logListEl.scrollTop = itemBottom - listHeight + 4;
    }
  }

  render(state) {
    const { steps, totalSteps, index, currentStep, playing, speed, canPrev, canNext, isEmpty } = state;

    if (this.renderedStepsRef !== steps) {
      this.#rebuildLogList(steps);
    }

    this.counterEl.textContent = isEmpty ? 'Bước 0 / 0' : `Bước ${index + 1} / ${totalSteps}`;
    const matchedSpeed = PLAYBACK_SPEEDS.includes(speed)
      ? speed
      : PLAYBACK_SPEEDS.reduce((best, cur) =>
          Math.abs(cur - speed) < Math.abs(best - speed) ? cur : best,
        );
    this.speedSelectEl.value = String(matchedSpeed);

    this.sliderEl.disabled = isEmpty || totalSteps <= 1;
    this.sliderEl.max = String(Math.max(0, totalSteps - 1));
    this.sliderEl.value = String(isEmpty ? 0 : index);

    this.firstBtn.disabled = !canPrev;
    this.prevBtn.disabled = !canPrev;
    this.playBtn.disabled = isEmpty || totalSteps <= 1;
    this.nextBtn.disabled = !canNext;
    this.lastBtn.disabled = !canNext;
    this.#updatePlayButton(playing);

    // Không liên tục đọc màn hình khi đang autoplay để tránh làm phiền người dùng
    this.calloutEl.setAttribute('aria-live', playing ? 'off' : 'polite');

    if (!currentStep) {
      this.typeBadgeEl.classList.add('hidden');
      this.calloutMessageEl.textContent = this.emptyText;
      this.calloutMetaEl.classList.add('hidden');
      this.calloutMetaEl.textContent = '';
    } else {
      const info = this.#getTypeInfo(currentStep.type);
      this.typeBadgeEl.className = `badge ${info.badgeClass}`;
      this.typeBadgeEl.textContent = info.label;
      this.calloutMessageEl.textContent = currentStep.message ?? '';

      const metaText = this.formatMeta ? this.formatMeta(currentStep) : null;
      if (metaText) {
        this.calloutMetaEl.textContent = metaText;
        this.calloutMetaEl.classList.remove('hidden');
      } else {
        this.calloutMetaEl.classList.add('hidden');
        this.calloutMetaEl.textContent = '';
      }
    }

    if (this.lastActiveIndex !== index) {
      if (this.lastActiveIndex >= 0 && this.logButtons[this.lastActiveIndex]) {
        this.logButtons[this.lastActiveIndex].classList.remove('is-active');
        this.logButtons[this.lastActiveIndex].removeAttribute('aria-current');
      }
      if (index >= 0 && this.logButtons[index]) {
        const activeBtn = this.logButtons[index];
        activeBtn.classList.add('is-active');
        activeBtn.setAttribute('aria-current', 'step');
        this.#scrollLogToActive(activeBtn);
      }
      this.lastActiveIndex = index;
    }
  }

  destroy() {
    this.container.replaceChildren();
    this.logButtons = [];
    this.renderedStepsRef = null;
  }
}
