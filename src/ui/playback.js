export const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2, 4];

const MIN_SPEED = 0.25;
const MAX_SPEED = 8;
const MIN_INTERVAL_MS = 50;

function clampSpeed(multiplier) {
  if (!Number.isFinite(multiplier) || multiplier <= 0) {
    return 1;
  }
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, multiplier));
}

function clampIndex(value, length) {
  if (length <= 0) {
    return -1;
  }
  if (!Number.isFinite(value)) {
    return 0;
  }
  const intVal = Math.trunc(value);
  return Math.min(length - 1, Math.max(0, intVal));
}

/**
 * Bộ điều khiển trình phát mô phỏng từng bước (thuần JS, không phụ thuộc DOM).
 * Cho phép truyền hàm hẹn giờ giả lập khi viết unit test trên Node.js.
 */
export class PlaybackController {
  /**
   * @param {{
   *   baseIntervalMs?: number,
   *   speed?: number,
   *   setIntervalFn?: typeof setInterval,
   *   clearIntervalFn?: typeof clearInterval,
   * }} [options]
   */
  constructor(options = {}) {
    const rawBase = options?.baseIntervalMs;
    this.baseIntervalMs = Number.isFinite(rawBase) && rawBase > 0 ? rawBase : 900;
    this.speed = clampSpeed(options?.speed ?? 1);
    this.setIntervalFn = typeof options?.setIntervalFn === 'function'
      ? options.setIntervalFn
      : (fn, ms) => globalThis.setInterval(fn, ms);
    this.clearIntervalFn = typeof options?.clearIntervalFn === 'function'
      ? options.clearIntervalFn
      : (id) => globalThis.clearInterval(id);

    this.steps = [];
    this.index = -1;
    this.playing = false;
    this.disposed = false;
    this.timerId = null;
    /** @type {Set<(state: object) => void>} */
    this.listeners = new Set();
  }

  #clearTimer() {
    if (this.timerId !== null) {
      this.clearIntervalFn(this.timerId);
      this.timerId = null;
    }
  }

  #startTimer() {
    this.#clearTimer();
    const intervalMs = Math.max(MIN_INTERVAL_MS, Math.round(this.baseIntervalMs / this.speed));
    this.timerId = this.setIntervalFn(() => {
      if (!this.playing || this.steps.length === 0) {
        this.#clearTimer();
        return;
      }
      if (this.index < this.steps.length - 1) {
        this.index += 1;
        if (this.index >= this.steps.length - 1) {
          this.playing = false;
          this.#clearTimer();
        }
        this.#emit();
      } else {
        this.playing = false;
        this.#clearTimer();
        this.#emit();
      }
    }, intervalMs);
  }

  #emit() {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  /**
   * Trả về bản sao trạng thái hiện tại của trình phát.
   */
  getState() {
    const totalSteps = this.steps.length;
    const isEmpty = totalSteps === 0;
    const currentStep = !isEmpty && this.index >= 0 && this.index < totalSteps ? this.steps[this.index] : null;
    return {
      steps: this.steps,
      totalSteps,
      index: this.index,
      currentStep,
      playing: this.playing,
      speed: this.speed,
      canPrev: !isEmpty && this.index > 0,
      canNext: !isEmpty && this.index < totalSteps - 1,
      isEmpty,
    };
  }

  /**
   * Đăng ký nhận cập nhật trạng thái. Trả về hàm hủy đăng ký.
   *
   * @param {(state: object) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Nạp danh sách bước mới, hủy hẹn giờ cũ và đặt lại vị trí phát.
   *
   * @param {Array<object>} steps
   * @param {{ initialIndex?: number, autoPlay?: boolean }} [options]
   */
  load(steps, options = {}) {
    if (this.disposed) {
      return;
    }
    this.#clearTimer();
    this.playing = false;
    this.steps = Array.isArray(steps) ? steps.slice() : [];
    const initialIndex = options?.initialIndex ?? 0;
    this.index = clampIndex(initialIndex, this.steps.length);
    this.#emit();

    if (options?.autoPlay && this.steps.length > 1) {
      this.play();
    }
  }

  /**
   * Xóa toàn bộ danh sách bước và dừng phát.
   */
  clear() {
    this.#clearTimer();
    this.steps = [];
    this.index = -1;
    this.playing = false;
    this.#emit();
  }

  /**
   * Bắt đầu hoặc tiếp tục tự động chạy từng bước.
   * Nếu đang ở bước cuối thì tự động quay về bước đầu tiên để phát lại.
   */
  play() {
    if (this.disposed || this.steps.length === 0) {
      return;
    }
    if (this.steps.length === 1) {
      const changed = this.index !== 0 || this.playing;
      this.index = 0;
      this.playing = false;
      this.#clearTimer();
      if (changed) {
        this.#emit();
      }
      return;
    }
    if (this.playing) {
      return;
    }
    if (this.index >= this.steps.length - 1 || this.index < 0) {
      this.index = 0;
    }
    this.playing = true;
    this.#startTimer();
    this.#emit();
  }

  /**
   * Tạm dừng tự động chạy.
   */
  pause() {
    const wasPlaying = this.playing || this.timerId !== null;
    this.#clearTimer();
    this.playing = false;
    if (wasPlaying) {
      this.#emit();
    }
  }

  /**
   * Đảo trạng thái giữa Phát và Tạm dừng.
   */
  togglePlay() {
    if (this.playing) {
      this.pause();
    } else {
      this.play();
    }
  }

  /**
   * Tua tới một chỉ số bước cụ thể (tự động tạm dừng trước khi chuyển).
   *
   * @param {number} targetIndex
   */
  seek(targetIndex) {
    if (this.steps.length === 0) {
      this.pause();
      return;
    }
    const wasPlaying = this.playing || this.timerId !== null;
    this.#clearTimer();
    this.playing = false;

    const nextIndex = clampIndex(targetIndex, this.steps.length);
    if (nextIndex !== this.index || wasPlaying) {
      this.index = nextIndex;
      this.#emit();
    }
  }

  next() {
    this.seek(this.index + 1);
  }

  prev() {
    this.seek(this.index - 1);
  }

  first() {
    this.seek(0);
  }

  last() {
    this.seek(this.steps.length - 1);
  }

  /**
   * Thay đổi tốc độ phát (giới hạn an toàn trong [0.25, 8]).
   * Nếu đang phát thì khởi động lại bộ hẹn giờ ngay với chu kỳ mới.
   *
   * @param {number} multiplier
   */
  setSpeed(multiplier) {
    const nextSpeed = clampSpeed(Number(multiplier));
    if (nextSpeed === this.speed) {
      return;
    }
    this.speed = nextSpeed;
    if (this.playing) {
      this.#startTimer();
    }
    this.#emit();
  }

  /**
   * Giải phóng bộ hẹn giờ và xóa toàn bộ listener đã đăng ký.
   */
  dispose() {
    this.disposed = true;
    this.#clearTimer();
    this.playing = false;
    this.listeners.clear();
  }
}
