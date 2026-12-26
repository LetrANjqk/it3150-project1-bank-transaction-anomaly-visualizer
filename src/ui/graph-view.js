import { buildCytoscapeElements } from './graph-adapter.js';

const LAYOUT_OPTIONS = {
  cose: {
    name: 'cose',
    animate: false,
    padding: 48,
    nodeRepulsion: () => 12000,
    idealEdgeLength: () => 150,
    edgeElasticity: () => 120,
    gravity: 0.25,
    numIter: 600,
  },
  circle: {
    name: 'circle',
    animate: false,
    padding: 48,
  },
  breadthfirst: {
    name: 'breadthfirst',
    directed: true,
    animate: false,
    padding: 48,
    spacingFactor: 1.35,
  },
  grid: {
    name: 'grid',
    animate: false,
    padding: 48,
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
        'font-size': 11,
        'font-weight': 600,
        'text-valign': 'center',
        'text-halign': 'center',
        'text-wrap': 'ellipsis',
        'text-max-width': '84px',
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
        'control-point-step-size': 46,
        'line-color': '#64748b',
        'target-arrow-color': '#94a3b8',
        'target-arrow-shape': 'triangle',
        'arrow-scale': 1.05,
        color: '#e2e8f0',
        'font-family': 'Fira Code, ui-monospace, monospace',
        'font-size': 10,
        'font-weight': 500,
        'text-background-color': '#020617',
        'text-background-opacity': 0.9,
        'text-background-padding': '3px',
        'text-background-shape': 'roundrectangle',
        'text-border-color': '#334155',
        'text-border-width': 1,
        'text-border-opacity': 0.85,
        'text-rotation': 'autorotate',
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
  ];
}

/**
 * Controller encapsulating Cytoscape.js rendering, layout, zoom/pan, and highlighting.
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

    // Use circle automatically for tiny graphs so breadthfirst doesn't stack awkwardly
    if (layoutName === 'breadthfirst' && this.cy.nodes().length <= 2) {
      opts.name = 'grid';
    }

    const layout = this.cy.layout(opts);
    layout.run();
    this.cy.resize();
    this.cy.fit(undefined, 44);
  }

  applyHighlight(highlight) {
    if (!this.available || !this.cy) {
      return;
    }

    const allClasses = [
      'dimmed',
      'node-selected',
      'node-neighbor',
      'node-atm-match',
      'edge-outgoing',
      'edge-incoming',
      'edge-atm-match',
      'edge-selected',
    ];

    this.cy.batch(() => {
      this.cy.elements().removeClass(allClasses.join(' '));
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
