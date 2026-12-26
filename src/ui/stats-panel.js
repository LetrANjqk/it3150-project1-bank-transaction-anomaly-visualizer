import {
  filterByAtm,
  getAccountDetail,
  getAtmList,
  getSortedAccounts,
} from '../wasm/engine.js';
import { formatMoney, formatSignedMoney } from './format.js';

function getSignedClass(value) {
  if (value > 1e-9) return 'val-pos';
  if (value < -1e-9) return 'val-neg';
  return 'val-zero';
}

/**
 * Bộ điều khiển Chức năng 1 (dải KPI, bộ lọc ATM, bảng tài khoản có tìm kiếm/sắp xếp,
 * và khu vực tra cứu chi tiết tài khoản / cạnh gộp).
 */
export class StatsPanel {
  /**
   * @param {import('./state.js').AppState} appState
   * @param {{ onFocusNode?: (accountId: string) => void }} [callbacks]
   */
  constructor(appState, callbacks = {}) {
    this.appState = appState;
    this.onFocusNode = callbacks.onFocusNode;
    this.detailDirectionFilter = 'all'; // 'all' (tất cả) | 'out' (tiền đi) | 'in' (tiền đến)
    this.lastSelectedAccount = null;

    this.kpiNodes = document.getElementById('kpi-nodes');
    this.kpiEdges = document.getElementById('kpi-edges');
    this.kpiTxs = document.getElementById('kpi-txs');
    this.kpiMoney = document.getElementById('kpi-money');
    this.kpiAtms = document.getElementById('kpi-atms');

    this.atmSelectEl = document.getElementById('atm-select');
    this.atmChipsEl = document.getElementById('atm-chips');
    this.atmSummaryEl = document.getElementById('atm-summary');

    this.searchEl = document.getElementById('account-search');
    this.sortSelectEl = document.getElementById('sort-select');
    this.tableCountBadgeEl = document.getElementById('table-count-badge');
    this.tbodyEl = document.getElementById('accounts-tbody');
    this.sortHeaders = Array.from(document.querySelectorAll('th[data-sort-col]'));
    this.sortButtons = Array.from(document.querySelectorAll('button[data-sort-key]'));

    this.detailClearBtn = document.getElementById('detail-clear-btn');
    this.detailInspectorEl = document.getElementById('detail-inspector');

    this.#bindEvents();
  }

  #bindEvents() {
    this.atmSelectEl.addEventListener('change', () => {
      this.appState.setAtmFilter(this.atmSelectEl.value);
    });

    this.searchEl.addEventListener('input', () => {
      this.appState.setAccountSearch(this.searchEl.value);
    });

    this.sortSelectEl.addEventListener('change', () => {
      const [sortBy, order] = this.sortSelectEl.value.split(':');
      this.appState.setSort(sortBy, order);
    });

    for (const btn of this.sortButtons) {
      btn.addEventListener('click', () => {
        const key = btn.dataset.sortKey;
        if (key) {
          this.appState.toggleSort(key);
        }
      });
    }

    this.detailClearBtn.addEventListener('click', () => {
      this.detailDirectionFilter = 'all';
      this.appState.clearDetail();
    });
  }

  #renderKpis(graph) {
    const summary = graph.getSummary();
    this.kpiNodes.textContent = String(summary.nodeCount);
    this.kpiEdges.textContent = String(summary.edgeCount);
    this.kpiTxs.textContent = String(summary.transactionCount);
    this.kpiMoney.textContent = formatMoney(summary.totalMoney);
    this.kpiAtms.textContent = String(summary.atmCount);
  }

  #renderAtmFilter(graph, activeAtm, filteredAtm = null) {
    const atms = getAtmList(graph);

    this.atmSelectEl.replaceChildren();
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = `Tất cả ATM (${atms.length})`;
    this.atmSelectEl.appendChild(allOpt);
    for (const atm of atms) {
      const opt = document.createElement('option');
      opt.value = atm;
      opt.textContent = atm;
      this.atmSelectEl.appendChild(opt);
    }
    this.atmSelectEl.value = activeAtm;

    this.atmChipsEl.replaceChildren();
    if (atms.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'field-hint';
      empty.textContent = 'Chưa có dữ liệu ATM.';
      this.atmChipsEl.appendChild(empty);
    } else {
      const allChip = document.createElement('button');
      allChip.type = 'button';
      allChip.className = 'chip';
      allChip.setAttribute('aria-pressed', String(activeAtm === ''));
      allChip.textContent = 'Tất cả';
      allChip.addEventListener('click', () => this.appState.setAtmFilter(''));
      this.atmChipsEl.appendChild(allChip);

      for (const atm of atms) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.setAttribute('aria-pressed', String(activeAtm === atm));
        chip.textContent = atm;
        chip.addEventListener('click', () => {
          this.appState.setAtmFilter(activeAtm === atm ? '' : atm);
        });
        this.atmChipsEl.appendChild(chip);
      }
    }

    if (!activeAtm) {
      this.atmSummaryEl.classList.add('hidden');
      this.atmSummaryEl.replaceChildren();
      return;
    }

    const filtered = filteredAtm ?? filterByAtm(graph, activeAtm);
    this.atmSummaryEl.classList.remove('hidden');
    this.atmSummaryEl.replaceChildren();

    const headerRow = document.createElement('div');
    headerRow.className = 'atm-summary-row';
    const title = document.createElement('strong');
    title.className = 'mono';
    title.style.color = '#e9d5ff';
    title.textContent = `${activeAtm}: ${filtered.transactionCount} GD · ${formatMoney(filtered.totalMoney)}`;

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'inline-link-btn atm-link';
    clearBtn.textContent = 'Bỏ lọc';
    clearBtn.addEventListener('click', () => this.appState.setAtmFilter(''));
    headerRow.append(title, clearBtn);

    const accountsLine = document.createElement('div');
    accountsLine.style.color = 'var(--color-muted-foreground)';
    accountsLine.appendChild(document.createTextNode('Tài khoản liên quan: '));
    filtered.accounts.forEach((acc, idx) => {
      if (idx > 0) accountsLine.appendChild(document.createTextNode(', '));
      const accBtn = document.createElement('button');
      accBtn.type = 'button';
      accBtn.className = 'inline-link-btn mono';
      accBtn.textContent = acc;
      accBtn.addEventListener('click', () => {
        this.appState.selectAccount(acc);
        this.onFocusNode?.(acc);
      });
      accountsLine.appendChild(accBtn);
    });

    const txList = document.createElement('div');
    txList.className = 'tx-list';
    txList.style.maxHeight = '140px';
    for (const tx of filtered.transactions) {
      txList.appendChild(this.#buildTxItem(tx, 'atm', null));
    }

    this.atmSummaryEl.append(headerRow, accountsLine, txList);
  }

  #renderAccountTable(state, filteredAtm = null) {
    const { graph, sortBy, sortOrder, accountSearch, selectedAccount, activeAtm } = state;

    const selectVal = `${sortBy}:${sortOrder}`;
    if (Array.from(this.sortSelectEl.options).some((opt) => opt.value === selectVal)) {
      this.sortSelectEl.value = selectVal;
    }

    for (const th of this.sortHeaders) {
      const col = th.dataset.sortCol;
      const isActive = col === sortBy;
      th.setAttribute('aria-sort', isActive ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none');
      const btn = th.querySelector('.sort-btn');
      const ind = th.querySelector('.sort-ind');
      if (btn) btn.classList.toggle('is-active', isActive);
      if (ind) ind.textContent = isActive ? (sortOrder === 'asc' ? '↑' : '↓') : '';
    }

    let rows = getSortedAccounts(graph, { sortBy, order: sortOrder });
    const atmAccountSet = activeAtm ? new Set((filteredAtm ?? filterByAtm(graph, activeAtm)).accounts) : null;
    if (atmAccountSet) {
      rows = rows.filter((row) => atmAccountSet.has(row.accountId));
    }

    const q = accountSearch.trim().toLowerCase();
    if (q) {
      rows = rows.filter((row) => row.accountId.toLowerCase().includes(q));
    }

    this.tableCountBadgeEl.textContent = `${rows.length} tài khoản`;
    this.tbodyEl.replaceChildren();

    if (rows.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.style.textAlign = 'center';
      td.style.color = 'var(--color-muted-foreground)';
      td.style.padding = '16px 8px';
      td.textContent =
        graph.accounts.size === 0
          ? 'Chưa có tài khoản nào trong đồ thị.'
          : 'Không có tài khoản khớp điều kiện tìm kiếm / lọc ATM.';
      tr.appendChild(td);
      this.tbodyEl.appendChild(tr);
      return;
    }

    for (const row of rows) {
      const tr = document.createElement('tr');
      tr.tabIndex = 0;
      const isSelected = selectedAccount === row.accountId;
      tr.classList.toggle('is-selected', isSelected);
      if (isSelected) {
        tr.setAttribute('aria-current', 'true');
      } else {
        tr.removeAttribute('aria-current');
      }

      const tdId = document.createElement('td');
      tdId.className = 'acct';
      tdId.textContent = row.accountId;

      const tdSent = document.createElement('td');
      tdSent.className = 'num val-neg';
      tdSent.textContent = formatMoney(row.totalSent);

      const tdRecv = document.createElement('td');
      tdRecv.className = 'num val-pos';
      tdRecv.textContent = formatMoney(row.totalReceived);

      const tdNet = document.createElement('td');
      tdNet.className = `num ${getSignedClass(row.netFlow)}`;
      tdNet.textContent = formatSignedMoney(row.netFlow);

      const tdCount = document.createElement('td');
      tdCount.className = 'num';
      tdCount.textContent = String(row.txCount);

      tr.append(tdId, tdSent, tdRecv, tdNet, tdCount);

      const selectThis = () => {
        this.detailDirectionFilter = 'all';
        this.appState.selectAccount(row.accountId);
        this.onFocusNode?.(row.accountId);
      };

      tr.addEventListener('click', selectThis);
      tr.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectThis();
        }
      });

      this.tbodyEl.appendChild(tr);
    }
  }

  #buildTxItem(tx, mode, currentAccountId) {
    const item = document.createElement('div');
    let dirClass = 'dir-atm';
    let moneyPrefix = '';
    let moneyColorClass = '';

    if (mode === 'account' && currentAccountId) {
      const isOut = tx.from === currentAccountId;
      dirClass = isOut ? 'dir-out' : 'dir-in';
      moneyPrefix = isOut ? '−' : '+';
      moneyColorClass = isOut ? 'val-neg' : 'val-pos';
    } else if (mode === 'edge') {
      dirClass = 'dir-out';
    }

    item.className = `tx-item ${dirClass}`;

    const route = document.createElement('div');
    route.className = 'tx-route';

    const makeAccButton = (acc) => {
      if (currentAccountId && acc === currentAccountId) {
        const span = document.createElement('span');
        span.textContent = acc;
        return span;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inline-link-btn mono';
      btn.textContent = acc;
      btn.addEventListener('click', () => {
        this.detailDirectionFilter = 'all';
        this.appState.selectAccount(acc);
        this.onFocusNode?.(acc);
      });
      return btn;
    };

    route.appendChild(makeAccButton(tx.from));
    const arrow = document.createElement('span');
    arrow.style.color = 'var(--color-subtle-foreground)';
    arrow.textContent = '→';
    route.appendChild(arrow);
    route.appendChild(makeAccButton(tx.to));

    const money = document.createElement('div');
    money.className = `tx-money ${moneyColorClass}`;
    money.textContent = `${moneyPrefix}${formatMoney(tx.money)}`;

    const meta = document.createElement('div');
    meta.className = 'tx-meta';
    const time = document.createElement('span');
    time.textContent = tx.timePoint || '—';

    const atmBtn = document.createElement('button');
    atmBtn.type = 'button';
    atmBtn.className = 'inline-link-btn atm-link';
    atmBtn.textContent = tx.atm || '—';
    atmBtn.title = `Lọc nhanh theo ${tx.atm}`;
    atmBtn.addEventListener('click', () => {
      if (tx.atm) {
        this.appState.setAtmFilter(tx.atm);
      }
    });

    meta.append(time, atmBtn);
    item.append(route, money, meta);
    return item;
  }

  #buildMetricBox(label, valueText, valueClass = '') {
    const box = document.createElement('div');
    box.className = 'metric-box';
    const labelEl = document.createElement('span');
    labelEl.className = 'metric-label';
    labelEl.textContent = label;
    const valEl = document.createElement('span');
    valEl.className = `metric-val ${valueClass}`;
    valEl.textContent = valueText;
    box.append(labelEl, valEl);
    return box;
  }

  #renderDetailInspector(state) {
    const { graph, selectedAccount, selectedEdge } = state;
    this.detailInspectorEl.replaceChildren();

    if (selectedAccount) {
      const detail = getAccountDetail(graph, selectedAccount);
      if (detail) {
        this.detailClearBtn.classList.remove('hidden');
        const card = document.createElement('div');
        card.className = 'detail-card';

        const head = document.createElement('div');
        head.className = 'detail-head';
        const title = document.createElement('span');
        title.className = 'detail-id';
        title.textContent = detail.accountId;
        const badge = document.createElement('span');
        badge.className = 'badge badge-neutral mono';
        badge.textContent = `${detail.txCount} GD (${detail.sentCount} đi · ${detail.receivedCount} đến)`;
        head.append(title, badge);

        const metrics = document.createElement('div');
        metrics.className = 'detail-metrics';
        metrics.append(
          this.#buildMetricBox('Tổng tiền đi', formatMoney(detail.totalSent), 'val-neg'),
          this.#buildMetricBox('Tổng tiền đến', formatMoney(detail.totalReceived), 'val-pos'),
          this.#buildMetricBox('Dòng tiền ròng', formatSignedMoney(detail.netFlow), getSignedClass(detail.netFlow)),
        );

        const filterRow = document.createElement('div');
        filterRow.className = 'section-head';
        const listLabel = document.createElement('span');
        listLabel.className = 'field-hint';
        listLabel.textContent = 'Lịch sử giao dịch chi tiết';

        const pills = document.createElement('div');
        pills.className = 'filter-pills';
        const filterDefs = [
          { key: 'all', label: `Tất cả (${detail.txCount})` },
          { key: 'out', label: `Đi (${detail.sentCount})` },
          { key: 'in', label: `Đến (${detail.receivedCount})` },
        ];
        for (const def of filterDefs) {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'chip';
          pill.setAttribute('aria-pressed', String(this.detailDirectionFilter === def.key));
          pill.textContent = def.label;
          pill.addEventListener('click', () => {
            this.detailDirectionFilter = def.key;
            this.#renderDetailInspector(this.appState.getState());
          });
          pills.appendChild(pill);
        }
        filterRow.append(listLabel, pills);

        const txList = document.createElement('div');
        txList.className = 'tx-list';
        const visibleTxs = detail.transactions
          .filter((tx) => {
            if (this.detailDirectionFilter === 'out') return tx.from === detail.accountId;
            if (this.detailDirectionFilter === 'in') return tx.to === detail.accountId;
            return true;
          })
          .sort((a, b) => (a.timeSeconds ?? 0) - (b.timeSeconds ?? 0));

        if (visibleTxs.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'field-hint';
          empty.textContent = 'Không có giao dịch thuộc chiều này.';
          txList.appendChild(empty);
        } else {
          for (const tx of visibleTxs) {
            txList.appendChild(this.#buildTxItem(tx, 'account', detail.accountId));
          }
        }

        card.append(head, metrics, filterRow, txList);
        this.detailInspectorEl.appendChild(card);
        return;
      }
    }

    if (selectedEdge) {
      const edge = graph.getEdge(selectedEdge.from, selectedEdge.to);
      if (edge) {
        this.detailClearBtn.classList.remove('hidden');
        const card = document.createElement('div');
        card.className = 'detail-card';

        const head = document.createElement('div');
        head.className = 'detail-head';
        const title = document.createElement('span');
        title.className = 'detail-id';
        title.textContent = `${edge.from} → ${edge.to}`;
        const badge = document.createElement('span');
        badge.className = 'badge badge-info mono';
        badge.textContent = `Cạnh gộp · ${edge.count} GD`;
        head.append(title, badge);

        const metrics = document.createElement('div');
        metrics.className = 'detail-metrics';
        metrics.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
        metrics.append(
          this.#buildMetricBox('Tổng sức chứa (gộp)', formatMoney(edge.totalMoney), 'val-pos'),
          this.#buildMetricBox('Số giao dịch gốc', `${edge.count} giao dịch`),
        );

        const txList = document.createElement('div');
        txList.className = 'tx-list';
        const sortedTxs = [...edge.transactions].sort(
          (a, b) => (a.timeSeconds ?? 0) - (b.timeSeconds ?? 0),
        );
        for (const tx of sortedTxs) {
          txList.appendChild(this.#buildTxItem(tx, 'edge', null));
        }

        card.append(head, metrics, txList);
        this.detailInspectorEl.appendChild(card);
        return;
      }
    }

    this.detailClearBtn.classList.add('hidden');
    const empty = document.createElement('div');
    empty.className = 'detail-empty';
    empty.textContent =
      'Chọn một đỉnh tài khoản, một cạnh gộp trên đồ thị hoặc một dòng trong bảng để xem tổng tiền đi/đến và toàn bộ giao dịch chi tiết.';
    this.detailInspectorEl.appendChild(empty);
  }

  render(state, meta) {
    const reason = meta?.reason ?? 'init';
    const graphChanged = !meta || meta.graphChanged || reason === 'init';

    if (graphChanged || state.selectedAccount !== this.lastSelectedAccount) {
      this.detailDirectionFilter = 'all';
      this.lastSelectedAccount = state.selectedAccount;
    }

    if (graphChanged) {
      this.#renderKpis(state.graph);
    }

    const filteredAtm = state.activeAtm ? filterByAtm(state.graph, state.activeAtm) : null;

    if (graphChanged || reason === 'atm' || reason === 'selection') {
      this.#renderAtmFilter(state.graph, state.activeAtm, filteredAtm);
    }

    if (this.searchEl.value !== state.accountSearch) {
      this.searchEl.value = state.accountSearch;
    }

    if (graphChanged || reason === 'sort' || reason === 'search' || reason === 'atm' || reason === 'selection') {
      this.#renderAccountTable(state, filteredAtm);
    }

    if (graphChanged || reason === 'selection') {
      this.#renderDetailInspector(state);
    }
  }
}
