import {
  MIN_NODE_SIZE,
  buildCytoscapeElements,
  computeEdgeLabelOffsets,
} from './graph-adapter.js';

const ALL_VISUAL_CLASSES = [
  'dimmed',
  'node-selected',
  'node-neighbor',
  'node-atm-match',
  'edge-outgoing',
  'edge-incoming',
  'edge-atm-match',
  'edge-selected',
  // Chức năng 2 — DFS chu trình đơn
  'algo-path',
  'algo-start',
  'algo-current',
  'algo-cycle',
  'algo-active',
  'algo-pruned',
  'algo-backtrack',
  // Chức năng 3 — Edmonds-Karp & Min-Cut
  'flow-unreachable',
  'flow-reachable',
  'flow-path-node',
  'flow-source',
  'flow-sink',
  'flow-partial',
  'flow-saturated',
  'flow-augment-fwd',
  'flow-augment-rev',
  'flow-mincut',
].join(' ');

const LAYOUT_OPTIONS = {
  cose: {
    name: 'cose',
    animate: false,
    padding: 56,
    nodeRepulsion: () => 28000,
    nodeOverlap: 48,
    idealEdgeLength: () => 220,
    edgeElasticity: () => 100,
    gravity: 0.16,
    numIter: 900,
  },
  circle: {
    name: 'circle',
    animate: false,
    padding: 56,
    avoidOverlap: true,
    spacingFactor: 1.35,
  },
  breadthfirst: {
    name: 'breadthfirst',
    directed: true,
    animate: false,
    padding: 56,
    avoidOverlap: true,
    spacingFactor: 1.65,
  },
  grid: {
    name: 'grid',
    animate: false,
    padding: 56,
    avoidOverlap: true,
    spacingFactor: 1.35,
  },
};

function createCytoscapeStyles() {
  return [
    {
      selector: 'node',
      style: {
        label: 'data(label)',
        width: 'data(size)',
        height: 'data(size)',
        'background-color': '#1e293b',
        'border-width': 2.5,
        'border-color': '#38bdf8',
        color: '#f8fafc',
        'font-family': 'Fira Code, ui-monospace, monospace',
        'font-size': 10.5,
        'font-weight': 600,
        'text-valign': 'center',
        'text-halign': 'center',
        'text-wrap': 'ellipsis',
        'text-max-width': (ele) => `${Math.max(38, (ele.data('size') || MIN_NODE_SIZE) - 12)}px`,
        'text-outline-color': '#020617',
        'text-outline-width': 2,
        'transition-property': 'background-color, border-color, opacity, border-width',
        'transition-duration': '160ms',
      },
    },
    {
      selector: 'edge',
      style: {
        label: 'data(label)',
        width: 'data(width)',
        'curve-style': 'bezier',
        'control-point-step-size': 56,
        'line-color': '#64748b',
        'target-arrow-color': '#94a3b8',
        'target-arrow-shape': 'triangle',
        'arrow-scale': 1.05,
        color: '#e2e8f0',
        'font-family': 'Fira Code, ui-monospace, monospace',
        'font-size': 9.5,
        'font-weight': 500,
        'text-background-color': '#020617',
        'text-background-opacity': 0.94,
        'text-background-padding': '3px',
        'text-background-shape': 'roundrectangle',
        'text-border-color': '#334155',
        'text-border-width': 1,
        'text-border-opacity': 0.9,
        'text-rotation': 'none',
        'text-margin-x': 'data(labelOffsetX)',
        'text-margin-y': 'data(labelOffsetY)',
        'transition-property': 'line-color, target-arrow-color, opacity, width',
        'transition-duration': '160ms',
      },
    },
    {
      selector: 'node.dimmed',
      style: {
        opacity: 0.22,
      },
    },
    {
      selector: 'edge.dimmed',
      style: {
        opacity: 0.14,
      },
    },
    {
      selector: 'node.node-atm-match',
      style: {
        'background-color': '#3b0764',
        'border-color': '#c084fc',
        'border-width': 3,
      },
    },
    {
      selector: 'edge.edge-atm-match',
      style: {
        'line-color': '#a855f7',
        'target-arrow-color': '#c084fc',
        'text-border-color': '#a855f7',
        color: '#f3e8ff',
        'z-index': 15,
      },
    },
    {
      selector: 'edge.edge-outgoing',
      style: {
        'line-color': '#f97316',
        'target-arrow-color': '#fb923c',
        'text-border-color': '#f97316',
        color: '#ffedd5',
        'z-index': 20,
      },
    },
    {
      selector: 'edge.edge-incoming',
      style: {
        'line-color': '#22c55e',
        'target-arrow-color': '#4ade80',
        'text-border-color': '#22c55e',
        color: '#dcfce7',
        'z-index': 20,
      },
    },
    {
      selector: 'node.node-neighbor',
      style: {
        'background-color': '#0f2744',
        'border-color': '#7dd3fc',
        'border-width': 2.5,
      },
    },
    {
      selector: 'node.node-selected',
      style: {
        'background-color': '#0c4a6e',
        'border-color': '#38bdf8',
        'border-width': 4,
        'z-index': 30,
      },
    },
    {
      selector: 'edge.edge-selected',
      style: {
        'line-color': '#38bdf8',
        'target-arrow-color': '#7dd3fc',
        'text-border-color': '#38bdf8',
        color: '#e0f2fe',
        'z-index': 30,
      },
    },
    // --- Hiệu ứng Chức năng 2: DFS chu trình đơn độ dài k ---
    {
      selector: 'node.algo-path',
      style: {
        'background-color': '#0f2744',
        'border-color': '#38bdf8',
        'border-width': 3,
        'z-index': 18,
      },
    },
    {
      selector: 'node.algo-start',
      style: {
        'background-color': '#0c4a6e',
        'border-color': '#38bdf8',
        'border-width': 4,
        'z-index': 26,
      },
    },
    {
      selector: 'node.algo-current',
      style: {
        'background-color': '#422006',
        'border-color': '#facc15',
        'border-width': 4,
        'z-index': 32,
      },
    },
    {
      selector: 'node.algo-cycle',
      style: {
        'background-color': '#052e16',
        'border-color': '#22c55e',
        'border-width': 4,
        'z-index': 34,
      },
    },
    {
      selector: 'edge.algo-path',
      style: {
        'line-color': '#38bdf8',
        'target-arrow-color': '#7dd3fc',
        'text-border-color': '#38bdf8',
        color: '#e0f2fe',
        width: 4,
        'z-index': 22,
      },
    },
    {
      selector: 'edge.algo-pruned',
      style: {
        'line-color': '#f59e0b',
        'target-arrow-color': '#fbbf24',
        'text-border-color': '#f59e0b',
        color: '#fef3c7',
        'line-style': 'dashed',
        width: 3.5,
        'z-index': 24,
      },
    },
    {
      selector: 'edge.algo-backtrack',
      style: {
        'line-color': '#94a3b8',
        'target-arrow-color': '#cbd5e1',
        'text-border-color': '#64748b',
        color: '#f1f5f9',
        'line-style': 'dotted',
        width: 3.5,
        'z-index': 23,
      },
    },
    {
      selector: 'edge.algo-active',
      style: {
        'line-color': '#facc15',
        'target-arrow-color': '#fde047',
        'text-border-color': '#facc15',
        color: '#fef9c3',
        width: 4.5,
        'z-index': 30,
      },
    },
    {
      selector: 'edge.algo-cycle',
      style: {
        'line-color': '#22c55e',
        'target-arrow-color': '#4ade80',
        'text-border-color': '#22c55e',
        color: '#dcfce7',
        'line-style': 'solid',
        width: 5,
        'z-index': 36,
      },
    },
    // --- Hiệu ứng Chức năng 3: Edmonds-Karp & Min-Cut ---
    {
      selector: 'node.flow-unreachable',
      style: {
        'background-color': '#1e1b2e',
        'border-color': '#94a3b8',
        'border-style': 'dashed',
        'border-width': 2.5,
        opacity: 0.78,
        'z-index': 12,
      },
    },
    {
      selector: 'node.flow-reachable',
      style: {
        'background-color': '#0f2744',
        'border-color': '#38bdf8',
        'border-style': 'solid',
        'border-width': 3,
        'z-index': 18,
      },
    },
    {
      selector: 'node.flow-path-node',
      style: {
        'background-color': '#422006',
        'border-color': '#facc15',
        'border-width': 3.5,
        'z-index': 28,
      },
    },
    {
      selector: 'node.flow-source',
      style: {
        'background-color': '#0c4a6e',
        'border-color': '#38bdf8',
        'border-style': 'solid',
        'border-width': 4,
        'z-index': 35,
      },
    },
    {
      selector: 'node.flow-sink',
      style: {
        'background-color': '#052e16',
        'border-color': '#22c55e',
        'border-style': 'solid',
        'border-width': 4,
        'z-index': 35,
      },
    },
    {
      selector: 'edge.flow-partial',
      style: {
        'line-color': '#38bdf8',
        'target-arrow-color': '#7dd3fc',
        'text-border-color': '#38bdf8',
        color: '#e0f2fe',
        width: 3.5,
        'z-index': 16,
      },
    },
    {
      selector: 'edge.flow-saturated',
      style: {
        'line-color': '#22c55e',
        'target-arrow-color': '#4ade80',
        'text-border-color': '#22c55e',
        color: '#dcfce7',
        width: 4,
        'z-index': 19,
      },
    },
    {
      selector: 'edge.flow-augment-fwd',
      style: {
        'line-color': '#facc15',
        'target-arrow-color': '#fde047',
        'text-border-color': '#facc15',
        color: '#fef9c3',
        'line-style': 'solid',
        width: 5,
        'z-index': 30,
      },
    },
    {
      selector: 'edge.flow-augment-rev',
      style: {
        'line-color': '#e879f9',
        'target-arrow-color': '#f0abfc',
        'text-border-color': '#e879f9',
        color: '#fae8ff',
        'line-style': 'dashed',
        width: 5,
        'z-index': 31,
      },
    },
    // Đặt cuối cùng để Min-Cut luôn nổi bật trên cạnh bão hòa
    {
      selector: 'edge.flow-mincut',
      style: {
        'line-color': '#ef4444',
        'target-arrow-color': '#f87171',
        'text-border-color': '#ef4444',
        color: '#fee2e2',
        'line-style': 'dashed',
        width: 5.5,
        'z-index': 40,
      },
    },
    // Đặt sau cùng để khi di chuột qua bất kỳ cạnh nào (kể cả đang tô sáng) nhãn luôn nổi lên trên cùng
    {
      selector: 'edge.edge-hovered',
      style: {
        'z-index': 60,
        'text-background-opacity': 1,
        'text-border-width': 1.5,
      },
    },
  ];
}

/**
 * Lớp điều khiển hiển thị, bố cục, zoom/pan và tô sáng trên Cytoscape.js.
 */
export class GraphView {
  /**
   * @param {{
   *   container: HTMLElement,
   *   overlayEl: HTMLElement,
   *   onSelectNode?: (accountId: string) => void,
   *   onSelectEdge?: (from: string, to: string) => void,
   *   onClearSelection?: () => void,
   * }} options
   */
  constructor({ container, overlayEl, onSelectNode, onSelectEdge, onClearSelection }) {
    this.container = container;
    this.overlayEl = overlayEl;
    this.onSelectNode = onSelectNode;
    this.onSelectEdge = onSelectEdge;
    this.onClearSelection = onClearSelection;

    this.cy = null;
    this.available = typeof window !== 'undefined' && typeof window.cytoscape === 'function';
    this.resizeTimer = null;

    if (!this.available) {
      this.#showOverlay(
        'Không tải được thư viện Cytoscape.js',
        'Vui lòng kiểm tra kết nối mạng (CDN jsDelivr). Toàn bộ chức năng bảng thống kê, lọc ATM và kiểm tra dữ liệu vẫn hoạt động bình thường.',
      );
      return;
    }

    this.cy = window.cytoscape({
      container: this.container,
      elements: [],
      style: createCytoscapeStyles(),
      minZoom: 0.25,
      maxZoom: 3.0,
      wheelSensitivity: 0.22,
      boxSelectionEnabled: false,
      autounselectify: true,
    });

    this.cy.on('tap', 'node', (event) => {
      const id = event.target.id();
      if (id && this.onSelectNode) {
        this.onSelectNode(id);
      }
    });

    this.cy.on('tap', 'edge', (event) => {
      const source = event.target.data('source');
      const target = event.target.data('target');
      if (source && target && this.onSelectEdge) {
        this.onSelectEdge(source, target);
      }
    });

    this.cy.on('tap', (event) => {
      if (event.target === this.cy && this.onClearSelection) {
        this.onClearSelection();
      }
    });

    // Nổi nhãn cạnh lên trên cùng khi di chuột qua để đọc rõ mọi trọng số
    this.cy.on('mouseover', 'edge', (event) => {
      event.target.addClass('edge-hovered');
    });
    this.cy.on('mouseout', 'edge', (event) => {
      event.target.removeClass('edge-hovered');
    });

    // Tự động tách lại nhãn cạnh sau khi người dùng kéo thả node
    this.cy.on('dragfree', 'node', () => {
      this.#resolveLabelOverlaps();
    });

    this.lastWidth = this.container.clientWidth;
    this.lastHeight = this.container.clientHeight;
    this.handleResize = () => {
      if (!this.cy) return;
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => {
        if (!this.cy) return;
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        const changedSignificantly = Math.abs(w - this.lastWidth) > 40 || Math.abs(h - this.lastHeight) > 40;
        this.lastWidth = w;
        this.lastHeight = h;
        this.cy.resize();
        if (changedSignificantly && this.cy.elements().length > 0) {
          this.cy.fit(undefined, 42);
        }
      }, 140);
    };

    window.addEventListener('resize', this.handleResize);
  }

  #showOverlay(title, description) {
    this.overlayEl.replaceChildren();
    const strong = document.createElement('strong');
    strong.textContent = title;
    const desc = document.createElement('span');
    desc.textContent = description;
    this.overlayEl.append(strong, desc);
    this.overlayEl.classList.remove('hidden');
  }

  #hideOverlay() {
    this.overlayEl.classList.add('hidden');
  }

  renderGraph(graph, layoutName = 'cose') {
    if (!this.available || !this.cy) {
      return;
    }

    const { nodes, edges } = buildCytoscapeElements(graph);
    this.cy.elements().remove();

    if (nodes.length === 0) {
      this.#showOverlay(
        'Chưa có giao dịch hợp lệ để vẽ đồ thị',
        'Hãy chọn một bộ dữ liệu mẫu, dán văn bản đúng định dạng hoặc thêm giao dịch qua biểu mẫu ở cột bên trái.',
      );
      return;
    }

    this.#hideOverlay();
    this.cy.add([...nodes, ...edges]);
    this.runLayout(layoutName);
  }

  runLayout(layoutName = 'cose') {
    if (!this.available || !this.cy || this.cy.elements().length === 0) {
      return;
    }

    const baseOpts = LAYOUT_OPTIONS[layoutName] ?? LAYOUT_OPTIONS.cose;
    const opts = { ...baseOpts };

    // Tự chuyển sang lưới cho đồ thị rất nhỏ để breadthfirst không xếp chồng khó nhìn
    if (layoutName === 'breadthfirst' && this.cy.nodes().length <= 2) {
      opts.name = 'grid';
    }

    const layout = this.cy.layout(opts);
    layout.run();
    this.#resolveLabelOverlaps();
    this.cy.resize();
    this.cy.fit(undefined, 48);
  }

  #resolveLabelOverlaps() {
    if (!this.available || !this.cy || this.cy.edges().length === 0) {
      return;
    }

    const nodesPos = [];
    this.cy.nodes().forEach((node) => {
      const pos = node.position();
      const size = Number(node.data('size')) || MIN_NODE_SIZE;
      nodesPos.push({
        id: node.id(),
        x: pos.x,
        y: pos.y,
        radius: size / 2,
      });
    });

    const edgesMeta = [];
    this.cy.edges().forEach((edge) => {
      edgesMeta.push({
        id: edge.id(),
        source: edge.data('source'),
        target: edge.data('target'),
        label: String(edge.data('label') ?? ''),
        midpoint: edge.midpoint(),
      });
    });

    const offsets = computeEdgeLabelOffsets(nodesPos, edgesMeta);
    this.cy.batch(() => {
      this.cy.edges().forEach((edge) => {
        const off = offsets.get(edge.id()) ?? { dx: 0, dy: 0 };
        edge.data('labelOffsetX', off.dx);
        edge.data('labelOffsetY', off.dy);
      });
    });
  }

  #restoreDefaultEdgeLabels() {
    let changed = false;
    this.cy.edges().forEach((edge) => {
      const defaultLabel = edge.data('defaultLabel');
      if (defaultLabel !== undefined && edge.data('label') !== defaultLabel) {
        edge.data('label', defaultLabel);
        changed = true;
      }
    });
    return changed;
  }

  applyHighlight(highlight) {
    if (!this.available || !this.cy) {
      return;
    }

    let labelsChanged = false;
    this.cy.batch(() => {
      this.cy.elements().removeClass(ALL_VISUAL_CLASSES);
      labelsChanged = this.#restoreDefaultEdgeLabels();
      if (!highlight || !highlight.active) {
        return;
      }

      this.cy.nodes().forEach((node) => {
        const id = node.id();
        if (id === highlight.selectedNode) {
          node.addClass('node-selected');
        } else if (highlight.atmNodes.has(id)) {
          node.addClass('node-atm-match');
        } else if (highlight.matchedNodes.has(id)) {
          node.addClass('node-neighbor');
        } else {
          node.addClass('dimmed');
        }
      });

      this.cy.edges().forEach((edge) => {
        const id = edge.id();
        let matched = false;

        if (id === highlight.selectedEdgeId) {
          edge.addClass('edge-selected');
          matched = true;
        }
        if (highlight.outgoingEdges.has(id)) {
          edge.addClass('edge-outgoing');
          matched = true;
        }
        if (highlight.incomingEdges.has(id)) {
          edge.addClass('edge-incoming');
          matched = true;
        }
        if (highlight.atmEdges.has(id)) {
          edge.addClass('edge-atm-match');
          matched = true;
        }

        if (!matched) {
          edge.addClass('dimmed');
        }
      });
    });

    if (labelsChanged) {
      this.#resolveLabelOverlaps();
    }
  }

  /**
   * Áp dụng trạng thái tô sáng từng bước và nhãn động cho Chức năng 2 (DFS) hoặc Chức năng 3 (Max-Flow).
   *
   * @param {object | null} visual
   */
  applyAlgorithmVisual(visual) {
    if (!this.available || !this.cy) {
      return;
    }

    let labelsChanged = false;

    this.cy.batch(() => {
      this.cy.elements().removeClass(ALL_VISUAL_CLASSES);

      if (!visual || !visual.active) {
        labelsChanged = this.#restoreDefaultEdgeLabels();
        return;
      }

      if (visual.edgeLabels instanceof Map && visual.edgeLabels.size > 0) {
        this.cy.edges().forEach((edge) => {
          const customLabel = visual.edgeLabels.get(edge.id());
          if (customLabel !== undefined) {
            if (edge.data('label') !== customLabel) {
              edge.data('label', customLabel);
              labelsChanged = true;
            }
          } else {
            const defaultLabel = edge.data('defaultLabel');
            if (defaultLabel !== undefined && edge.data('label') !== defaultLabel) {
              edge.data('label', defaultLabel);
              labelsChanged = true;
            }
          }
        });
      } else {
        labelsChanged = this.#restoreDefaultEdgeLabels();
      }

      if (visual.mode === 'cycles') {
        this.cy.nodes().forEach((node) => {
          const id = node.id();
          if (visual.cycleNodes?.has(id)) {
            node.addClass('algo-cycle');
          } else if (id === visual.currentNode) {
            node.addClass('algo-current');
          } else if (id === visual.startNode) {
            node.addClass('algo-start');
          } else if (visual.pathNodes?.has(id)) {
            node.addClass('algo-path');
          } else {
            node.addClass('dimmed');
          }
        });

        this.cy.edges().forEach((edge) => {
          const id = edge.id();
          if (visual.cycleEdges?.has(id)) {
            edge.addClass('algo-cycle');
          } else if (id === visual.prunedEdgeId) {
            edge.addClass('algo-pruned');
          } else if (id === visual.backtrackEdgeId) {
            edge.addClass('algo-backtrack');
          } else if (id === visual.activeEdgeId) {
            edge.addClass('algo-active');
          } else if (visual.pathEdges?.has(id)) {
            edge.addClass('algo-path');
          } else {
            edge.addClass('dimmed');
          }
        });
        return;
      }

      if (visual.mode === 'maxflow') {
        const hasPathHighlight =
          (visual.forwardPathEdges?.size ?? 0) > 0 || (visual.reversePathEdges?.size ?? 0) > 0;
        const hasMinCut = (visual.minCutEdges?.size ?? 0) > 0;

        this.cy.nodes().forEach((node) => {
          const id = node.id();
          if (id === visual.sourceNode) {
            node.addClass('flow-source');
          } else if (id === visual.sinkNode) {
            node.addClass('flow-sink');
          } else if (visual.pathNodes?.has(id)) {
            node.addClass('flow-path-node');
          } else if (visual.reachableNodes?.has(id)) {
            node.addClass('flow-reachable');
          } else if (visual.unreachableNodes?.has(id)) {
            node.addClass('flow-unreachable');
          }
        });

        this.cy.edges().forEach((edge) => {
          const id = edge.id();
          let highlighted = false;

          if (visual.minCutEdges?.has(id)) {
            edge.addClass('flow-mincut');
            highlighted = true;
          } else if (visual.reversePathEdges?.has(id)) {
            edge.addClass('flow-augment-rev');
            highlighted = true;
          } else if (visual.forwardPathEdges?.has(id)) {
            edge.addClass('flow-augment-fwd');
            highlighted = true;
          } else if (visual.saturatedEdges?.has(id)) {
            edge.addClass('flow-saturated');
            highlighted = true;
          } else if (visual.partialFlowEdges?.has(id)) {
            edge.addClass('flow-partial');
            highlighted = true;
          }

          if (!highlighted && (hasPathHighlight || hasMinCut)) {
            edge.addClass('dimmed');
          }
        });
      }
    });

    if (labelsChanged) {
      this.#resolveLabelOverlaps();
    }
  }

  zoomBy(factor) {
    if (!this.available || !this.cy) return;
    const nextZoom = Math.min(this.cy.maxZoom(), Math.max(this.cy.minZoom(), this.cy.zoom() * factor));
    this.cy.zoom({
      level: nextZoom,
      renderedPosition: {
        x: this.container.clientWidth / 2,
        y: this.container.clientHeight / 2,
      },
    });
  }

  fit() {
    if (!this.available || !this.cy || this.cy.elements().length === 0) return;
    this.cy.resize();
    this.cy.fit(undefined, 44);
  }

  focusNode(accountId) {
    if (!this.available || !this.cy || !accountId) return;
    const node = this.cy.getElementById(accountId);
    if (node && node.length > 0) {
      this.cy.center(node);
    }
  }

  destroy() {
    if (this.handleResize) {
      window.removeEventListener('resize', this.handleResize);
    }
    clearTimeout(this.resizeTimer);
    if (this.cy) {
      this.cy.destroy();
      this.cy = null;
    }
  }
}
