/**
 * 论文查询器 - 基于 Dify Knowledge API v1
 * API 文档参考: https://api.dify.ai/v1
 */

// ===== 状态管理 =====
const state = {
  apiBase: 'https://api.dify.ai/v1',
  apiKey: '',
  connected: false,
  datasets: [],
  activeDatasetId: null,
  activeDataset: null,
  documents: [],
  searchResults: [],
  currentPage: 1,
  pageSize: 10,
  totalResults: 0,
  lastQuery: '',
  isLoading: false,
  topK: 5,
  scoreThreshold: 0,
  scoreThresholdEnabled: false
};

// ===== DOM 引用 =====
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const dom = {
  apiBase: $('#apiBase'),
  apiKey: $('#apiKey'),
  btnConnect: $('#btnConnect'),
  connectStatus: $('#connectStatus'),
  toggleKey: $('#toggleKey'),
  datasetSection: $('#datasetSection'),
  datasetList: $('#datasetList'),
  datasetInfo: $('#datasetInfo'),
  retrievalSection: $('#retrievalSection'),
  topK: $('#topK'),
  topKValue: $('#topKValue'),
  scoreThreshold: $('#scoreThreshold'),
  scoreThresholdValue: $('#scoreThresholdValue'),
  scoreThresholdEnabled: $('#scoreThresholdEnabled'),
  searchInput: $('#searchInput'),
  btnSearch: $('#btnSearch'),
  btnClear: $('#btnClear'),
  searchSuggestions: $('#searchSuggestions'),
  loadingOverlay: $('#loadingOverlay'),
  resultsHeader: $('#resultsHeader'),
  resultsCount: $('#resultsCount'),
  sortBy: $('#sortBy'),
  resultsList: $('#resultsList'),
  emptyState: $('#emptyState'),
  pagination: $('#pagination'),
  modalOverlay: $('#modalOverlay'),
  modal: $('#modal'),
  modalTitle: $('#modalTitle'),
  modalBody: $('#modalBody'),
  btnCloseModal: $('#btnCloseModal'),
  sidebar: $('#sidebar'),
  mainContent: $('.main-content'),
  btnToggleSidebar: $('#btnToggleSidebar')
};

// ===== API 请求封装 =====
async function apiRequest(endpoint, options = {}) {
  const url = `${state.apiBase}${endpoint}`;
  const headers = {
    'Authorization': `Bearer ${state.apiKey}`,
    'Content-Type': 'application/json',
    ...options.headers
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error('网络连接失败，请检查 API 基础 URL 是否正确');
    }
    throw err;
  }
}

// ===== 知识库 API =====

// 获取知识库列表
async function fetchDatasets(page = 1, limit = 50) {
  return apiRequest(`/datasets?page=${page}&limit=${limit}`);
}

// 获取知识库文档列表
async function fetchDocuments(datasetId, page = 1, limit = 50, keyword = '') {
  let url = `/datasets/${datasetId}/documents?page=${page}&limit=${limit}`;
  if (keyword) url += `&keyword=${encodeURIComponent(keyword)}`;
  return apiRequest(url);
}

// 检索知识库分段
async function retrieveSegments(datasetId, query) {
  const body = {
    query: query.substring(0, 250)
  };

  const retrievalModel = {
    search_method: 'semantic_search',
    reranking_enable: false,
    top_k: state.topK,
    score_threshold_enabled: state.scoreThresholdEnabled,
    score_threshold: state.scoreThresholdEnabled ? state.scoreThreshold / 100 : null
  };

  body.retrieval_model = retrievalModel;

  return apiRequest(`/datasets/${datasetId}/retrieve`, {
    method: 'POST',
    body: JSON.stringify(body)
  });
}

// 获取知识库详情
async function fetchDatasetDetail(datasetId) {
  // 通过列表查找
  const ds = state.datasets.find(d => d.id === datasetId);
  return ds || null;
}

// ===== 连接管理 =====
async function connectToDify() {
  const baseUrl = dom.apiBase.value.trim();
  const apiKey = dom.apiKey.value.trim();

  if (!baseUrl || !apiKey) {
    showStatus('请填写 API 基础 URL 和 API Key', 'error');
    return;
  }

  state.apiBase = baseUrl.replace(/\/+$/, '');
  state.apiKey = apiKey;

  showStatus('正在连接...', 'loading');
  dom.btnConnect.disabled = true;

  try {
    const result = await fetchDatasets();
    state.datasets = result.data || [];
    state.connected = true;

    showStatus(`✅ 连接成功！找到 ${state.datasets.length} 个知识库`, 'success');
    dom.btnConnect.textContent = '🔄 刷新知识库';
    dom.btnConnect.disabled = false;

    renderDatasets();
    dom.datasetSection.style.display = 'block';
  } catch (err) {
    state.connected = false;
    showStatus(`❌ 连接失败: ${err.message}`, 'error');
    dom.btnConnect.disabled = false;
  }
}

function showStatus(msg, type) {
  dom.connectStatus.textContent = msg;
  dom.connectStatus.className = `status-msg ${type}`;
}

// ===== 知识库列表渲染 =====
function renderDatasets() {
  dom.datasetList.innerHTML = '';

  if (state.datasets.length === 0) {
    dom.datasetList.innerHTML = '<p style="font-size:0.8rem;color:rgba(255,255,255,0.4);text-align:center;padding:12px;">暂无知识库</p>';
    return;
  }

  state.datasets.forEach(ds => {
    const item = document.createElement('div');
    item.className = `dataset-item${state.activeDatasetId === ds.id ? ' active' : ''}`;
    item.innerHTML = `
      <div class="name">${escapeHtml(ds.name)}</div>
      <div class="meta">📄 ${ds.document_count || 0} 篇文档 · 🔤 ${formatNumber(ds.word_count || 0)} 词</div>
    `;
    item.addEventListener('click', () => selectDataset(ds));
    dom.datasetList.appendChild(item);
  });

  dom.datasetInfo.textContent = `共 ${state.datasets.length} 个知识库`;
}

function selectDataset(ds) {
  state.activeDatasetId = ds.id;
  state.activeDataset = ds;
  state.searchResults = [];
  state.currentPage = 1;

  renderDatasets();
  dom.retrievalSection.style.display = 'block';
  dom.searchInput.disabled = false;
  dom.btnSearch.disabled = false;
  dom.btnClear.disabled = false;
  dom.searchSuggestions.style.display = 'flex';

  // 显示知识库信息
  dom.datasetInfo.innerHTML = `
    <strong>${escapeHtml(ds.name)}</strong> · 
    ${ds.document_count || 0} 篇文档 · 
    ${ds.indexing_technique === 'high_quality' ? '高质量索引' : '经济索引'}
  `;

  // 重置结果
  dom.resultsList.innerHTML = '';
  dom.resultsHeader.style.display = 'none';
  dom.pagination.style.display = 'none';
  dom.emptyState.style.display = 'flex';
  dom.searchInput.value = '';
  dom.searchInput.placeholder = `在「${ds.name}」中搜索论文...`;

  // 更新热门搜索标签
  renderSuggestions(ds);
}

function renderSuggestions(ds) {
  const suggestions = [
    '深度学习', '自然语言处理', '计算机视觉',
    '大语言模型', '知识图谱', '强化学习',
    '迁移学习', '图神经网络'
  ];

  dom.searchSuggestions.innerHTML = '<span class="suggestion-label">热门搜索：</span>';
  suggestions.forEach(tag => {
    const span = document.createElement('span');
    span.className = 'suggestion-tag';
    span.textContent = tag;
    span.addEventListener('click', () => {
      dom.searchInput.value = tag;
      performSearch();
    });
    dom.searchSuggestions.appendChild(span);
  });
}

// ===== 搜索功能 =====
async function performSearch(page = 1) {
  const query = dom.searchInput.value.trim();
  if (!query) return;

  if (!state.activeDatasetId) {
    showStatus('请先选择知识库', 'error');
    return;
  }

  state.lastQuery = query;
  state.currentPage = page;
  state.isLoading = true;

  // 显示加载状态
  dom.loadingOverlay.style.display = 'flex';
  dom.resultsList.innerHTML = '';
  dom.resultsHeader.style.display = 'none';
  dom.pagination.style.display = 'none';
  dom.emptyState.style.display = 'none';

  try {
    const result = await retrieveSegments(state.activeDatasetId, query);

    let records = result.records || [];

    // 获取文档信息来丰富结果
    if (records.length > 0) {
      try {
        const docResult = await fetchDocuments(state.activeDatasetId, 1, 100);
        state.documents = docResult.data || [];

        // 将文档信息合并到检索结果
        records = records.map(record => {
          const doc = state.documents.find(d => d.id === record.segment?.document_id);
          return {
            ...record,
            document: doc || null
          };
        });
      } catch (e) {
        console.warn('获取文档列表失败:', e);
      }
    }

    state.searchResults = records;
    state.totalResults = records.length;

    // 排序
    sortResults();

    // 渲染
    renderResults();
    renderPagination();

    dom.loadingOverlay.style.display = 'none';
    dom.resultsHeader.style.display = 'flex';
    dom.resultsCount.innerHTML = `找到 <strong>${state.totalResults}</strong> 条结果，关键词："<strong>${escapeHtml(query)}</strong>"`;

    if (state.totalResults === 0) {
      showNoResults();
    }
  } catch (err) {
    dom.loadingOverlay.style.display = 'none';
    dom.resultsList.innerHTML = `
      <div class="no-results">
        <div class="icon">⚠️</div>
        <h3>检索失败</h3>
        <p>${escapeHtml(err.message)}</p>
      </div>
    `;
  } finally {
    state.isLoading = false;
  }
}

function sortResults() {
  const sortBy = dom.sortBy.value;
  if (sortBy === 'score') {
    state.searchResults.sort((a, b) => (b.score || 0) - (a.score || 0));
  } else if (sortBy === 'position') {
    state.searchResults.sort((a, b) => (a.segment?.position || 0) - (b.segment?.position || 0));
  }
}

// ===== 结果渲染 =====
function renderResults() {
  const start = (state.currentPage - 1) * state.pageSize;
  const end = start + state.pageSize;
  const pageResults = state.searchResults.slice(start, end);

  if (pageResults.length === 0) {
    dom.resultsList.innerHTML = '';
    return;
  }

  dom.resultsList.innerHTML = pageResults.map((result, idx) => {
    const segment = result.segment || {};
    const doc = result.document || {};
    const score = result.score || 0;
    const scoreClass = score >= 0.8 ? 'high' : score >= 0.5 ? 'medium' : 'low';
    const globalIndex = start + idx + 1;

    return `
      <div class="result-card" data-index="${globalIndex - 1}" onclick="showDetail(${globalIndex - 1})">
        <div class="card-header">
          <div class="card-title">${escapeHtml(doc.name || '未知文档')}</div>
          <div class="card-score ${scoreClass}">📊 ${(score * 100).toFixed(1)}%</div>
        </div>
        <div class="card-meta">
          <span>📌 分段 #${segment.position || '-'}</span>
          <span>🆔 ${segment.id ? segment.id.substring(0, 8) + '...' : '-'}</span>
          ${doc.name ? `<span>📄 ${escapeHtml(doc.name)}</span>` : ''}
        </div>
        <div class="card-snippet">${escapeHtml(segment.content || '无内容')}</div>
        <div class="card-footer">
          <div class="card-doc">
            📖 ${escapeHtml(doc.name || state.activeDataset?.name || '知识库文档')}
          </div>
          <button class="btn-detail" onclick="event.stopPropagation(); showDetail(${globalIndex - 1})">
            查看详情 →
          </button>
        </div>
      </div>
    `;
  }).join('');

  dom.emptyState.style.display = 'none';
}

function showNoResults() {
  dom.resultsList.innerHTML = `
    <div class="no-results">
      <div class="icon">🔍</div>
      <h3>未找到相关论文</h3>
      <p>尝试使用不同的关键词，或检查检索设置中的分数阈值</p>
    </div>
  `;
}

// ===== 分页 =====
function renderPagination() {
  const totalPages = Math.ceil(state.totalResults / state.pageSize);

  if (totalPages <= 1) {
    dom.pagination.style.display = 'none';
    return;
  }

  dom.pagination.style.display = 'flex';
  let html = '';

  html += `<button ${state.currentPage === 1 ? 'disabled' : ''} onclick="goToPage(${state.currentPage - 1})">‹ 上一页</button>`;

  const maxVisible = 5;
  let startPage = Math.max(1, state.currentPage - Math.floor(maxVisible / 2));
  let endPage = Math.min(totalPages, startPage + maxVisible - 1);

  if (endPage - startPage < maxVisible - 1) {
    startPage = Math.max(1, endPage - maxVisible + 1);
  }

  if (startPage > 1) {
    html += `<button onclick="goToPage(1)">1</button>`;
    if (startPage > 2) html += `<span class="page-info">...</span>`;
  }

  for (let i = startPage; i <= endPage; i++) {
    html += `<button class="${i === state.currentPage ? 'active' : ''}" onclick="goToPage(${i})">${i}</button>`;
  }

  if (endPage < totalPages) {
    if (endPage < totalPages - 1) html += `<span class="page-info">...</span>`;
    html += `<button onclick="goToPage(${totalPages})">${totalPages}</button>`;
  }

  html += `<button ${state.currentPage === totalPages ? 'disabled' : ''} onclick="goToPage(${state.currentPage + 1})">下一页 ›</button>`;
  html += `<span class="page-info">共 ${totalPages} 页</span>`;

  dom.pagination.innerHTML = html;
}

function goToPage(page) {
  if (state.isLoading) return;
  state.currentPage = page;
  sortResults();
  renderResults();
  renderPagination();
  dom.resultsList.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ===== 论文详情弹窗 =====
function showDetail(index) {
  const result = state.searchResults[index];
  if (!result) return;

  const segment = result.segment || {};
  const doc = result.document || {};
  const score = result.score || 0;

  dom.modalTitle.textContent = doc.name || '论文详情';
  dom.modalBody.innerHTML = `
    <div class="detail-section">
      <div class="detail-label">内容摘要</div>
      <div class="detail-content">${escapeHtml(segment.content || '无内容')}</div>
    </div>

    ${segment.answer ? `
    <div class="detail-section">
      <div class="detail-label">问答答案</div>
      <div class="detail-content">${escapeHtml(segment.answer)}</div>
    </div>
    ` : ''}

    <div class="detail-section">
      <div class="detail-label">元数据信息</div>
      <div class="detail-meta-grid">
        <div class="detail-meta-item">
          <div class="label">文档名称</div>
          <div class="value">${escapeHtml(doc.name || '-')}</div>
        </div>
        <div class="detail-meta-item">
          <div class="label">分段 ID</div>
          <div class="value" style="font-size:0.8rem;word-break:break-all;">${segment.id || '-'}</div>
        </div>
        <div class="detail-meta-item">
          <div class="label">文档 ID</div>
          <div class="value" style="font-size:0.8rem;word-break:break-all;">${segment.document_id || '-'}</div>
        </div>
        <div class="detail-meta-item">
          <div class="label">分段位置</div>
          <div class="value">#${segment.position || '-'}</div>
        </div>
        <div class="detail-meta-item">
          <div class="label">相关性分数</div>
          <div class="value">${(score * 100).toFixed(2)}%</div>
        </div>
        <div class="detail-meta-item">
          <div class="label">知识库</div>
          <div class="value">${escapeHtml(state.activeDataset?.name || '-')}</div>
        </div>
      </div>
    </div>

    ${segment.sign_content ? `
    <div class="detail-section">
      <div class="detail-label">内容签名</div>
      <div class="detail-value" style="font-family:monospace;font-size:0.8rem;word-break:break-all;">${escapeHtml(segment.sign_content)}</div>
    </div>
    ` : ''}
  `;

  dom.modalOverlay.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  dom.modalOverlay.style.display = 'none';
  document.body.style.overflow = '';
}

// ===== 工具函数 =====
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatNumber(num) {
  if (num >= 10000) return (num / 10000).toFixed(1) + '万';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return String(num);
}

// ===== 事件绑定 =====

// 连接按钮
dom.btnConnect.addEventListener('click', connectToDify);

// API 配置回车键连接
dom.apiKey.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') connectToDify();
});

// 切换 API Key 可见性
dom.toggleKey.addEventListener('click', () => {
  const type = dom.apiKey.type === 'password' ? 'text' : 'password';
  dom.apiKey.type = type;
  dom.toggleKey.textContent = type === 'password' ? '👁️' : '🙈';
});

// 搜索
dom.btnSearch.addEventListener('click', () => performSearch(1));
dom.searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') performSearch(1);
});

// 清空搜索
dom.btnClear.addEventListener('click', () => {
  dom.searchInput.value = '';
  dom.resultsList.innerHTML = '';
  dom.resultsHeader.style.display = 'none';
  dom.pagination.style.display = 'none';
  dom.emptyState.style.display = 'flex';
  state.searchResults = [];
});

// 排序
dom.sortBy.addEventListener('change', () => {
  sortResults();
  renderResults();
  renderPagination();
});

// 检索设置
dom.topK.addEventListener('input', () => {
  state.topK = parseInt(dom.topK.value);
  dom.topKValue.textContent = state.topK;
});

dom.scoreThreshold.addEventListener('input', () => {
  state.scoreThreshold = parseInt(dom.scoreThreshold.value);
  dom.scoreThresholdValue.textContent = state.scoreThreshold;
});

dom.scoreThresholdEnabled.addEventListener('change', () => {
  state.scoreThresholdEnabled = dom.scoreThresholdEnabled.checked;
});

// 模态框
dom.btnCloseModal.addEventListener('click', closeModal);
dom.modalOverlay.addEventListener('click', (e) => {
  if (e.target === dom.modalOverlay) closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

// 侧边栏切换
dom.btnToggleSidebar.addEventListener('click', () => {
  dom.sidebar.classList.toggle('collapsed');
  dom.mainContent.classList.toggle('expanded');

  // 移动端处理
  if (window.innerWidth <= 768) {
    dom.sidebar.classList.toggle('mobile-open');
  }
});

// 点击主内容区关闭移动端侧边栏
dom.mainContent.addEventListener('click', () => {
  if (window.innerWidth <= 768 && dom.sidebar.classList.contains('mobile-open')) {
    dom.sidebar.classList.remove('mobile-open');
  }
});

// ===== 初始化 =====
function init() {
  // 从 localStorage 恢复配置
  const savedBase = localStorage.getItem('dify_api_base');
  const savedKey = localStorage.getItem('dify_api_key');

  if (savedBase) dom.apiBase.value = savedBase;
  if (savedKey) dom.apiKey.value = savedKey;

  // 监听配置变更并保存
  dom.apiBase.addEventListener('change', () => {
    localStorage.setItem('dify_api_base', dom.apiBase.value.trim());
  });
  dom.apiKey.addEventListener('change', () => {
    localStorage.setItem('dify_api_key', dom.apiKey.value.trim());
  });

  // 如果之前有配置，自动尝试连接
  if (savedBase && savedKey) {
    state.apiBase = savedBase;
    state.apiKey = savedKey;
    // 不自动连接，让用户手动点击
  }
}

init();

console.log('📚 论文查询器已就绪');
console.log('   API 端点: https://api.dify.ai/v1');
console.log('   支持: 知识库检索 / 文档列表 / 语义搜索');
console.log('   使用方法: 配置 API Key → 选择知识库 → 搜索论文');
