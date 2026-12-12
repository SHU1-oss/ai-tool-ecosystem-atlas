/*
 * 《国产 AI 工具生态与计算机学科发展图谱》交互逻辑
 * 原生 JavaScript + SVG，无第三方依赖。
 */
(function () {
  "use strict";

  const DATA = window.APP_DATA;
  const NS = "http://www.w3.org/2000/svg";
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const nodeMap = new Map(DATA.nodes.map(n => [n.id, n]));
  const toolMap = new Map(DATA.tools.map(t => [t.id, t]));
  const discMap = new Map(DATA.nodes.filter(n => n.layer === "discipline").map(n => [n.id, n]));
  const layerMap = new Map(DATA.layers.map(l => [l.id, l]));
  const layerOrder = DATA.layers.map(l => l.id);

  const state = {
    layerFilter: "all",
    query: "",
    selectedNode: null,
    selectedTool: "t_tongyi",
    selectedDisc: null,
    selectedCell: null
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const escapeHTML = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function layerColor(id) {
    return (layerMap.get(id) || { color: "#35E0C8" }).color;
  }

  function splitName(name) {
    return escapeHTML(name);
  }

  /* ============================================================
     一、首屏轨道
     ============================================================ */

  function initHeroOrbit() {
    const svg = $("#heroOrbit");
    if (!svg) return;
    const cx = 310, cy = 310;
    const radii = { compute: 88, model: 142, platform: 196, tool: 248, discipline: 294 };
    const counts = {};
    DATA.nodes.forEach(n => { counts[n.layer] = (counts[n.layer] || 0) + 1; });

    let out = `
      <defs>
        <filter id="orbitGlow" x="-200%" y="-200%" width="400%" height="400%">
          <feGaussianBlur stdDeviation="2.2" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>`;

    // 外圈刻度
    for (let i = 0; i < 72; i++) {
      const a = (i * 5) * Math.PI / 180;
      const r1 = 306, r2 = i % 6 === 0 ? 314 : 310;
      out += `<line x1="${cx + r1 * Math.cos(a)}" y1="${cy + r1 * Math.sin(a)}"
        x2="${cx + r2 * Math.cos(a)}" y2="${cy + r2 * Math.sin(a)}"
        stroke="rgba(255,255,255,0.13)" stroke-width="1"/>`;
    }

    DATA.layers.forEach((layer, li) => {
      const r = radii[layer.id];
      const n = counts[layer.id] || 0;
      const dur = [120, 100, 84, 68, 52][li];
      const dir = li % 2 === 0 ? "normal" : "reverse";

      out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
        stroke="${layer.color}" stroke-opacity="0.16" stroke-width="1"/>`;
      out += `<g class="orbit-ring" style="animation-duration:${dur}s;animation-direction:${dir}">`;

      // 一段高亮弧，增加方向感
      const arcLen = 34 + li * 4;
      out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
        stroke="${layer.color}" stroke-opacity="0.42" stroke-width="1.4"
        stroke-dasharray="${arcLen} ${2 * Math.PI * r - arcLen}"
        transform="rotate(${-90 + li * 26} ${cx} ${cy})"/>`;

      for (let i = 0; i < n; i++) {
        const a = (-90 + (360 / n) * i + li * 7) * Math.PI / 180;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        const big = layer.id === "tool";
        out += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${big ? 4 : 2.6}"
          fill="${layer.color}" opacity="${big ? 0.95 : 0.72}" filter="url(#orbitGlow)"/>`;
        out += `<line x1="${x.toFixed(2)}" y1="${y.toFixed(2)}"
          x2="${(cx + (r - 9) * Math.cos(a)).toFixed(2)}" y2="${(cy + (r - 9) * Math.sin(a)).toFixed(2)}"
          stroke="${layer.color}" stroke-opacity="0.25" stroke-width="1"/>`;
      }
      out += `</g>`;
    });

    svg.innerHTML = out;
  }

  /* ============================================================
     二、生态全景图
     ============================================================ */

  const ECO = {
    W: 1400, H: 780, X0: 120, X1: 1372,
    y: { compute: 110, model: 250, platform: 390, tool: 530, discipline: 690 },
    w: { compute: 220, model: 92, platform: 150, tool: 112, discipline: 136 },
    gap: { compute: 20, model: 8, platform: 12, tool: 9, discipline: 10 },
    h: 42
  };

  function layoutNodes() {
    const byLayer = {};
    layerOrder.forEach(id => { byLayer[id] = []; });
    DATA.nodes.forEach(n => byLayer[n.layer].push(n));

    layerOrder.forEach(layerId => {
      const list = byLayer[layerId];
      const cfg = { y: ECO.y[layerId], w: ECO.w[layerId], gap: ECO.gap[layerId] };
      const total = list.length * cfg.w + (list.length - 1) * cfg.gap;
      const start = ECO.X0 + (ECO.X1 - ECO.X0 - total) / 2;
      list.forEach((n, i) => {
        n._x = start + i * (cfg.w + cfg.gap) + cfg.w / 2;
        n._y = cfg.y;
        n._w = cfg.w;
      });
    });
  }

  function initEcosystem() {
    layoutNodes();
    renderEcoChart();
    renderLayerFilters();
    bindEcoEvents();

    $("#ecoCount").textContent = `${DATA.nodes.length} 个节点 · ${DATA.links.length} 条关联`;
    const stats = $$(".mini-stats b");
    if (stats.length === 3) {
      stats[0].textContent = DATA.nodes.length;
      stats[1].textContent = DATA.links.length;
      stats[2].textContent = DATA.layers.length;
    }
  }

  function renderEcoChart() {
    const svg = $("#ecoChart");
    if (!svg) return;
    let out = `
      <defs>
        <linearGradient id="ecoFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
          <stop offset="50%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
      </defs>`;

    // 层带与左侧标签
    DATA.layers.forEach((layer, i) => {
      const y = ECO.y[layer.id];
      out += `<g class="layer-band" data-layer="${layer.id}">
        <rect class="band-fill" x="8" y="${y - 48}" width="1384" height="98" rx="12"
          fill="${layer.color}" fill-opacity="${i % 2 === 0 ? 0.022 : 0.038}"/>
        <line class="band-line" x1="8" y1="${y - 48}" x2="1392" y2="${y - 48}"/>
        <line class="band-line" x1="8" y1="${y + 50}" x2="1392" y2="${y + 50}"/>
        <text class="layer-index" x="24" y="${y - 26}">${layer.index}</text>
        <text class="layer-name" x="24" y="${y - 6}">${layer.name}</text>
        <text class="layer-en" x="24" y="${y + 14}">${layer.en}</text>
      </g>`;
    });

    // 连线
    out += `<g class="eco-links">`;
    DATA.links.forEach((l, idx) => {
      if (l.kind === "discipline" && (l.value || 0) < 4) return;
      const s = nodeMap.get(l.source), t = nodeMap.get(l.target);
      if (!s || !t) return;
      const sy = s._y + ECO.h / 2, ty = t._y - ECO.h / 2;
      const color = l.kind === "discipline" ? layerColor("discipline") : layerColor(s.layer);
      const width = l.kind === "discipline" ? 0.9 + (l.value || 3) * 0.28 : 1.35;
      const op = l.kind === "discipline" ? 0.26 + (l.value || 3) * 0.035 : 0.52;
      const mid = (sy + ty) / 2;
      out += `<path class="eco-link" data-idx="${idx}" data-source="${l.source}" data-target="${l.target}"
        d="M${s._x} ${sy} C${s._x} ${mid}, ${t._x} ${mid}, ${t._x} ${ty}"
        stroke="${color}" stroke-opacity="${op}" stroke-width="${width}"/>`;
    });
    out += `</g>`;

    // 节点
    out += `<g class="eco-nodes">`;
    DATA.nodes.forEach(n => {
      const color = layerColor(n.layer);
      const w = n._w;
      const x = n._x - w / 2, y = n._y - ECO.h / 2;
      const isTool = n.layer === "tool";
      const isDisc = n.layer === "discipline";
      const sub = isDisc ? "CS 学科" : n.org;
      out += `<g class="eco-node ${isTool ? "is-tool" : ""} ${isDisc ? "is-discipline" : ""}"
        data-id="${n.id}" tabindex="0" role="button"
        aria-label="${escapeHTML(n.name)}，${escapeHTML(n.org)}，点击查看详情"
        style="--c:${color}">
        <rect class="node-bg" x="${x}" y="${y}" width="${w}" height="${ECO.h}" rx="9"/>
        <circle class="node-dot" cx="${x + 9}" cy="${n._y}" r="2.2"/>
        <text class="node-name" x="${n._x}" y="${n._y - 1}" text-anchor="middle">${splitName(n.name)}</text>
        <text class="node-sub" x="${n._x}" y="${n._y + 12}" text-anchor="middle">${escapeHTML(sub)}</text>
      </g>`;
    });
    out += `</g>`;

    svg.innerHTML = out;
  }

  function renderLayerFilters() {
    const box = $("#layerFilters");
    if (!box) return;
    let html = `<button class="chip active" data-layer="all" style="--c:#E9EFFA">
      <i></i>全部层级</button>`;
    DATA.layers.forEach(l => {
      html += `<button class="chip" data-layer="${l.id}" style="--c:${l.color}">
        <i></i>${l.name}</button>`;
    });
    box.innerHTML = html;
    box.addEventListener("click", e => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state.layerFilter = btn.dataset.layer;
      $$(".chip", box).forEach(c => c.classList.toggle("active", c === btn));
      applyEcoFilter();
    });
  }

  function bindEcoEvents() {
    const svg = $("#ecoChart");
    if (!svg) return;

    svg.addEventListener("click", e => {
      const g = e.target.closest(".eco-node");
      if (!g) return;
      selectNode(g.dataset.id);
    });

    svg.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const g = e.target.closest(".eco-node");
      if (!g) return;
      e.preventDefault();
      selectNode(g.dataset.id);
    });

    svg.addEventListener("mousemove", e => {
      const g = e.target.closest(".eco-node");
      if (!g) {
        hideTooltip();
        return;
      }
      const n = nodeMap.get(g.dataset.id);
      if (!n) return;
      const l = layerMap.get(n.layer);
      showTooltip(e.clientX, e.clientY,
        `<b>${escapeHTML(n.name)}</b><span class="tt-sub">${escapeHTML(l.name)} · ${escapeHTML(n.org)}</span>`);
    });

    svg.addEventListener("mouseleave", hideTooltip);

    const search = $("#ecoSearch");
    if (search) {
      search.addEventListener("input", () => {
        state.query = search.value.trim().toLowerCase();
        applyEcoFilter();
      });
    }

    document.addEventListener("keydown", e => {
      if (e.key === "/" && document.activeElement !== search &&
          !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
        e.preventDefault();
        if (search) search.focus();
      }
      if (e.key === "Escape" && document.activeElement === search) {
        search.value = "";
        state.query = "";
        applyEcoFilter();
        search.blur();
      }
    });
  }

  function nodeMatches(n, q) {
    if (!q) return true;
    const hay = [n.name, n.en, n.org, n.desc, (n.tags || []).join(" "), n.layer]
      .join(" ").toLowerCase();
    return hay.includes(q);
  }

  function applyEcoFilter() {
    const nodes = $$(".eco-node");
    const q = state.query;

    // 预览选中节点的关联链，不作为过滤条件
    const focusId = state.selectedNode;
    const related = new Set();
    if (focusId) {
      related.add(focusId);
      // 以选中节点为中心做两跳扩散；学科作为终点，不再向外扩散
      let frontier = [focusId];
      for (let depth = 0; depth < 2; depth++) {
        const next = [];
        DATA.links.forEach(l => {
          const s = nodeMap.get(l.source);
          const t = nodeMap.get(l.target);
          if (!s || !t) return;
          if (frontier.includes(l.source) && s.layer !== "discipline" && !related.has(l.target)) {
            related.add(l.target);
            next.push(l.target);
          }
          if (frontier.includes(l.target) && t.layer !== "discipline" && !related.has(l.source)) {
            related.add(l.source);
            next.push(l.source);
          }
        });
        frontier = next;
      }
    }

    let visible = 0;
    nodes.forEach(g => {
      const n = nodeMap.get(g.dataset.id);
      const layerOK = state.layerFilter === "all" || n.layer === state.layerFilter;
      const queryOK = nodeMatches(n, q);
      const show = layerOK && queryOK;
      g.classList.toggle("is-hidden", !show);
      g.classList.toggle("is-dim", show && !!focusId && !related.has(n.id));
      g.classList.toggle("is-active", n.id === focusId);
      if (show) visible++;
    });

    $$(".eco-link").forEach(p => {
      const s = nodeMap.get(p.dataset.source);
      const t = nodeMap.get(p.dataset.target);
      if (!s || !t) return;
      const layerVisible = state.layerFilter === "all" ||
        s.layer === state.layerFilter || t.layer === state.layerFilter;
      const queryVisible = nodeMatches(s, q) || nodeMatches(t, q);
      const show = layerVisible && queryVisible;
      p.style.display = show ? "" : "none";
      if (show && focusId) {
        const rel = related.has(p.dataset.source) && related.has(p.dataset.target);
        p.setAttribute("stroke-opacity", rel ? 0.9 : 0.035);
        p.setAttribute("stroke-width", rel ? 2.1 : 1);
      } else if (show) {
        const l = DATA.links[Number(p.dataset.idx)];
        const base = l && l.kind === "discipline"
          ? 0.26 + (l.value || 3) * 0.035
          : 0.52;
        p.setAttribute("stroke-opacity", base);
        p.setAttribute("stroke-width", l && l.kind === "discipline" ? 0.9 + (l.value || 3) * 0.28 : 1.35);
      }
    });

    const count = $("#ecoCount");
    if (count) {
      count.textContent = q || state.layerFilter !== "all"
        ? `显示 ${visible} / ${DATA.nodes.length} 个节点`
        : `${DATA.nodes.length} 个节点 · ${DATA.links.length} 条关联`;
    }
  }

  function selectNode(id) {
    const n = nodeMap.get(id);
    if (!n) return;
    state.selectedNode = id;
    applyEcoFilter();
    renderDetail(n);
    if (n.layer === "tool" && toolMap.has(id)) {
      state.selectedTool = id;
      syncToolSelection();
      const tool = toolMap.get(id);
      if (tool) {
        renderRadar(tool);
        renderToolInfo(tool);
        highlightMatrixRow(id);
      }
    }
    if (n.layer === "discipline") {
      state.selectedDisc = id;
      renderDiscDetail(id);
    }
    const panel = $("#ecoDetail");
    if (panel) panel.classList.add("open");
  }

  function clearNodeSelection() {
    state.selectedNode = null;
    applyEcoFilter();
    const panel = $("#ecoDetail");
    if (panel) panel.classList.remove("open");
  }

  function renderDetail(n) {
    const box = $("#ecoDetail");
    if (!box) return;
    const l = layerMap.get(n.layer);
    const rel = [];
    DATA.links.forEach(link => {
      if (link.source === n.id) rel.push({ id: link.target, dir: "下游", value: link.value });
      if (link.target === n.id) rel.push({ id: link.source, dir: "上游", value: link.value });
    });
    const seen = new Set();
    const relHTML = rel.filter(r => {
      if (seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    }).map(r => {
      const other = nodeMap.get(r.id);
      if (!other) return "";
      const c = layerColor(other.layer);
      return `<button class="rel-item" data-rel="${other.id}" style="--rc:${c}">
        <span class="ri-dot"></span>
        <span class="ri-name">${escapeHTML(other.name)}</span>
        <span class="ri-meta">${r.dir}${r.value ? " · " + r.value : ""}</span>
      </button>`;
    }).join("");

    const isTool = n.layer === "tool" && toolMap.has(n.id);
    const isDisc = n.layer === "discipline";

    box.innerHTML = `
      <button class="detail-close" type="button" data-detail-close aria-label="关闭详情">×</button>
      <div class="detail-head" style="--c:${l.color}">
        <span class="detail-layer">${l.index} · ${l.name}</span>
        <h3>${escapeHTML(n.name)}</h3>
        <span class="en">${escapeHTML(n.en)}</span>
      </div>
      <div class="detail-org" style="--c:${l.color}">
        <span class="dot"></span>${escapeHTML(n.org)}
        <span class="yr">${escapeHTML(n.year || "")}</span>
      </div>
      <p class="detail-desc">${escapeHTML(n.desc)}</p>
      <div class="tag-row">${(n.tags || []).map(t => `<span class="tag">${escapeHTML(t)}</span>`).join("")}</div>
      ${relHTML ? `<div class="rel-title">关联路径</div><div class="rel-list">${relHTML}</div>` : ""}
      ${isTool ? `<button class="detail-jump" data-jump-tool="${n.id}">
        <span>在工具矩阵中查看能力雷达</span><span>→</span></button>` : ""}
      ${isDisc ? `<button class="detail-jump" data-jump-disc="${n.id}">
        <span>查看学科关联矩阵</span><span>→</span></button>` : ""}
    `;

    box.querySelectorAll(".rel-item").forEach(b => {
      b.addEventListener("click", () => selectNode(b.dataset.rel));
    });
    const closeBtn = box.querySelector("[data-detail-close]");
    if (closeBtn) closeBtn.addEventListener("click", clearNodeSelection);
    const jumpTool = box.querySelector("[data-jump-tool]");
    if (jumpTool) {
      jumpTool.addEventListener("click", () => {
        selectTool(jumpTool.dataset.jumpTool);
        $("#tools").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    const jumpDisc = box.querySelector("[data-jump-disc]");
    if (jumpDisc) {
      jumpDisc.addEventListener("click", () => {
        renderDiscDetail(jumpDisc.dataset.jumpDisc);
        $("#disciplines").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  /* ============================================================
     三、工具矩阵与雷达
     ============================================================ */

  function initTools() {
    renderToolCards();
    selectTool(state.selectedTool);
  }

  function renderToolCards() {
    const grid = $("#toolGrid");
    if (!grid) return;
    grid.innerHTML = DATA.tools.map(t => {
      const bars = DATA.dimensions.map(d => `
        <span class="tc-bar" title="${d.name}：${t.scores[d.id]}/5">
          <i style="--v:${t.scores[d.id]};--o:${(0.3 + t.scores[d.id] * 0.13).toFixed(2)}"></i>
          <em>${d.short}</em>
        </span>`).join("");
      return `<button class="tool-card" data-tool="${t.id}" type="button"
        aria-label="${escapeHTML(t.name)}，查看能力详情">
        <span class="tc-top">
          <span class="tc-no">${t.no}</span>
          <span class="tc-type">${escapeHTML(t.type)}</span>
        </span>
        <span class="tc-name">${escapeHTML(t.name)}</span>
        <span class="tc-org">${escapeHTML(t.org)}</span>
        <span class="tc-intro">${escapeHTML(t.intro)}</span>
        <span class="tc-bars">${bars}</span>
      </button>`;
    }).join("");

    grid.addEventListener("click", e => {
      const card = e.target.closest(".tool-card");
      if (!card) return;
      selectTool(card.dataset.tool);
    });
  }

  function selectTool(id) {
    const t = toolMap.get(id);
    if (!t) return;
    state.selectedTool = id;
    syncToolSelection();
    renderRadar(t);
    renderToolInfo(t);
    highlightMatrixRow(id);
  }

  function syncToolSelection() {
    $$(".tool-card").forEach(c => {
      c.classList.toggle("active", c.dataset.tool === state.selectedTool);
      c.setAttribute("aria-pressed", c.dataset.tool === state.selectedTool ? "true" : "false");
    });
  }

  function renderRadar(tool) {
    const svg = $("#radarChart");
    if (!svg) return;
    const cx = 260, cy = 212, R = 148;
    const dims = DATA.dimensions;
    const angle = i => (-90 + i * 60) * Math.PI / 180;

    let out = `<defs>
      <radialGradient id="radarFill" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#35E0C8" stop-opacity="0.45"/>
        <stop offset="70%" stop-color="#57C7FF" stop-opacity="0.20"/>
        <stop offset="100%" stop-color="#7C8CFF" stop-opacity="0.10"/>
      </radialGradient>
    </defs>`;

    // 网格
    for (let ring = 5; ring >= 1; ring--) {
      const r = R * ring / 5;
      const pts = dims.map((_, i) => {
        const a = angle(i);
        return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
      }).join(" ");
      out += `<polygon class="radar-grid" points="${pts}"/>`;
    }
    dims.forEach((_, i) => {
      const a = angle(i);
      out += `<line class="radar-spoke" x1="${cx}" y1="${cy}"
        x2="${(cx + R * Math.cos(a)).toFixed(1)}" y2="${(cy + R * Math.sin(a)).toFixed(1)}"/>`;
    });
    // 刻度
    for (let ring = 1; ring <= 5; ring++) {
      out += `<text class="radar-ring-label" x="${cx + 4}" y="${cy - R * ring / 5 + 3}">${ring}</text>`;
    }

    // 数据面
    const points = dims.map((d, i) => {
      const a = angle(i);
      const r = R * tool.scores[d.id] / 5;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), a, v: tool.scores[d.id] };
    });
    out += `<polygon class="radar-shape" points="${points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}"/>`;
    points.forEach(p => {
      out += `<circle class="radar-point" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2"/>`;
      const lx = cx + (R * p.v / 5 + 16) * Math.cos(p.a);
      const ly = cy + (R * p.v / 5 + 16) * Math.sin(p.a);
      out += `<text class="radar-value" x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}"
        text-anchor="${Math.abs(Math.cos(p.a)) < 0.25 ? "middle" : (Math.cos(p.a) > 0 ? "start" : "end")}">${p.v}</text>`;
    });

    // 轴标签
    dims.forEach((d, i) => {
      const a = angle(i);
      const lx = cx + (R + 46) * Math.cos(a);
      const ly = cy + (R + 46) * Math.sin(a);
      const anchor = Math.abs(Math.cos(a)) < 0.25 ? "middle" : (Math.cos(a) > 0 ? "start" : "end");
      const dy = Math.sin(a) > 0.5 ? 10 : (Math.sin(a) < -0.5 ? -4 : 3);
      out += `<text class="radar-label" x="${lx.toFixed(1)}" y="${(ly + dy).toFixed(1)}"
        text-anchor="${anchor}">${d.name}</text>`;
    });

    svg.innerHTML = out;
  }

  function renderToolInfo(tool) {
    const box = $("#toolInfo");
    if (!box) return;
    const scores = DATA.dimensions.map(d => `
      <div class="score-item">
        <div class="score-top"><span>${d.name}</span><b>${tool.scores[d.id]}</b></div>
        <div class="score-track"><i style="width:${tool.scores[d.id] / 5 * 100}%"></i></div>
      </div>`).join("");

    const rel = Object.entries(tool.rel)
      .filter(([, v]) => v >= 4)
      .sort((a, b) => b[1] - a[1])
      .map(([id, v]) => {
        const d = discMap.get(id);
        return d ? `<button class="rel-chip" data-disc-jump="${id}">${d.name}<b>${v}</b></button>` : "";
      }).join("");

    box.innerHTML = `
      <div class="eyebrow-sm"><b>TOOL ${tool.no}</b> / 10 · ${escapeHTML(tool.type)}</div>
      <h3>${escapeHTML(tool.name)}</h3>
      <div class="org-line">
        <span>${escapeHTML(tool.org)}</span>
        <span class="type">${escapeHTML(tool.type)}</span>
      </div>
      <p class="intro">${escapeHTML(tool.intro)}</p>
      <div class="score-grid">${scores}</div>
      <div class="rel-title" style="margin-bottom:8px">高关联学科（≥4）</div>
      <div class="tool-rel">${rel || '<span class="rel-chip">暂无强关联</span>'}</div>
      <div class="tool-use">
        <span>典型用法</span>
        <p>${escapeHTML(tool.use)}</p>
      </div>
      <p class="tool-note">${escapeHTML(tool.note)}</p>
    `;

    box.querySelectorAll("[data-disc-jump]").forEach(b => {
      b.addEventListener("click", () => {
        renderDiscDetail(b.dataset.discJump);
        $("#disciplines").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  /* ============================================================
     四、学科矩阵
     ============================================================ */

  function initMatrix() {
    const box = $("#matrixScroll");
    if (!box) return;
    const discs = DATA.layers.find(l => l.id === "discipline") ?
      DATA.nodes.filter(n => n.layer === "discipline") : [];

    let html = `<div class="matrix">`;
    html += `<div class="m-corner"></div>`;
    discs.forEach(d => {
      html += `<div class="m-col" data-col="${d.id}">${escapeHTML(d.name)}</div>`;
    });

    DATA.tools.forEach(t => {
      html += `<div class="m-row" data-row-label="${t.id}">
        <span class="mr-no">${t.no}</span>${escapeHTML(t.name)}</div>`;
      discs.forEach(d => {
        const v = t.rel[d.id] || 0;
        const alpha = v === 0 ? 0 : 0.07 + (v / 5) * 0.62;
        html += `<button class="m-cell ${v === 0 ? "zero" : ""}"
          data-row="${t.id}" data-col="${d.id}" data-v="${v}"
          style="background:rgba(255,92,138,${alpha.toFixed(2)})"
          aria-label="${escapeHTML(t.name)}与${escapeHTML(d.name)}关联度 ${v}">${v === 0 ? "·" : v}</button>`;
      });
    });
    html += `</div>`;
    box.innerHTML = html;

    box.addEventListener("mouseover", e => {
      const cell = e.target.closest(".m-cell");
      if (!cell) return;
      const t = toolMap.get(cell.dataset.row);
      const d = discMap.get(cell.dataset.col);
      showTooltip(e.clientX, e.clientY,
        `<b>${escapeHTML(t.name)} × ${escapeHTML(d.name)}</b>
         <span class="tt-sub">关联度 ${cell.dataset.v} / 5 · 点击查看解释</span>`);
    });
    box.addEventListener("mousemove", e => {
      if (!e.target.closest(".m-cell")) return;
      moveTooltip(e.clientX, e.clientY);
    });
    box.addEventListener("mouseout", e => {
      if (!e.target.closest(".m-cell")) hideTooltip();
    });
    box.addEventListener("click", e => {
      const cell = e.target.closest(".m-cell");
      if (!cell) return;
      selectCell(cell.dataset.row, cell.dataset.col);
    });

    renderDiscOverview();
  }

  function selectCell(toolId, discId) {
    state.selectedCell = { toolId, discId };
    $$(".m-cell").forEach(c => c.classList.remove("selected"));
    const cell = document.querySelector(`.m-cell[data-row="${toolId}"][data-col="${discId}"]`);
    if (cell) cell.classList.add("selected");
    highlightMatrixRow(toolId, false);
    highlightMatrixCol(discId);
    renderCellDetail(toolId, discId);
  }

  function highlightMatrixRow(toolId, scroll) {
    $$(".m-cell").forEach(c => c.classList.remove("row-hot"));
    $$(".m-row").forEach(r => r.classList.remove("col-hot"));
    if (!toolId) return;
    $$(`.m-cell[data-row="${toolId}"]`).forEach(c => c.classList.add("row-hot"));
    const row = document.querySelector(`.m-row[data-row-label="${toolId}"]`);
    if (row) row.classList.add("col-hot");
  }

  function highlightMatrixCol(discId) {
    $$(".m-cell").forEach(c => c.classList.remove("col-hot"));
    $$(".m-col").forEach(c => c.classList.remove("col-hot"));
    state.selectedDisc = discId;
    $$(`.m-cell[data-col="${discId}"]`).forEach(c => c.classList.add("col-hot"));
    const col = document.querySelector(`.m-col[data-col="${discId}"]`);
    if (col) col.classList.add("col-hot");
  }

  function discAverage(discId) {
    const vals = DATA.tools.map(t => t.rel[discId] || 0);
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  function renderDiscOverview() {
    const box = $("#discDetail");
    if (!box) return;
    const list = DATA.nodes.filter(n => n.layer === "discipline")
      .map(d => ({ d, avg: discAverage(d.id) }))
      .sort((a, b) => b.avg - a.avg);

    box.innerHTML = `
      <div class="disc-title">DISCIPLINE OVERVIEW / 按平均关联度排序</div>
      ${list.map(x => {
        const pct = x.avg / 5 * 100;
        return `<button class="disc-overview-item" data-disc="${x.d.id}">
          <span class="do-name">${escapeHTML(x.d.name)}</span>
          <span class="do-bar"><i style="width:${pct.toFixed(1)}%"></i></span>
          <span class="do-val">${x.avg.toFixed(1)}</span>
        </button>`;
      }).join("")}
      <div class="dd-quote">
        平均关联度 = 10 款指定工具与该学科关联分的算术平均，仅用于观察结构，不代表学科重要性排序。
      </div>
    `;
    box.querySelectorAll("[data-disc]").forEach(b => {
      b.addEventListener("click", () => {
        highlightMatrixCol(b.dataset.disc);
        renderDiscDetail(b.dataset.disc);
      });
    });
  }

  const DISC_QUOTES = {
    ai: "工具的“智能”来自学科对学习、表征与推理的长期研究；工具越易用，越需要理解它的边界。",
    arch: "算力不是背景板：芯片架构、显存带宽与互联，决定模型能否被训练、被推理、被普及。",
    se: "代码生成把软件工程的注意力从“写”转向“验证”：需求、测试与架构判断变得更贵。",
    net: "分布式训练与推理调度，把网络从“连接”变成“算力的一部分”。",
    sec: "生成式 AI 把安全边界从系统扩展到内容、数据与模型行为。",
    data: "数据科学既为模型提供燃料，也为可视化提供方法：先问数据如何被采集，再问图如何被读。",
    hci: "当生成变得便宜，交互设计的价值转移到意图表达、结果校验与信任建立。",
    theory: "模型能力的经验曲线，最终需要算法、复杂度与统计学习理论给出解释。"
  };

  function renderDiscDetail(discId) {
    const d = discMap.get(discId);
    const box = $("#discDetail");
    if (!d || !box) return;
    const ranked = DATA.tools.map(t => ({ t, v: t.rel[discId] || 0 }))
      .sort((a, b) => b.v - a.v);
    const avg = discAverage(discId);
    const strong = ranked.filter(x => x.v >= 4).length;

    box.innerHTML = `
      <div class="disc-detail">
        <div class="disc-title">DISCIPLINE / ${escapeHTML(d.en)}</div>
        <h3>${escapeHTML(d.name)}</h3>
        <span class="en">${escapeHTML(d.en)}</span>
        <p class="dd-desc">${escapeHTML(d.desc)}</p>
        <div class="dd-stat">
          <b>${avg.toFixed(1)}</b>
          <span>平均关联度 / 5<br>${strong} 款工具达到强关联</span>
        </div>
        <div class="rel-title" style="margin-bottom:10px">关联工具 Top 5</div>
        <div class="dd-top">
          ${ranked.slice(0, 5).map(x => `
            <button class="dd-top-item" data-tool-jump="${x.t.id}">
              <i></i>${escapeHTML(x.t.name)}<b>${x.v}</b>
            </button>`).join("")}
        </div>
        <div class="dd-quote">${escapeHTML(DISC_QUOTES[discId] || "")}</div>
        <button class="detail-jump" data-back-overview style="margin-top:16px">
          <span>返回学科总览</span><span>←</span>
        </button>
      </div>
    `;

    box.querySelectorAll("[data-tool-jump]").forEach(b => {
      b.addEventListener("click", () => {
        selectTool(b.dataset.toolJump);
        $("#tools").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    box.querySelector("[data-back-overview]").addEventListener("click", () => {
      state.selectedDisc = null;
      $$(".m-cell").forEach(c => c.classList.remove("col-hot"));
      $$(".m-col").forEach(c => c.classList.remove("col-hot"));
      renderDiscOverview();
    });
  }

  function renderCellDetail(toolId, discId) {
    const t = toolMap.get(toolId);
    const d = discMap.get(discId);
    const box = $("#discDetail");
    if (!t || !d || !box) return;
    const v = t.rel[discId] || 0;
    const focus = {
      ai: "模型训练、能力评测与智能体",
      arch: "算力供给、异构计算与性能优化",
      se: "代码生成、测试验证与工程协作",
      net: "分布式训练、推理服务与边缘部署",
      sec: "内容安全、模型对齐与隐私保护",
      data: "数据治理、统计分析与可视化",
      hci: "多模态交互、界面生成与可用性",
      theory: "算法设计、复杂度分析与形式化"
    }[discId] || "相关理论、方法与工程实践";

    const level = v >= 5 ? "强关联" : v >= 4 ? "较强关联" : v >= 2 ? "中等关联" : v === 1 ? "弱关联" : "关联较弱";
    const explain = v >= 4
      ? `${t.name}的「${t.type}」能力，直接对应${d.name}中的${focus}问题；在课程项目或研究中，可作为该方向的高频工具。`
      : v >= 2
        ? `${t.name}可以在${d.name}的${focus}环节提供辅助，但核心问题仍需专门的方法与工具解决。`
        : `${t.name}与${d.name}的直接关联较弱；它更适合作为跨学科协作中的辅助手段，而非该方向的主力工具。`;

    box.innerHTML = `
      <div class="disc-detail">
        <div class="disc-title">TOOL × DISCIPLINE / 关联解释</div>
        <h3 style="font-size:21px">${escapeHTML(t.name)}<br><span style="color:var(--muted);font-size:14px">× ${escapeHTML(d.name)}</span></h3>
        <div class="dd-stat">
          <b>${v}</b>
          <span>关联度 / 5<br>${level}</span>
        </div>
        <p class="dd-desc">${escapeHTML(explain)}</p>
        <div class="tag-row">
          <span class="tag">${escapeHTML(t.type)}</span>
          <span class="tag">${escapeHTML(d.name)}</span>
          <span class="tag">作者标注</span>
        </div>
        <div class="dd-quote">${escapeHTML(t.use)}</div>
        <div style="display:flex;gap:8px;margin-top:16px">
          <button class="detail-jump" data-cell-tool style="flex:1">
            <span>查看该工具</span><span>→</span>
          </button>
          <button class="detail-jump" data-cell-disc style="flex:1">
            <span>查看该学科</span><span>→</span>
          </button>
        </div>
      </div>
    `;

    box.querySelector("[data-cell-tool]").addEventListener("click", () => {
      selectTool(toolId);
      $("#tools").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    box.querySelector("[data-cell-disc]").addEventListener("click", () => {
      renderDiscDetail(discId);
    });
  }

  /* ============================================================
     五、时间轴
     ============================================================ */

  function initTimeline() {
    const track = $("#timelineTrack");
    if (!track) return;
    const catName = { compute: "算力", model: "模型", tool: "工具", platform: "平台", open: "开源" };
    const catColor = {
      compute: "#FFB454", model: "#7C8CFF", tool: "#35E0C8",
      platform: "#57C7FF", open: "#57C7FF"
    };

    track.innerHTML = DATA.timeline.map(ev => `
      <div class="tl-item" style="--c:${catColor[ev.cat] || "#7C8CFF"}">
        <div class="tl-card">
          <span class="tl-cat">${catName[ev.cat] || "事件"}</span>
          <div class="tl-title">${escapeHTML(ev.title)}</div>
          <div class="tl-org">${escapeHTML(ev.org)}</div>
          <p class="tl-desc">${escapeHTML(ev.desc)}</p>
        </div>
        <div class="tl-stem"></div>
        <div class="tl-dot"></div>
        <div class="tl-date">${ev.date}</div>
        <div class="tl-year">YEAR ${ev.year}</div>
      </div>
    `).join("");

    const wrap = $(".timeline-wrap");
    if (!wrap) return;
    let down = false, startX = 0, startScroll = 0;

    wrap.addEventListener("mousedown", e => {
      down = true;
      startX = e.pageX;
      startScroll = wrap.scrollLeft;
      wrap.classList.add("dragging");
    });
    window.addEventListener("mouseup", () => {
      down = false;
      wrap.classList.remove("dragging");
    });
    wrap.addEventListener("mousemove", e => {
      if (!down) return;
      e.preventDefault();
      wrap.scrollLeft = startScroll - (e.pageX - startX);
    });
    wrap.addEventListener("mouseleave", () => {
      down = false;
      wrap.classList.remove("dragging");
    });
  }

  /* ============================================================
     六、方法与来源
     ============================================================ */

  function initMethod() {
    const m = $("#methodList");
    if (m) {
      m.innerHTML = DATA.method.map(x => `
        <dl class="method-item"><dt>${escapeHTML(x.k)}</dt><dd>${escapeHTML(x.v)}</dd></dl>
      `).join("");
    }
    const s = $("#sourceList");
    if (s) {
      s.innerHTML = DATA.sources.map(x => `
        <div class="source-item">
          <div class="source-top">
            <span class="source-name">${escapeHTML(x.name)}</span>
            <span class="source-year">${escapeHTML(x.year)}</span>
          </div>
          <div class="source-org">${escapeHTML(x.org)}</div>
          <p class="source-note">${escapeHTML(x.note)}</p>
        </div>
      `).join("");
    }
  }

  /* ============================================================
     七、提示层
     ============================================================ */

  let tooltipEl = null;
  function showTooltip(x, y, html) {
    if (!tooltipEl) tooltipEl = $("#tooltip");
    if (!tooltipEl) return;
    tooltipEl.innerHTML = html;
    tooltipEl.classList.add("show");
    tooltipEl.setAttribute("aria-hidden", "false");
    moveTooltip(x, y);
  }
  function moveTooltip(x, y) {
    if (!tooltipEl || !tooltipEl.classList.contains("show")) return;
    const pad = 14;
    const r = tooltipEl.getBoundingClientRect();
    let left = x + pad, top = y + pad;
    if (left + r.width > window.innerWidth - 10) left = x - r.width - pad;
    if (top + r.height > window.innerHeight - 10) top = y - r.height - pad;
    tooltipEl.style.left = Math.max(8, left) + "px";
    tooltipEl.style.top = Math.max(8, top) + "px";
  }
  function hideTooltip() {
    if (!tooltipEl) tooltipEl = $("#tooltip");
    if (!tooltipEl) return;
    tooltipEl.classList.remove("show");
    tooltipEl.setAttribute("aria-hidden", "true");
  }

  /* ============================================================
     八、导航、入场动画与数字
     ============================================================ */

  function initNav() {
    const nav = $("#nav");
    const links = $$("[data-nav]");
    const sections = links.map(a => document.getElementById(a.dataset.nav)).filter(Boolean);

    const onScroll = () => {
      if (nav) nav.classList.toggle("scrolled", window.scrollY > 20);
      let current = "";
      sections.forEach(sec => {
        if (window.scrollY + 200 >= sec.offsetTop) current = sec.id;
      });
      links.forEach(a => a.classList.toggle("active", a.dataset.nav === current));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function initReveal() {
    const items = $$(".reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach(el => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        io.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    items.forEach(el => io.observe(el));
  }

  function initCounters() {
    const nums = $$("[data-count]");
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = Number(el.dataset.count) || 0;
        const dur = 1200;
        const t0 = performance.now();
        const tick = now => {
          const p = clamp((now - t0) / dur, 0, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(target * eased);
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        io.unobserve(el);
      });
    }, { threshold: 0.5 });
    nums.forEach(el => io.observe(el));
  }

  /* ============================================================
     九、演示模式
     ============================================================ */

  const DEMO_SCENES = [
    { id: "top", label: "总览", action: () => { clearNodeSelection(); } },
    { id: "ecosystem", label: "生态全景", action: () => { selectNode("t_jimeng"); } },
    { id: "tools", label: "工具矩阵", action: () => {
      selectTool("t_deepseek");
      window.setTimeout(() => scrollToSection("toolDetail", "smooth"), 2600);
    } },
    { id: "disciplines", label: "学科图谱", action: () => { highlightMatrixCol("se"); renderDiscDetail("se"); } },
    { id: "timeline", label: "发展时间轴", action: () => {
      const wrap = $(".timeline-wrap");
      if (wrap) wrap.scrollLeft = wrap.scrollWidth * 0.34;
    } },
    { id: "method", label: "数据方法", action: () => {} }
  ];

  let demoTimer = null;
  let demoIndex = 0;

  function scrollToSection(id, behavior) {
    const el = document.getElementById(id);
    if (!el) return;
    const top = id === "top" ? 0 : el.getBoundingClientRect().top + window.scrollY - 66;
    window.scrollTo({ top, behavior: behavior || "smooth" });
  }

  function playDemoScene(i, instant) {
    const scene = DEMO_SCENES[i];
    if (!scene) return;
    demoIndex = i;
    const hud = $("#demoScene");
    if (hud) hud.textContent = `${String(i + 1).padStart(2, "0")} / ${String(DEMO_SCENES.length).padStart(2, "0")}`;
    scrollToSection(scene.id, instant ? "auto" : "smooth");
    window.setTimeout(() => scene.action(), instant ? 60 : 720);
  }

  function startDemo() {
    document.body.classList.add("demo");
    playDemoScene(0);
    window.clearInterval(demoTimer);
    demoTimer = window.setInterval(() => {
      const next = (demoIndex + 1) % DEMO_SCENES.length;
      if (next === 0) {
        stopDemo();
        return;
      }
      playDemoScene(next);
    }, 9500);
  }

  function stopDemo() {
    document.body.classList.remove("demo");
    window.clearInterval(demoTimer);
    demoTimer = null;
  }

  function initDemo() {
    const btn = $("#demoBtn");
    const heroBtn = $("#heroDemoBtn");
    const exit = $("#demoExit");
    if (btn) btn.addEventListener("click", startDemo);
    if (heroBtn) heroBtn.addEventListener("click", startDemo);
    if (exit) exit.addEventListener("click", stopDemo);

    const params = new URLSearchParams(location.search);
    if (params.get("demo") === "1") {
      window.setTimeout(startDemo, 900);
    }
    if (params.has("scene")) {
      const n = clamp(Number(params.get("scene")) - 1, 0, DEMO_SCENES.length - 1);
      document.body.classList.add("demo");
      window.setTimeout(() => playDemoScene(n, true), 500);
    }

    // 供录屏脚本调用
    window.__atlas = {
      scene: (n) => playDemoScene(clamp(Number(n) - 1, 0, DEMO_SCENES.length - 1), true),
      startDemo, stopDemo,
      selectNode, selectTool, selectCell, renderDiscDetail,
      scrollTo: (id) => scrollToSection(id, "smooth")
    };
  }

  /* ============================================================
     十、启动
     ============================================================ */

  function boot() {
    try {
      const params = new URLSearchParams(location.search);
      if (params.get("static") === "1") document.body.classList.add("static");
      initHeroOrbit();
      initEcosystem();
      initTools();
      initMatrix();
      initTimeline();
      initMethod();
      initNav();
      initReveal();
      initCounters();
      initDemo();
    } catch (err) {
      window.__atlasError = String(err && (err.stack || err.message) || err);
      // 出错时保证内容可见，避免整页停留在入场动画的初始状态
      document.body.classList.add("static");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
