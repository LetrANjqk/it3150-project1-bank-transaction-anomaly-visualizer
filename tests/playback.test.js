import { describe, test, assertEqual, assertDeepEqual, assertTruthy } from './runner.js';
import {
  TransactionGraph,
  FLOAT_EPS,
  parseTransactions,
  findSimpleCycles,
  computeMaxFlow,
} from '../src/wasm/engine.js';
import { SAMPLES } from '../src/data/samples.js';
import { PlaybackController } from '../src/ui/playback.js';
import {
  computeCycleStepVisual,
  computeMaxFlowStepVisual,
  makeEdgeId,
} from '../src/ui/graph-adapter.js';

function createFakeTimer() {
  let nextId = 1;
  const timers = new Map();
  return {
    setIntervalFn(cb, ms) {
      const id = nextId;
      nextId += 1;
      timers.set(id, { cb, ms });
      return id;
    },
    clearIntervalFn(id) {
      timers.delete(id);
    },
    activeCount() {
      return timers.size;
    },
    lastIntervalMs() {
      const entries = Array.from(timers.values());
      return entries.length > 0 ? entries[entries.length - 1].ms : null;
    },
    tick() {
      for (const entry of Array.from(timers.values())) {
        entry.cb();
      }
    },
  };
}

describe('ui/playback.js — PlaybackController', () => {
  test('xử lý an toàn danh sách rỗng và chỉ có 1 bước', () => {
    const timer = createFakeTimer();
    const ctrl = new PlaybackController({
      baseIntervalMs: 800,
      setIntervalFn: timer.setIntervalFn,
      clearIntervalFn: timer.clearIntervalFn,
    });

    assertEqual(ctrl.getState().isEmpty, true);
    assertEqual(ctrl.getState().index, -1);
    assertEqual(ctrl.getState().canPrev, false);
    assertEqual(ctrl.getState().canNext, false);

    // Gọi play/next/prev/seek trên danh sách rỗng không được ném lỗi hay tạo timer
    ctrl.play();
    ctrl.next();
    ctrl.prev();
    ctrl.seek(5);
    assertEqual(timer.activeCount(), 0);
    assertEqual(ctrl.getState().playing, false);

    // Nạp đúng 1 bước: play() không bật timer lặp
    ctrl.load([{ index: 0, type: 'init' }], { autoPlay: true });
    assertEqual(ctrl.getState().totalSteps, 1);
    assertEqual(ctrl.getState().index, 0);
    assertEqual(ctrl.getState().playing, false);
    assertEqual(timer.activeCount(), 0);
    ctrl.play();
    assertEqual(ctrl.getState().playing, false);
    assertEqual(timer.activeCount(), 0);

    ctrl.dispose();
  });

  test('play tự động tiến bước, tự dừng ở cuối và tự tua về 0 khi phát lại', () => {
    const timer = createFakeTimer();
    const ctrl = new PlaybackController({
      baseIntervalMs: 1000,
      setIntervalFn: timer.setIntervalFn,
      clearIntervalFn: timer.clearIntervalFn,
    });

    const snapshots = [];
    const unsubscribe = ctrl.subscribe((s) => snapshots.push({ idx: s.index, playing: s.playing }));

    ctrl.load([{ id: 0 }, { id: 1 }, { id: 2 }]);
    assertEqual(ctrl.getState().index, 0);
    assertEqual(ctrl.getState().canPrev, false);
    assertEqual(ctrl.getState().canNext, true);

    ctrl.play();
    assertEqual(ctrl.getState().playing, true);
    assertEqual(timer.activeCount(), 1);
    assertEqual(timer.lastIntervalMs(), 1000);

    timer.tick();
    assertEqual(ctrl.getState().index, 1);
    assertEqual(ctrl.getState().playing, true);

    timer.tick();
    assertEqual(ctrl.getState().index, 2);
    assertEqual(ctrl.getState().playing, false);
    assertEqual(timer.activeCount(), 0);

    // Nhấn play lại khi đang ở bước cuối phải quay về bước 0
    ctrl.play();
    assertEqual(ctrl.getState().index, 0);
    assertEqual(ctrl.getState().playing, true);
    assertEqual(timer.activeCount(), 1);

    unsubscribe();
    ctrl.dispose();
    assertEqual(timer.activeCount(), 0);
    assertTruthy(snapshots.length >= 5);
  });

  test('next/prev/first/last/seek tự động pause và clamp biên chính xác', () => {
    const timer = createFakeTimer();
    const ctrl = new PlaybackController({
      baseIntervalMs: 600,
      setIntervalFn: timer.setIntervalFn,
      clearIntervalFn: timer.clearIntervalFn,
    });

    ctrl.load([{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }]);
    ctrl.play();
    assertEqual(ctrl.getState().playing, true);

    ctrl.next();
    assertEqual(ctrl.getState().playing, false);
    assertEqual(timer.activeCount(), 0);
    assertEqual(ctrl.getState().index, 1);

    ctrl.play();
    ctrl.prev();
    assertEqual(ctrl.getState().playing, false);
    assertEqual(ctrl.getState().index, 0);

    ctrl.seek(999);
    assertEqual(ctrl.getState().index, 3);
    assertEqual(ctrl.getState().canNext, false);

    ctrl.seek(-10);
    assertEqual(ctrl.getState().index, 0);
    assertEqual(ctrl.getState().canPrev, false);

    ctrl.last();
    assertEqual(ctrl.getState().index, 3);
    ctrl.first();
    assertEqual(ctrl.getState().index, 0);

    ctrl.clear();
    assertEqual(ctrl.getState().isEmpty, true);
    assertEqual(ctrl.getState().index, -1);

    ctrl.dispose();
  });

  test('setSpeed đổi chu kỳ hẹn giờ ngay khi đang phát mà không mất vị trí bước', () => {
    const timer = createFakeTimer();
    const ctrl = new PlaybackController({
      baseIntervalMs: 1000,
      speed: 1,
      setIntervalFn: timer.setIntervalFn,
      clearIntervalFn: timer.clearIntervalFn,
    });

    ctrl.load([{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }]);
    ctrl.seek(1);
    ctrl.play();
    assertEqual(timer.lastIntervalMs(), 1000);

    ctrl.setSpeed(2);
    assertEqual(ctrl.getState().index, 1);
    assertEqual(ctrl.getState().speed, 2);
    assertEqual(ctrl.getState().playing, true);
    assertEqual(timer.activeCount(), 1);
    assertEqual(timer.lastIntervalMs(), 500);

    // Giá trị ngoài biên được kẹp an toàn về [0.25, 8]
    ctrl.setSpeed(99);
    assertEqual(ctrl.getState().speed, 8);
    assertEqual(timer.lastIntervalMs(), 125);

    ctrl.setSpeed(0.01);
    assertEqual(ctrl.getState().speed, 0.25);
    assertEqual(timer.lastIntervalMs(), 4000);

    ctrl.setSpeed(NaN);
    assertEqual(ctrl.getState().speed, 1);

    ctrl.dispose();
  });

  test('load kẹp initialIndex ngoài biên/NaN/số thực, sao chép mảng và hủy timer cũ khi đang playing', () => {
    const timer = createFakeTimer();
    const ctrl = new PlaybackController({
      baseIntervalMs: 500,
      setIntervalFn: timer.setIntervalFn,
      clearIntervalFn: timer.clearIntervalFn,
    });

    const input = [{ id: 0 }, { id: 1 }, { id: 2 }];
    ctrl.load(input, { initialIndex: 99 });
    assertEqual(ctrl.getState().index, 2);

    ctrl.load(input, { initialIndex: -5 });
    assertEqual(ctrl.getState().index, 0);

    ctrl.load(input, { initialIndex: NaN });
    assertEqual(ctrl.getState().index, 0);

    ctrl.load(input, { initialIndex: Infinity });
    assertEqual(ctrl.getState().index, 0);

    ctrl.load(input, { initialIndex: 1.9 });
    assertEqual(ctrl.getState().index, 1);

    // Sửa mảng bên ngoài không được làm biến đổi danh sách bước trong controller
    input.push({ id: 3 });
    assertEqual(ctrl.getState().totalSteps, 3);

    // Đang playing mà gọi load() mới phải hủy timer cũ và reset playing = false
    ctrl.play();
    assertEqual(ctrl.getState().playing, true);
    assertEqual(timer.activeCount(), 1);

    ctrl.load([{ id: 10 }, { id: 11 }]);
    assertEqual(ctrl.getState().playing, false);
    assertEqual(timer.activeCount(), 0);
    assertEqual(ctrl.getState().index, 0);
    assertEqual(ctrl.getState().currentStep.id, 10);

    // autoPlay khi initialIndex đang ở bước cuối phải tự tua về 0 để phát
    ctrl.load([{ id: 0 }, { id: 1 }, { id: 2 }], { initialIndex: 2, autoPlay: true });
    assertEqual(ctrl.getState().index, 0);
    assertEqual(ctrl.getState().playing, true);
    assertEqual(timer.activeCount(), 1);

    // Đầu vào không phải mảng được xem như rỗng
    ctrl.load(null);
    assertEqual(ctrl.getState().isEmpty, true);
    assertEqual(ctrl.getState().index, -1);
    assertEqual(timer.activeCount(), 0);

    ctrl.dispose();
  });

  test('togglePlay, pause, play lặp lại, seek biên và kẹp sàn MIN_INTERVAL_MS (50ms)', () => {
    const timer = createFakeTimer();
    const ctrl = new PlaybackController({
      baseIntervalMs: 100,
      speed: 1,
      setIntervalFn: timer.setIntervalFn,
      clearIntervalFn: timer.clearIntervalFn,
    });

    ctrl.load([{ id: 0 }, { id: 1 }, { id: 2 }]);
    let emitCount = 0;
    ctrl.subscribe(() => { emitCount += 1; });

    // pause() khi đang dừng không emit thừa
    ctrl.pause();
    assertEqual(emitCount, 0);

    // togglePlay() bật -> phát lặp không tạo thêm timer -> togglePlay() tắt
    ctrl.togglePlay();
    assertEqual(ctrl.getState().playing, true);
    assertEqual(timer.activeCount(), 1);
    assertEqual(emitCount, 1);

    ctrl.play();
    assertEqual(timer.activeCount(), 1);
    assertEqual(emitCount, 1);

    ctrl.togglePlay();
    assertEqual(ctrl.getState().playing, false);
    assertEqual(timer.activeCount(), 0);
    assertEqual(emitCount, 2);

    // seek() không đổi vị trí khi pause không emit; hỗ trợ số thực và NaN
    ctrl.seek(0);
    assertEqual(emitCount, 2);
    ctrl.seek(1.8);
    assertEqual(ctrl.getState().index, 1);
    ctrl.seek(NaN);
    assertEqual(ctrl.getState().index, 0);

    // setSpeed() trùng tốc độ cũ không emit; đổi khi pause không mở timer; kẹp sàn 50ms
    const beforeSpeed = emitCount;
    ctrl.setSpeed(1);
    assertEqual(emitCount, beforeSpeed);
    ctrl.setSpeed(4);
    assertEqual(ctrl.getState().speed, 4);
    assertEqual(timer.activeCount(), 0);
    ctrl.play();
    assertEqual(timer.lastIntervalMs(), 50);

    // seek() đúng vị trí hiện tại khi đang playing vẫn phải pause và hủy timer
    ctrl.seek(0);
    assertEqual(ctrl.getState().playing, false);
    assertEqual(timer.activeCount(), 0);

    ctrl.setSpeed(-2);
    assertEqual(ctrl.getState().speed, 1);

    ctrl.dispose();
  });

  test('dispose an toàn khi gọi nhiều lần, gỡ listener và chặn play/load sau teardown', () => {
    const timer = createFakeTimer();
    const ctrl = new PlaybackController({
      baseIntervalMs: 400,
      setIntervalFn: timer.setIntervalFn,
      clearIntervalFn: timer.clearIntervalFn,
    });

    let hits = 0;
    ctrl.load([{ id: 0 }, { id: 1 }]);
    ctrl.subscribe(() => { hits += 1; });
    ctrl.play();
    assertEqual(timer.activeCount(), 1);

    ctrl.dispose();
    assertEqual(timer.activeCount(), 0);
    assertEqual(ctrl.getState().playing, false);
    const hitsAfterDispose = hits;

    // Gọi dispose lần 2 không ném lỗi
    ctrl.dispose();
    assertEqual(timer.activeCount(), 0);

    // Sau dispose, play() và load() không được mở timer nền hoặc gọi listener cũ
    ctrl.play();
    ctrl.load([{ id: 2 }, { id: 3 }], { autoPlay: true });
    assertEqual(timer.activeCount(), 0);
    ctrl.clear();
    assertEqual(hits, hitsAfterDispose);
  });

  test('dùng mặc định globalThis.setInterval/clearInterval với đúng receiver globalThis (chống Illegal invocation)', () => {
    const origSetInterval = globalThis.setInterval;
    const origClearInterval = globalThis.clearInterval;
    let nextId = 100;
    const active = new Map();
    const calls = { set: [], clear: [] };

    globalThis.setInterval = function strictSetInterval(cb, ms) {
      if (this !== globalThis) {
        throw new TypeError('Illegal invocation');
      }
      const id = nextId;
      nextId += 1;
      active.set(id, cb);
      calls.set.push({ id, ms });
      return id;
    };
    globalThis.clearInterval = function strictClearInterval(id) {
      if (this !== globalThis) {
        throw new TypeError('Illegal invocation');
      }
      active.delete(id);
      calls.clear.push(id);
    };

    try {
      // Không truyền setIntervalFn/clearIntervalFn; đồng thời kiểm tra fallback baseIntervalMs = 900, speed = 1
      const ctrl = new PlaybackController({ baseIntervalMs: 0, speed: 0 });
      ctrl.load([{ id: 0 }, { id: 1 }, { id: 2 }]);
      ctrl.play();

      assertEqual(ctrl.getState().playing, true);
      assertEqual(calls.set.length, 1);
      assertEqual(calls.set[0].ms, 900);
      assertEqual(active.size, 1);

      // Tick tới bước cuối -> tự dừng và gọi clearInterval mặc định với this === globalThis
      const firstId = calls.set[0].id;
      active.get(firstId)();
      assertEqual(ctrl.getState().index, 1);
      active.get(firstId)();
      assertEqual(ctrl.getState().index, 2);
      assertEqual(ctrl.getState().playing, false);
      assertEqual(active.size, 0);
      assertDeepEqual(calls.clear, [firstId]);

      // Phát lại rồi dispose() -> gọi clearInterval mặc định với đúng receiver
      ctrl.play();
      assertEqual(active.size, 1);
      const secondId = calls.set[1].id;
      ctrl.dispose();
      assertEqual(active.size, 0);
      assertDeepEqual(calls.clear, [firstId, secondId]);
    } finally {
      globalThis.setInterval = origSetInterval;
      globalThis.clearInterval = origClearInterval;
    }
  });
});

describe('ui/graph-adapter.js — computeCycleStepVisual', () => {
  test('xử lý chính xác các bước init, visit, backtrack, cycle-found và done từ C++ Wasm', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);
    const res = findSimpleCycles(graph, {
      startAccount: 'T00001',
      k: 3,
      requireIncreasingTime: true,
    });
    assertEqual(res.ok, true);
    assertEqual(res.cycles.length, 1);

    const initStep = res.steps.find((s) => s.type === 'init');
    const vInit = computeCycleStepVisual(initStep, { startAccount: 'T00001' });
    assertEqual(vInit.active, true);
    assertEqual(vInit.startNode, 'T00001');
    assertEqual(vInit.currentNode, 'T00001');

    const visitStep = res.steps.find((s) => s.type === 'visit');
    const vVisit = computeCycleStepVisual(visitStep, { startAccount: 'T00001' });
    assertTruthy(vVisit.pathNodes.has('T00001'));
    assertTruthy(vVisit.pathNodes.has(visitStep.currentNode));
    assertEqual(vVisit.activeEdgeId, makeEdgeId(visitStep.activeEdge.from, visitStep.activeEdge.to));

    const backStep = res.steps.find((s) => s.type === 'backtrack');
    assertTruthy(backStep);
    const vBack = computeCycleStepVisual(backStep, { startAccount: 'T00001' });
    assertEqual(vBack.backtrackEdgeId, makeEdgeId(backStep.activeEdge.from, backStep.activeEdge.to));

    const foundStep = res.steps.find((s) => s.type === 'cycle-found');
    assertTruthy(foundStep);
    const vFound = computeCycleStepVisual(foundStep, { startAccount: 'T00001' });
    assertTruthy(vFound.cycleNodes.has('T00001'));
    assertTruthy(vFound.cycleNodes.has('T00002'));
    assertTruthy(vFound.cycleNodes.has('T00003'));
    assertTruthy(vFound.cycleEdges.has(makeEdgeId('T00001', 'T00002')));
    assertTruthy(vFound.cycleEdges.has(makeEdgeId('T00002', 'T00003')));
    assertTruthy(vFound.cycleEdges.has(makeEdgeId('T00003', 'T00001')));

    const doneStep = res.steps[res.steps.length - 1];
    assertEqual(doneStep.type, 'done');
    const vDonePlain = computeCycleStepVisual(doneStep, { startAccount: 'T00001' });
    assertEqual(vDonePlain.cycleEdges.size, 0);
    assertEqual(vDonePlain.startNode, 'T00001');

    // Khi có overrideCycle (ví dụ khi log bị cắt maxSteps), vẫn tô sáng chu trình đã chọn
    const vOverride = computeCycleStepVisual(null, {
      startAccount: 'T00001',
      overrideCycle: res.cycles[0],
    });
    assertEqual(vOverride.active, true);
    assertEqual(vOverride.cycleEdges.size, 3);
    assertTruthy(vOverride.cycleEdges.has(makeEdgeId('T00003', 'T00001')));

    graph.dispose();
  });

  test('đánh dấu chính xác bước skip-time và hỗ trợ mã tài khoản chứa dấu gạch dưới', () => {
    const graph = new TransactionGraph([
      { id: 1, from: 'A__B', to: 'C', money: 100, timePoint: '10:00:00', timeSeconds: 36000, atm: 'ATM1' },
      { id: 2, from: 'C', to: 'D__E', money: 100, timePoint: '09:00:00', timeSeconds: 32400, atm: 'ATM1' },
      { id: 3, from: 'D__E', to: 'A__B', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM1' },
    ]);
    const res = findSimpleCycles(graph, {
      startAccount: 'A__B',
      k: 3,
      requireIncreasingTime: true,
    });
    const skipStep = res.steps.find((s) => s.type === 'skip-time');
    assertTruthy(skipStep);
    const visual = computeCycleStepVisual(skipStep, { startAccount: 'A__B' });
    assertEqual(visual.prunedEdgeId, makeEdgeId('C', 'D__E'));
    assertTruthy(visual.matchedNodes.has('D__E'));
    graph.dispose();
  });

  test('hỗ trợ done + overrideCycle, step.type không xác định, init fallback và activeEdge ở cycle-found', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);
    const res = findSimpleCycles(graph, {
      startAccount: 'T00001',
      k: 3,
      requireIncreasingTime: true,
    });
    const doneStep = res.steps[res.steps.length - 1];
    assertEqual(doneStep.type, 'done');

    // Bước done kèm overrideCycle vẫn phải tô sáng đầy đủ chu trình đã chọn
    const vDoneOverride = computeCycleStepVisual(doneStep, {
      startAccount: 'T00001',
      overrideCycle: res.cycles[0],
    });
    assertEqual(vDoneOverride.active, true);
    assertEqual(vDoneOverride.cycleEdges.size, 3);
    assertTruthy(vDoneOverride.cycleNodes.has('T00001'));

    // Bước done không startAccount và không overrideCycle thì inactive
    const vDoneEmpty = computeCycleStepVisual({ type: 'done' }, {});
    assertEqual(vDoneEmpty.active, false);
    assertEqual(vDoneEmpty.startNode, null);

    // Nhánh default cho loại bước không xác định vẫn dựng đường đi an toàn
    const vUnknown = computeCycleStepVisual(
      { type: 'unknown-step', path: ['A', 'B'] },
      { startAccount: 'A' },
    );
    assertEqual(vUnknown.active, true);
    assertTruthy(vUnknown.pathNodes.has('A') && vUnknown.pathNodes.has('B'));
    assertTruthy(vUnknown.pathEdges.has(makeEdgeId('A', 'B')));
    assertEqual(vUnknown.activeEdgeId, null);
    assertEqual(vUnknown.prunedEdgeId, null);
    assertEqual(vUnknown.backtrackEdgeId, null);

    // init không truyền startAccount tự fallback sang currentNode/path[0]
    const vInitFallback = computeCycleStepVisual(
      { type: 'init', currentNode: 'X', path: ['X'] },
      {},
    );
    assertEqual(vInitFallback.startNode, 'X');
    assertEqual(vInitFallback.currentNode, 'X');
    assertTruthy(vInitFallback.matchedNodes.has('X'));

    // cycle-found giữ lại cả activeEdgeId và pathEdges
    const foundStep = res.steps.find((s) => s.type === 'cycle-found');
    assertTruthy(foundStep && foundStep.activeEdge);
    const vFound = computeCycleStepVisual(foundStep, { startAccount: 'T00001' });
    assertEqual(
      vFound.activeEdgeId,
      makeEdgeId(foundStep.activeEdge.from, foundStep.activeEdge.to),
    );
    assertTruthy(vFound.pathEdges.has(makeEdgeId('T00001', 'T00002')));

    graph.dispose();
  });
});

describe('ui/graph-adapter.js — computeMaxFlowStepVisual', () => {
  test('ánh xạ chính xác cạnh ngược (isReverse) về cạnh gốc to -> from', () => {
    // Đồ thị buộc Edmonds-Karp dùng cạnh ngược B -> A để hoàn trả luồng của cạnh gốc A -> B
    const graph = new TransactionGraph([
      { from: 'S', to: 'A', money: 1, atm: 'ATM01' },
      { from: 'A', to: 'B', money: 1, atm: 'ATM01' },
      { from: 'B', to: 'T', money: 1, atm: 'ATM01' },
      { from: 'S', to: 'C', money: 1, atm: 'ATM01' },
      { from: 'C', to: 'B', money: 1, atm: 'ATM01' },
      { from: 'A', to: 'D', money: 1, atm: 'ATM01' },
      { from: 'D', to: 'T', money: 1, atm: 'ATM01' },
    ]);

    const res = computeMaxFlow(graph, { source: 'S', sink: 'T' });
    assertEqual(res.ok, true);
    assertEqual(res.maxFlow, 2);

    const revAugStep = res.steps.find(
      (s) => s.type === 'augment-path' && s.pathEdges.some((e) => e.isReverse),
    );
    assertTruthy(revAugStep, 'phải có bước augment-path đi qua cạnh ngược');

    const revEdge = revAugStep.pathEdges.find((e) => e.isReverse);
    assertEqual(revEdge.from, 'B');
    assertEqual(revEdge.to, 'A');

    const visual = computeMaxFlowStepVisual(revAugStep, { source: 'S', sink: 'T' });
    // Quan trọng: phải tô sáng cạnh gốc A -> B (to -> from), KHÔNG phải B -> A
    assertTruthy(visual.reversePathEdges.has(makeEdgeId('A', 'B')));
    assertEqual(visual.reversePathEdges.has(makeEdgeId('B', 'A')), false);
    assertTruthy(visual.forwardPathEdges.has(makeEdgeId('S', 'C')));
    assertTruthy(visual.forwardPathEdges.has(makeEdgeId('D', 'T')));

    graph.dispose();
  });

  test('gắn nhãn flow/capacity, phân biệt cạnh bão hòa/chưa bão hòa và hiển thị Min-Cut', () => {
    const parsed = parseTransactions(SAMPLES.maxFlowBottleneck.data);
    const graph = new TransactionGraph(parsed.transactions);
    const res = computeMaxFlow(graph, { source: 'T00001', sink: 'T00008' });
    assertEqual(res.ok, true);
    assertTruthy(Math.abs(res.maxFlow - res.minCut.totalCapacity) < FLOAT_EPS);

    const initVisual = computeMaxFlowStepVisual(res.steps[0], {
      source: 'T00001',
      sink: 'T00008',
    });
    assertEqual(initVisual.edgeLabels.get(makeEdgeId('T00006', 'T00008')), '0 / 650');
    assertEqual(initVisual.saturatedEdges.size, 0);
    assertEqual(initVisual.partialFlowEdges.size, 0);

    const minCutStep = res.steps[res.steps.length - 1];
    assertEqual(minCutStep.type, 'min-cut');
    const mcVisual = computeMaxFlowStepVisual(minCutStep, {
      source: 'T00001',
      sink: 'T00008',
    });
    assertEqual(mcVisual.edgeLabels.get(makeEdgeId('T00006', 'T00008')), '650 / 650');
    assertEqual(mcVisual.edgeLabels.get(makeEdgeId('T00007', 'T00008')), '900 / 900');
    assertTruthy(mcVisual.saturatedEdges.has(makeEdgeId('T00006', 'T00008')));
    assertTruthy(mcVisual.saturatedEdges.has(makeEdgeId('T00007', 'T00008')));
    assertDeepEqual(
      Array.from(mcVisual.minCutEdges).sort(),
      [makeEdgeId('T00006', 'T00008'), makeEdgeId('T00007', 'T00008')].sort(),
    );
    assertTruthy(mcVisual.reachableNodes.has('T00001'));
    assertTruthy(mcVisual.unreachableNodes.has('T00008'));

    // Truyền null trả về trạng thái tắt
    const emptyVisual = computeMaxFlowStepVisual(null, { source: 'T00001', sink: 'T00008' });
    assertEqual(emptyVisual.active, false);
    assertEqual(emptyVisual.edgeLabels.size, 0);

    graph.dispose();
  });

  test('đồ thị ngắt kết nối (maxFlow = 0) vẫn giữ đúng tập R và V \\ R', () => {
    const graph = new TransactionGraph([
      { from: 'S', to: 'A', money: 100, atm: 'ATM01' },
      { from: 'B', to: 'T', money: 100, atm: 'ATM01' },
    ]);
    const res = computeMaxFlow(graph, { source: 'S', sink: 'T' });
    const mcVisual = computeMaxFlowStepVisual(res.steps[res.steps.length - 1], {
      source: 'S',
      sink: 'T',
    });
    assertEqual(mcVisual.minCutEdges.size, 0);
    assertTruthy(mcVisual.reachableNodes.has('S'));
    assertTruthy(mcVisual.reachableNodes.has('A'));
    assertTruthy(mcVisual.unreachableNodes.has('B'));
    assertTruthy(mcVisual.unreachableNodes.has('T'));
    assertEqual(mcVisual.edgeLabels.get(makeEdgeId('S', 'A')), '0 / 100');
    graph.dispose();
  });

  test('phân loại đồng thời partialFlowEdges + saturatedEdges ở bước trung gian flow-updated với số thập phân 0.1 / 0.3', () => {
    const graph = new TransactionGraph([
      { from: 'S', to: 'A', money: 0.1, atm: 'ATM01' },
      { from: 'S', to: 'B', money: 0.2, atm: 'ATM01' },
      { from: 'B', to: 'A', money: 0.2, atm: 'ATM01' },
      { from: 'A', to: 'T', money: 0.3, atm: 'ATM01' },
    ]);

    const res = computeMaxFlow(graph, { source: 'S', sink: 'T' });
    assertEqual(res.ok, true);

    // Đường tăng ngắn nhất đầu tiên duy nhất có 2 cạnh: S -> A -> T (+0.1)
    const firstUpdate = res.steps.find((s) => s.type === 'flow-updated');
    assertTruthy(firstUpdate);

    const midVisual = computeMaxFlowStepVisual(firstUpdate, { source: 'S', sink: 'T' });
    assertEqual(midVisual.edgeLabels.get(makeEdgeId('S', 'A')), '0,1 / 0,1');
    assertEqual(midVisual.edgeLabels.get(makeEdgeId('A', 'T')), '0,1 / 0,3');
    assertTruthy(midVisual.saturatedEdges.has(makeEdgeId('S', 'A')));
    assertTruthy(midVisual.partialFlowEdges.has(makeEdgeId('A', 'T')));
    assertEqual(midVisual.partialFlowEdges.has(makeEdgeId('S', 'B')), false);

    // Tại bước min-cut: 0.1 + 0.2 (IEEE 754) trên A -> T vẫn được nhận diện bão hòa
    const mcVisual = computeMaxFlowStepVisual(res.steps[res.steps.length - 1], {
      source: 'S',
      sink: 'T',
    });
    assertEqual(mcVisual.edgeLabels.get(makeEdgeId('A', 'T')), '0,3 / 0,3');
    assertTruthy(mcVisual.saturatedEdges.has(makeEdgeId('A', 'T')));
    assertEqual(mcVisual.partialFlowEdges.size, 0);

    graph.dispose();
  });

  test('đồ thị có đồng thời hai chiều A -> B và B -> A không nhầm lẫn cạnh ngược isReverse', () => {
    const step = {
      type: 'augment-path',
      pathNodes: ['S', 'C', 'B', 'A', 'D', 'T'],
      pathEdges: [
        { from: 'S', to: 'C', isReverse: false },
        { from: 'C', to: 'B', isReverse: false },
        { from: 'B', to: 'A', isReverse: true }, // hoàn trả luồng của cạnh gốc A -> B
        { from: 'A', to: 'D', isReverse: false },
        { from: 'D', to: 'T', isReverse: false },
      ],
      edgeFlows: [
        { from: 'A', to: 'B', flow: 1, capacity: 1 },
        { from: 'B', to: 'A', flow: 0.5, capacity: 2 },
      ],
    };

    const visual = computeMaxFlowStepVisual(step, { source: 'S', sink: 'T' });
    assertTruthy(visual.reversePathEdges.has(makeEdgeId('A', 'B')));
    assertEqual(visual.reversePathEdges.has(makeEdgeId('B', 'A')), false);
    assertEqual(visual.edgeLabels.get(makeEdgeId('A', 'B')), '1 / 1');
    assertEqual(visual.edgeLabels.get(makeEdgeId('B', 'A')), '0,5 / 2');
    assertTruthy(visual.saturatedEdges.has(makeEdgeId('A', 'B')));
    assertTruthy(visual.partialFlowEdges.has(makeEdgeId('B', 'A')));
  });
});
