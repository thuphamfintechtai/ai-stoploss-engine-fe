import axios, { AxiosInstance, AxiosError } from 'axios';

// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

// ── Toast Helper (custom, không cần thư viện ngoài) ──────────────────────────
let _toastContainer: HTMLDivElement | null = null;

function getToastContainer(): HTMLDivElement {
  if (!_toastContainer || !document.body.contains(_toastContainer)) {
    _toastContainer = document.createElement('div');
    _toastContainer.id = 'api-toast-container';
    _toastContainer.style.cssText = [
      'position:fixed',
      'bottom:20px',
      'right:20px',
      'z-index:99999',
      'display:flex',
      'flex-direction:column',
      'gap:8px',
      'pointer-events:none',
    ].join(';');
    document.body.appendChild(_toastContainer);
  }
  return _toastContainer;
}

export function showToast(message: string, type: 'error' | 'warning' | 'info' = 'info'): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const container = getToastContainer();

  const colorMap: Record<string, string> = {
    error: 'background:#3f1212;border-color:#dc2626;color:#fca5a5',
    warning: 'background:#2d1f00;border-color:#d97706;color:#fcd34d',
    info: 'background:#0f1f3d;border-color:#3b82f6;color:#93c5fd',
  };

  const toast = document.createElement('div');
  toast.style.cssText = [
    'pointer-events:auto',
    'padding:10px 14px',
    'border-radius:8px',
    'border:1px solid',
    'font-size:12px',
    'font-weight:500',
    'max-width:320px',
    'line-height:1.4',
    'box-shadow:0 4px 16px rgba(0,0,0,0.5)',
    'opacity:1',
    'transition:opacity 0.3s ease',
    colorMap[type] || colorMap.info,
  ].join(';');
  toast.textContent = message;

  container.appendChild(toast);

  // Auto-dismiss sau 5 giây
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => {
      if (container.contains(toast)) container.removeChild(toast);
    }, 300);
  }, 5000);
}

// Create axios instance
const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 30 seconds for slow queries
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - Add JWT token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor - Handle errors
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;
    const responseData = error.response?.data as Record<string, any> | undefined;

    if (status === 401) {
      // Đăng xuất khi token hết hạn hoặc không hợp lệ
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:logout'));
      }
    } else if (status === 422) {
      // Validation errors — hiện thị toast warning + dispatch event
      const errors: string[] = [];
      if (responseData?.errors && typeof responseData.errors === 'object') {
        const errObj = responseData.errors;
        if (Array.isArray(errObj)) {
          errObj.forEach((e: any) => errors.push(typeof e === 'string' ? e : e.message || String(e)));
        } else {
          Object.values(errObj).forEach((v: any) => errors.push(typeof v === 'string' ? v : String(v)));
        }
      } else if (responseData?.message) {
        errors.push(responseData.message);
      } else {
        errors.push('Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.');
      }
      const validationMessage = errors.join(' | ');
      showToast(`Lỗi nhập liệu: ${validationMessage}`, 'warning');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('api:validation-error', { detail: { errors } }));
      }
    } else if (status === 500) {
      // Server error — hiện thị toast error + dispatch event
      const serverMessage = responseData?.message || 'Lỗi hệ thống. Vui lòng thử lại sau.';
      showToast(`Lỗi máy chủ: ${serverMessage}`, 'error');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('api:server-error', { detail: { message: serverMessage } }));
      }
    }

    return Promise.reject(error);
  }
);

// Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
  fullName?: string;
}

export interface CreatePortfolioRequest {
  name: string;
  totalBalance: number;
  /** Phase 8 (MP-04): portfolio strategy preset — BE auto-fills max_risk_percent + expected_return_percent từ preset nếu omit */
  portfolioType?: 'LONG_TERM' | 'SWING' | 'DAY_TRADE';
  maxRiskPercent?: number;
  expectedReturnPercent?: number;
}

// Position types (theo plan stop-loss & take-profit)
export type StopType = 'FIXED' | 'PERCENT' | 'MAX_LOSS' | 'TRAILING' | 'ATR' | 'SUPPORT_RESISTANCE' | 'MA';
export type TakeProfitType = 'FIXED' | 'PERCENT' | 'R_RATIO';
export type PositionStatus = 'OPEN' | 'CLOSED_TP' | 'CLOSED_SL' | 'CLOSED_MANUAL';

export interface Position {
  id: string;
  portfolio_id: string;
  symbol: string;
  exchange: string;
  entry_price: number;
  stop_loss: number;
  take_profit: number | null;
  quantity: number;
  risk_value_vnd: number;
  status: PositionStatus;
  opened_at: string;
  closed_at?: string | null;
  closed_price?: number | null;
  profit_loss_vnd?: number | null;
  side?: string;
  stop_type?: string;
  stop_params?: Record<string, unknown> | null;
  take_profit_type?: string | null;
  take_profit_params?: Record<string, unknown> | null;
  trailing_current_stop?: number | null;
  notes?: string | null;
  risk_reward?: number | null;
}

export interface CreatePositionRequest {
  symbol: string;
  exchange: string;
  side?: 'LONG' | 'SHORT';
  order_type?: 'LO' | 'ATO' | 'ATC' | 'MP' | 'MOK' | 'MAK';
  /** Khi true (mặc định), BE lấy giá từ VPBS; không cần gửi entry_price. */
  use_market_entry?: boolean;
  entry_price?: number;
  /** Khi use_market_quantity true, BE lấy khối lượng từ thị trường; không cần gửi quantity. */
  use_market_quantity?: boolean;
  quantity?: number;
  stop_type?: StopType;
  stop_params?: Record<string, unknown>;
  stop_price?: number;
  take_profit_type?: TakeProfitType;
  take_profit_params?: Record<string, unknown>;
  take_profit_price?: number;
  signal_source_id?: string;
  notes?: string;
}

export interface CalculatePositionRequest {
  entry_price: number;
  quantity: number;
  stop_type?: StopType;
  stop_params?: Record<string, unknown>;
  stop_price?: number;
  take_profit_type?: TakeProfitType;
  take_profit_params?: Record<string, unknown>;
  take_profit_price?: number;
}

export interface ClosePositionPayload {
  reason: 'CLOSED_TP' | 'CLOSED_SL' | 'CLOSED_MANUAL';
  /** Mặc định true: BE lấy giá đóng từ VPBS tại thời điểm đóng. Chỉ gửi closed_price khi use_market_price: false. */
  use_market_price?: boolean;
  closed_price?: number;
}

// Auth API
export const authApi = {
  login: (data: LoginRequest) =>
    apiClient.post('/auth/login', data),

  register: (data: RegisterRequest) =>
    apiClient.post('/auth/register', data),

  me: () =>
    apiClient.get('/auth/me'),

  logout: () => {
    const token = localStorage.getItem('auth_token');
    const clearStorage = () => {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');
    };
    if (!token) {
      clearStorage();
      return Promise.resolve();
    }
    return apiClient.post('/auth/logout').then(() => clearStorage()).catch(() => clearStorage());
  },

  updateProfile: (data: { fullName?: string; username?: string }) =>
    apiClient.put('/auth/profile', data),

  changePassword: (data: { current_password: string; new_password: string }) =>
    apiClient.put('/auth/change-password', data),

  updateSettings: (patch: Record<string, any>) =>
    apiClient.put('/auth/settings', patch),
};

// Portfolio API
export const portfolioApi = {
  getAll: () =>
    apiClient.get('/portfolios'),

  getById: (id: string) =>
    apiClient.get(`/portfolios/${id}`),

  create: (data: CreatePortfolioRequest) =>
    apiClient.post('/portfolios', data),

  update: (id: string, data: Partial<CreatePortfolioRequest>) =>
    apiClient.put(`/portfolios/${id}`, data),

  delete: (id: string) =>
    apiClient.delete(`/portfolios/${id}`),

  getRisk: (id: string) =>
    apiClient.get(`/portfolios/${id}/risk`),

  getPerformance: (id: string) =>
    apiClient.get(`/portfolios/${id}/performance`),

  /** Phase 8 (MP-05): Cross-portfolio aggregate overview — total NAV, allocation, P&L breakdown */
  getOverview: () =>
    apiClient.get('/portfolios/overview'),
};

// Position API (nested under portfolio)
export const positionApi = {
  list: (portfolioId: string, params?: { status?: string; page?: number; limit?: number }) =>
    apiClient.get(`/portfolios/${portfolioId}/positions`, { params }),

  get: (portfolioId: string, positionId: string) =>
    apiClient.get(`/portfolios/${portfolioId}/positions/${positionId}`),

  create: (portfolioId: string, body: CreatePositionRequest) =>
    apiClient.post(`/portfolios/${portfolioId}/positions`, body),

  update: (portfolioId: string, positionId: string, body: { trailing_current_stop?: number; stop_loss?: number; take_profit?: number; notes?: string }) =>
    apiClient.patch(`/portfolios/${portfolioId}/positions/${positionId}`, body),

  close: (portfolioId: string, positionId: string, payload: ClosePositionPayload) =>
    apiClient.post(`/portfolios/${portfolioId}/positions/${positionId}/close`, payload),

  calculate: (portfolioId: string, body: CalculatePositionRequest) =>
    apiClient.post(`/portfolios/${portfolioId}/positions/calculate`, body),
};

// Signal API (stub – BE không còn /signals, trả về rỗng để FE không lỗi)
export const signalApi = {
  getAll: () => Promise.resolve({ data: { success: true, data: [] } }),
  getActive: () => Promise.resolve({ data: { success: true, data: [] } }),
  getRecommended: () => Promise.resolve({ data: { success: true, data: [] } }),
  getById: (_id: string) => Promise.resolve({ data: { success: true, data: null } }),
};

// ─── AI API ─────────────────────────────────────────────────────────────────

export interface SuggestSLTPRequest {
  symbol: string;
  exchange?: string;
  current_price?: number;
  rr_ratio?: number;
  side?: 'LONG' | 'SHORT';
  ohlcv_data?: Array<{ open: number; high: number; low: number; close: number; volume?: number }>;
  /** Phase 8 D-13 — BE resolves portfolio_type từ portfolio_id (LONG_TERM/SWING/DAY_TRADE). */
  portfolio_id?: string;
}

export interface AnalyzeTrendRequest {
  symbol: string;
  exchange?: string;
  ohlcv_data?: Array<{ open: number; high: number; low: number; close: number; volume?: number }>;
  indicators?: Record<string, unknown>;
  /** Phase 9 PHS-10 — BE resolves portfolio_type from portfolio_id for per-type analysis. */
  portfolio_id?: string;
}

/**
 * PHS-10 — Typed meta block returned by BE AI endpoints.
 * Carries dataScope so FE DataDepthChip can display data used for analysis.
 */
export interface AiResponseMeta {
  dataScope?: {
    timeframe: string;
    history_bars: number;
    extra_sources: string[];
  };
  portfolioType?: string;
  valuation?: {
    pe_ratio: number | null;
    eps_ttm: number | null;
    dividend_yield: number | null;
    last_updated: string;
    is_stale: boolean;
  };
  sectorTrend?: {
    avg_pct_change_1w: number | null;
    sector: string;
  };
}

export interface EvaluateRiskRequest {
  symbol: string;
  exchange?: string;
  portfolio_id: string;
  entry_price: number;
  stop_loss: number;
  take_profit?: number;
  quantity: number;
}

// ─── Order API (order lifecycle) ─────────────────────────────

export type OrderType = 'LO' | 'ATO' | 'ATC' | 'MP';
export type OrderSide = 'BUY' | 'SELL';
export type OrderStatus = 'PENDING' | 'FILLED' | 'PARTIALLY_FILLED' | 'CANCELLED' | 'EXPIRED' | 'REJECTED';

export interface CreateOrderRequest {
  symbol: string;
  exchange: 'HOSE' | 'HNX' | 'UPCOM' | 'DERIVATIVE';
  side: OrderSide;
  order_type?: OrderType;
  /** Bắt buộc khi order_type = 'LO' (điểm, BE nhân 1000 nếu cần) */
  limit_price?: number;
  quantity: number;
  simulation_mode?: 'INSTANT' | 'REALISTIC';
  stop_price?: number;
  stop_type?: StopType;
  stop_params?: Record<string, unknown>;
  take_profit_price?: number;
  take_profit_type?: TakeProfitType;
  notes?: string;
}

export interface Order {
  id: string;
  portfolio_id: string;
  symbol: string;
  exchange: string;
  side: OrderSide;
  order_type: OrderType;
  limit_price: number | null;
  quantity: number;
  filled_quantity: number;
  status: OrderStatus;
  stop_loss_vnd: number | null;
  take_profit_vnd: number | null;
  expired_at: string | null;
  created_at: string;
  notes?: string | null;
}

export const orderApi = {
  /** POST /portfolios/:portfolioId/orders — Đặt lệnh */
  create: (portfolioId: string, body: CreateOrderRequest) =>
    apiClient.post<{ success: boolean; data: { order: Order; position: Position | null }; warnings?: string[] }>(
      `/portfolios/${portfolioId}/orders`, body
    ),

  /** GET /portfolios/:portfolioId/orders */
  list: (portfolioId: string, params?: { status?: string; limit?: number }) =>
    apiClient.get<{ success: boolean; data: Order[]; count: number }>(
      `/portfolios/${portfolioId}/orders`, { params }
    ),

  /** DELETE /portfolios/:portfolioId/orders/:id — Hủy lệnh */
  cancel: (portfolioId: string, orderId: string) =>
    apiClient.delete(`/portfolios/${portfolioId}/orders/${orderId}`),
};

export const aiApi = {
  /** AI gợi ý Stop Loss và Take Profit */
  suggestSLTP: (data: SuggestSLTPRequest) =>
    apiClient.post('/ai/suggest-sltp', data, { timeout: 60000 }),

  /** Phân tích xu hướng thị trường */
  analyzeTrend: (data: AnalyzeTrendRequest) =>
    apiClient.post('/ai/analyze-trend', data, { timeout: 60000 }),

  /** Đánh giá mức độ rủi ro giao dịch */
  evaluateRisk: (data: EvaluateRiskRequest) =>
    apiClient.post('/ai/evaluate-risk', data, { timeout: 60000 }),

  /** Lấy danh sách tín hiệu AI */
  getSignals: (params?: { symbol?: string; limit?: number; offset?: number }) =>
    apiClient.get('/ai/signals', { params }),

  /** Dashboard tổng hợp AI */
  getDashboard: (portfolioId?: string) =>
    apiClient.get('/ai/dashboard', { params: portfolioId ? { portfolio_id: portfolioId } : undefined, timeout: 60000 }),

  /** Lịch sử đánh giá AI */
  getEvaluations: (params?: { symbol?: string; limit?: number; offset?: number }) =>
    apiClient.get('/ai/evaluations', { params }),

  /** Phân tích AI on-demand cho mã trong watchlist */
  analyzeWatchlistSymbol: (symbol: string, exchange = 'HOSE', portfolio_id?: string) =>
    apiClient.post('/ai/watchlist-analysis', { symbol, exchange, ...(portfolio_id ? { portfolio_id } : {}) }, { timeout: 60000 }),

  /** Lịch sử phân tích AI cho một mã */
  getWatchlistHistory: (symbol: string, exchange = 'HOSE', limit = 20) =>
    apiClient.get('/ai/watchlist-history', { params: { symbol, exchange, limit } }),

  /** AI review tất cả vị thế đang mở, đề xuất điều chỉnh SL/TP */
  reviewPositions: (portfolioId: string) =>
    apiClient.post('/ai/position-review', { portfolio_id: portfolioId }, { timeout: 90000 }),

  /** Phát hiện chế độ thị trường (BULL/BEAR/SIDEWAYS/VOLATILE) */
  getMarketRegime: (forceRefresh = false, portfolio_id?: string) =>
    apiClient.post('/ai/market-regime', { force_refresh: forceRefresh, ...(portfolio_id ? { portfolio_id } : {}) }, { timeout: 60000 }),

  /** Lịch sử AI review vị thế của portfolio */
  getPositionReviewHistory: (portfolioId: string, limit = 20) =>
    apiClient.get('/ai/position-review-history', { params: { portfolio_id: portfolioId, limit } }),

  /** Đánh dấu đã áp dụng đề xuất từ một lần review */
  markReviewApplied: (reviewId: string) =>
    apiClient.patch(`/ai/position-review-history/${reviewId}/applied`),

  markReviewDismissed: (reviewId: string) =>
    apiClient.patch(`/ai/position-review-history/${reviewId}/dismissed`),

  /** Lấy danh sách AI recommendations của user (optionally filtered by symbol) */
  listRecommendations: (params?: { symbol?: string; exchange?: string; limit?: number }) =>
    apiClient.get('/ai/recommendations', { params }),

  /** Đếm số recommendations cho một symbol (for history badge) */
  countRecommendations: (symbol: string, exchange = 'HOSE') =>
    apiClient.get('/ai/recommendations/count', { params: { symbol, exchange } }),

  /** Chi tiết một recommendation */
  getRecommendation: (id: string) =>
    apiClient.get(`/ai/recommendations/${id}`),

  /** Đánh dấu user đã áp dụng recommendation */
  applyRecommendation: (id: string, selectedLevel: 'aggressive' | 'moderate' | 'conservative') =>
    apiClient.post(`/ai/recommendations/${id}/apply`, { selected_level: selectedLevel }),
};

// ─── Notifications API ───────────────────────────────────────────────────────

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  severity: 'INFO' | 'WARNING' | 'ERROR' | 'SUCCESS';
  is_read: boolean;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at?: string;
}

export const notificationsApi = {
  /** Lấy danh sách notifications */
  getAll: (params?: { limit?: number; offset?: number; unread_only?: boolean }) =>
    apiClient.get('/notifications', { params }),

  /** Lấy số lượng chưa đọc */
  getUnreadCount: () =>
    apiClient.get('/notifications/unread-count'),

  /** Đánh dấu 1 notification đã đọc */
  markRead: (id: string) =>
    apiClient.patch(`/notifications/${id}/read`, {}),

  /** Đánh dấu tất cả đã đọc */
  markAllRead: () =>
    apiClient.post('/notifications/mark-all-read', {}),

  /** Xóa 1 notification */
  delete: (id: string) =>
    apiClient.delete(`/notifications/${id}`),

  /** Xóa tất cả đã đọc */
  deleteRead: () =>
    apiClient.delete('/notifications/read'),
};

// ─── Market Indices (MDI-06) ─────────────────────────────────────────────────

/**
 * Một chỉ số thị trường trong response của GET /api/market/indices.
 * Normalized shape từ BE plan 05-02 (VPBS adapter + Promise.allSettled).
 */
export interface MarketIndex {
  indexCode: 'VNINDEX' | 'VN30' | 'HNXINDEX';
  success: boolean;
  value?: number;          // e.g. 1287.5
  change?: number;         // tuyệt đối (ví dụ 15.2)
  changePercent?: number;  // %
  timestamp?: string;      // ISO time, upstream hoặc server
  error?: string;          // khi success=false
}

export interface IndicesResponse {
  success: boolean;
  data: MarketIndex[];
  timestamp: string;
}

// Market API
export const marketApi = {
  getSymbols: (params?: { exchange?: string; is_enabled?: boolean }) =>
    apiClient.get('/market/symbols', { params }),

  getPrice: (symbol: string, params?: { exchange?: string }) =>
    apiClient.get(`/market/symbols/${symbol}/price`, { params }),

  getOHLCV: (symbol: string, params?: { timeframe?: string; limit?: number; exchange?: string }) =>
    apiClient.get(`/market/symbols/${symbol}/ohlcv`, { params }),

  getIndicators: (symbol: string, params?: { timeframe?: string; exchange?: string }) =>
    apiClient.get(`/market/symbols/${symbol}/indicators`, { params }),

  getOverview: (params?: { exchange?: string; limit?: number }) =>
    apiClient.get('/market/overview', { params }),

  getIntradayIndex: (indexCode: string) =>
    apiClient.get('/market/intraday-index', { params: { indexCode } }),

  getIntradayIndices: (codes?: string[]) =>
    apiClient.get('/market/intraday-indices', {
      params: codes?.length ? { codes: codes.join(',') } : undefined,
    }),

  /**
   * MDI-06 — Dashboard market indices (VN-Index / VN30 / HNX-Index).
   * Normalized endpoint từ BE plan 05-02: shape ổn định không phụ thuộc VPBS payload thô.
   * Nhận optional AbortSignal để caller hủy in-flight request khi unmount / re-poll.
   */
  getIndices: async (signal?: AbortSignal): Promise<IndicesResponse> => {
    const res = await apiClient.get<IndicesResponse>('/market/indices', { signal, timeout: 10000 });
    return res.data;
  },

  /** Tóm tắt chỉ số (Neopro marketIndexDetail). indexCode: VNINDEX,VN30,VNXALL,HNX30,... */
  getMarketIndexDetail: (params?: { indexCode?: string }) => {
    const indexCode = params?.indexCode && params.indexCode.trim() ? params.indexCode.trim() : 'VNINDEX,VN30,VNXALL,HNX30';
    return apiClient.get('/market/market-index-detail', { params: { indexCode }, timeout: 15000 });
  },

  getNews: (params?: { limit?: number; search?: string; format?: 'json' | 'markdown' | 'text' }) =>
    apiClient.get('/market/news', { params: params || { format: 'json' } }),

  getStocks: (params?: { exchange?: string; search?: string; sort?: string; order?: string; page?: number; limit?: number }, config?: { timeout?: number }) =>
    apiClient.get('/market/stocks', { params, timeout: config?.timeout ?? 60000 }),

  /** Bảng chi tiết theo một hoặc nhiều index (VPBS stockDetailByIndex). indexCode(s): VNXALL, HOSE, HNX, UPCOM... */
  getStockDetailByIndex: (params?: { indexCode?: string; indexCodes?: string | string[]; pageNo?: number; pageSize?: number }) => {
    const p = params || {};
    const indexCodesStr = Array.isArray(p.indexCodes) ? p.indexCodes.join(',') : (p.indexCodes ?? p.indexCode ?? 'VNXALL');
    return apiClient.get('/market/stock-detail-by-index', { params: { indexCodes: indexCodesStr, pageNo: p.pageNo ?? 1, pageSize: p.pageSize ?? 500 }, timeout: 20000 });
  },

  /** Danh sách chứng quyền (VPBS stockCWDetail). Cùng format bảng giá để hiển thị chung. */
  getStockCWDetail: (params?: { stockType?: string; pageNo?: number; pageSize?: number }) => {
    const p = params || {};
    return apiClient.get('/market/stock-cw-detail', {
      params: { stockType: p.stockType ?? 'CW', pageNo: p.pageNo ?? 1, pageSize: p.pageSize ?? 5000 },
      timeout: 20000,
    });
  },

  /** Danh sách ETF (VPBS stockDetail?stockType=EF). Cùng format bảng giá để hiển thị chung. */
  getStockEFDetail: (params?: { stockType?: string; pageNo?: number; pageSize?: number }) => {
    const p = params || {};
    return apiClient.get('/market/stock-ef-detail', {
      params: { stockType: p.stockType ?? 'EF', pageNo: p.pageNo ?? 1, pageSize: p.pageSize ?? 5000 },
      timeout: 20000,
    });
  },

  /** Danh sách phái sinh (VPBS fuStockDetail). stockType: FUVN30 | FUVN100 | FUGB. */
  getStockFUDetail: (params?: { stockType?: string; pageNo?: number; pageSize?: number }) => {
    const p = params || {};
    return apiClient.get('/market/stock-fu-detail', {
      params: { stockType: p.stockType ?? 'FUVN30', pageNo: p.pageNo ?? 1, pageSize: p.pageSize ?? 5000 },
      timeout: 20000,
    });
  },

  /** Danh sách CP theo ngành (VPBS stockDetailByIndustry). industryCode: 0500, 1300, 5300, 8300... */
  getStockDetailByIndustry: (params: { industryCode: string; pageNo?: number; pageSize?: number }) => {
    const p = params;
    return apiClient.get('/market/stock-detail-by-industry', {
      params: { industryCode: p.industryCode, pageNo: p.pageNo ?? 1, pageSize: p.pageSize ?? 5000 },
      timeout: 20000,
    });
  },

  /** Khớp lệnh thoả thuận (VPBS ptStockMatch). marketCode: HOSE | HNX | UPCOM. */
  getPtStockMatch: (params?: { marketCode?: string }) => {
    const marketCode = (params?.marketCode && params.marketCode.trim()) || 'HOSE';
    return apiClient.get('/market/pt-stock-match', { params: { marketCode }, timeout: 15000 });
  },

  /** Chào mua thoả thuận (VPBS ptStockBid). marketCode: HOSE | HNX | UPCOM. */
  getPtStockBid: (params?: { marketCode?: string }) => {
    const marketCode = (params?.marketCode && params.marketCode.trim()) || 'HOSE';
    return apiClient.get('/market/pt-stock-bid', { params: { marketCode }, timeout: 15000 });
  },

  /** Chào bán thoả thuận (VPBS ptStockAsk). marketCode: HOSE | HNX | UPCOM. */
  getPtStockAsk: (params?: { marketCode?: string }) => {
    const marketCode = (params?.marketCode && params.marketCode.trim()) || 'HOSE';
    return apiClient.get('/market/pt-stock-ask', { params: { marketCode }, timeout: 15000 });
  },

  /** Chi tiết thoả thuận (VPBS ptStockDetail). marketCode: HOSE | HNX | UPCOM. */
  getPtStockDetail: (params?: { marketCode?: string }) => {
    const marketCode = (params?.marketCode && params.marketCode.trim()) || 'HOSE';
    return apiClient.get('/market/pt-stock-detail', { params: { marketCode }, timeout: 15000 });
  },

  /** Chi tiết lô lẻ (VPBS oddLotStockDetail). marketCode: HOSE | HNX | UPCOM. */
  getOddLotStockDetail: (params?: { marketCode?: string; pageNo?: number; pageSize?: number }) => {
    const p = params || {};
    const marketCode = (p.marketCode && p.marketCode.trim()) || 'HOSE';
    return apiClient.get('/market/odd-lot-stock-detail', {
      params: { marketCode, pageNo: p.pageNo ?? 1, pageSize: p.pageSize ?? 5000 },
      timeout: 20000,
    });
  },

  getSymbolInfo: (symbol: string) =>
    apiClient.get(`/market/symbols/${encodeURIComponent(symbol.trim())}/info`),

  /** Exchange + giá thị trường (VPBS). quantity tuỳ chọn để nhận total_value. Đơn vị giá: nghìn đồng. */
  getEntryInfo: (symbol: string, params?: { quantity?: number }) =>
    apiClient.get(`/market/symbols/${encodeURIComponent(symbol.trim())}/entry-info`, { params }),

  getSymbolDetail: (symbol: string, params?: { exchange?: string }) =>
    apiClient.get(`/market/symbols/${symbol}/detail`, { params }),

  // VPBank proxy endpoints
  getCompanyInfo: (symbol: string) =>
    apiClient.get(`/market/symbols/${symbol}/company-info`),

  getShareholders: (symbol: string, params?: { type?: string }) =>
    apiClient.get(`/market/symbols/${symbol}/shareholders`, { params }),

  getAdvancedInfo: (symbol: string) =>
    apiClient.get(`/market/symbols/${symbol}/advanced-info`),

  getMatchingHistory: (symbol: string, params?: { pageSize?: number }) =>
    apiClient.get(`/market/symbols/${symbol}/matching-history`, { params }),

  getOrderBook: (symbol: string) =>
    apiClient.get(`/market/symbols/${symbol}/order-book`),

  /** Danh sách trái phiếu doanh nghiệp (Neopro corpBondDetail). symbols=ALL hoặc mã cách nhau dấu phẩy. */
  getCorpBondList: (params?: { symbols?: string }) =>
    apiClient.get('/market/corp-bond-list', { params: params || { symbols: 'ALL' }, timeout: 15000 }),

  /** Chi tiết trái phiếu (Neopro corpBondInfo). */
  getCorpBondInfo: (symbol: string) =>
    apiClient.get(`/market/corp-bond-info/${encodeURIComponent(symbol.trim())}`, { timeout: 10000 }),
};

// ─── Watchlist API ───────────────────────────────────────────────────────────

export interface WatchlistItem {
  id: string;
  symbol: string;
  exchange: string;
  created_at: string;
}

export const watchlistApi = {
  /** Lấy watchlist từ BE */
  getAll: () => apiClient.get('/watchlist'),

  /** Thêm 1 mã */
  add: (symbol: string, exchange: string) =>
    apiClient.post('/watchlist', { symbol, exchange }),

  /** Sync toàn bộ từ localStorage lên BE */
  sync: (items: { symbol: string; exchange: string }[]) =>
    apiClient.post('/watchlist/bulk', { items }),

  /** Xóa 1 mã */
  remove: (symbol: string) => apiClient.delete(`/watchlist/${symbol}`),
};

// ─── Price Alerts API ────────────────────────────────────────────────────────

export type AlertCondition = 'ABOVE' | 'BELOW' | 'PERCENT_UP' | 'PERCENT_DOWN';

export interface PriceAlert {
  id: string;
  user_id: string;
  symbol: string;
  exchange: string;
  condition: AlertCondition;
  target_value: number;
  reference_price: number | null;
  note: string | null;
  is_active: boolean;
  is_triggered: boolean;
  triggered_at: string | null;
  triggered_price: number | null;
  created_at: string;
}

export interface CreateAlertRequest {
  symbol: string;
  exchange?: string;
  condition: AlertCondition;
  target_value: number;
  reference_price?: number;
  note?: string;
}

export const priceAlertsApi = {
  /** Lấy tất cả alerts */
  getAll: (params?: { symbol?: string; active_only?: boolean }) =>
    apiClient.get('/price-alerts', { params }),

  /** Tạo alert mới */
  create: (data: CreateAlertRequest) => apiClient.post('/price-alerts', data),

  /** Xóa alert */
  delete: (id: string) => apiClient.delete(`/price-alerts/${id}`),

  /** Bật/tắt alert */
  toggle: (id: string) => apiClient.patch(`/price-alerts/${id}/toggle`, {}),

  /** Reset alert đã triggered */
  reset: (id: string) => apiClient.patch(`/price-alerts/${id}/reset`, {}),
};

// ─── Real Portfolio API ───────────────────────────────────────────────────────

export interface CreateRealOrderRequest {
  symbol: string;
  exchange: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  filled_price: number;
  filled_date: string;
  notes?: string;
  /** D-05 MAP-01: FILLED (mặc định) vs PENDING — khi PENDING BE lock pending_buy_lock, không trừ available_cash */
  order_status?: 'FILLED' | 'PENDING';
  /** Stop Loss price in VND (optional) */
  stop_loss?: number;
  /** Take Profit price in VND (optional) */
  take_profit?: number;
}

export interface RealOrder {
  id: string;
  portfolio_id: string;
  symbol: string;
  exchange: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  /** Giá đã nhập khi ghi lệnh (VND) */
  limit_price: number | string | null;
  /** Giá khớp thật, có sau khi xác nhận khớp lệnh chờ (VND) */
  avg_fill_price?: number | string | null;
  /** Ngày khớp */
  actual_filled_at?: string | null;
  /** @deprecated Legacy alias — prefer fee_vnd (WARNING 5) */
  fee?: number;
  /** WARNING 5: source-of-truth phí từ BE (Order.fee_vnd NUMERIC). FE hiển thị "Phí". */
  fee_vnd?: number | string | null;
  notes?: string | null;
  created_at: string;
  status?: 'PENDING' | 'FILLED' | 'RECORDED' | 'CANCELLED' | string;
}

export interface RealPosition {
  id: string;
  portfolio_id: string;
  symbol: string;
  exchange: string;
  entry_price: number;
  quantity: number;
  status: string;
  created_at: string;
  current_price?: number;
  unrealized_pnl?: number;
  /** W2.8 — surface từ marketPriceService khi VPBS circuit breaker mở. */
  stale?: boolean;
  stale_reason?: string;
  cached_at?: number;
}

export interface CloseRealPositionRequest {
  sell_price: number;
  sell_date: string;
  notes?: string;
}

export const realPortfolioApi = {
  createOrder: (portfolioId: string, data: CreateRealOrderRequest) =>
    apiClient.post(`/portfolios/${portfolioId}/real-orders`, data),

  getTransactionHistory: (portfolioId: string, page = 1, limit = 50) =>
    apiClient.get(`/portfolios/${portfolioId}/real-orders`, { params: { page, limit } }),

  getOpenPositions: (portfolioId: string) =>
    apiClient.get(`/portfolios/${portfolioId}/real-positions`),

  listPositions: (portfolioId: string, params?: { status?: string; page?: number; limit?: number }) =>
    apiClient.get(`/portfolios/${portfolioId}/real-positions`, { params }),

  closePosition: (portfolioId: string, positionId: string, data: CloseRealPositionRequest) =>
    apiClient.post(`/portfolios/${portfolioId}/real-positions/${positionId}/close`, data),

  getSummary: (portfolioId: string) =>
    apiClient.get(`/portfolios/${portfolioId}/real-summary`),

  // AI Monitor
  getMonitorState: (portfolioId: string) =>
    apiClient.get(`/portfolios/${portfolioId}/monitor/state`),

  toggleMonitor: (portfolioId: string, enabled: boolean, frequencyMin?: number) =>
    apiClient.post(`/portfolios/${portfolioId}/monitor/toggle`, {
      enabled,
      frequency_min: frequencyMin,
    }),

  getAlerts: (portfolioId: string, since = '7d') =>
    apiClient.get(`/portfolios/${portfolioId}/alerts`, { params: { since } }),

  ackAlert: (portfolioId: string, alertId: string) =>
    apiClient.post(`/portfolios/${portfolioId}/alerts/${alertId}/ack`),

  dismissAlert: (portfolioId: string, alertId: string) =>
    apiClient.post(`/portfolios/${portfolioId}/alerts/${alertId}/dismiss`),

  // W2.5 — PENDING order confirm flow
  /** Liệt kê lệnh PENDING (chưa khớp) cho portfolio. */
  listPendingOrders: (portfolioId: string) =>
    apiClient.get(`/portfolios/${portfolioId}/real-orders`, {
      params: { status: 'PENDING', limit: 100 },
    }),

  /** Xác nhận lệnh PENDING đã khớp với giá + ngày thực tế. */
  confirmOrderFill: (portfolioId: string, orderId: string, data: { actual_price: number; actual_date: string }) =>
    apiClient.post(`/portfolios/${portfolioId}/orders/${orderId}/confirm-fill`, data),
};

// ─── New AI Interfaces ────────────────────────────────────────────────────────

export interface TPLevel {
  price: number;
  probability: number;
  timeframe_days: number;
  label: string;
}

export interface PositionSizingResult {
  kelly: {
    kelly_fraction: number;
    half_kelly: number;
    recommended_percent: number;
    interpretation: string;
  };
  stats: any;
}

export interface RiskBudgetResult {
  usedRiskVnd: number;
  usedRiskPercent: number;
  maxRiskVnd: number;
  remainingBudget: number;
  positions: any[];
  sectorConcentration: any[];
}

// ─── New AI API Functions ────────────────────────────────────────────────────

/**
 * Gợi ý kích thước vị thế dựa trên Kelly Criterion và thống kê lịch sử
 */
export async function getPositionSizing(portfolioId: string): Promise<PositionSizingResult> {
  const response = await apiClient.post('/ai/position-sizing', { portfolio_id: portfolioId });
  return response.data.data;
}

/**
 * Lấy thông tin ngân sách rủi ro của portfolio
 */
export async function getRiskBudget(portfolioId: string): Promise<RiskBudgetResult> {
  const response = await apiClient.get('/ai/risk-budget', { params: { portfolio_id: portfolioId } });
  return response.data.data;
}

/**
 * Lấy gợi ý tái cân bằng danh mục
 */
export async function getRebalancingSuggestions(portfolioId: string): Promise<any> {
  const response = await apiClient.get('/ai/rebalancing', { params: { portfolio_id: portfolioId } });
  return response.data.data;
}

// ─── Risk Simulation Types ──────────────────────────────────────────────────

export interface VaRResult {
  portfolioVaR: {
    varVnd: number;
    varPercent: number;
    confidenceLevel: number;
    summary: string;
  };
  positionVaRs: Array<{
    symbol: string;
    varVnd: number;
    varPercent: number;
  }>;
}

export interface MonteCarloResult {
  percentileBands: {
    p5: number[];
    p25: number[];
    p50: number[];
    p75: number[];
    p95: number[];
  };
  probabilityOfLoss: number;
  initialValue: number;
}

export interface StressTestScenario {
  dropPercent: number;
  totalImpactVnd: number;
  totalImpactPercent: number;
  positions: Array<{
    symbol: string;
    sector: string;
    beta: number;
    positionValue: number;
    impactVnd: number;
    impactPercent: number;
  }>;
}

export interface StressTestResult {
  scenarios: StressTestScenario[];
}

export interface SectorConcentrationResult {
  sectors: Array<{
    sector: string;
    sectorLabel: string;
    totalValueVnd: number;
    percent: number;
    warningLevel: 'RED' | 'YELLOW' | 'GREEN';
  }>;
  warnings: string[];
  totalPortfolioValue: number;
}

// ─── Risk Simulation API ────────────────────────────────────────────────────

export async function getVaR(portfolioId: string): Promise<VaRResult> {
  const response = await apiClient.get('/ai/var', { params: { portfolio_id: portfolioId } });
  return response.data.data;
}

export async function getMonteCarloSimulation(portfolioId: string): Promise<MonteCarloResult> {
  const response = await apiClient.post('/ai/monte-carlo', { portfolio_id: portfolioId });
  return response.data.data;
}

export async function getStressTest(portfolioId: string, customScenario?: number): Promise<StressTestResult> {
  const body: any = { portfolio_id: portfolioId };
  if (customScenario != null) body.custom_scenario = customScenario;
  const response = await apiClient.post('/ai/stress-test', body);
  return response.data.data;
}

export async function getSectorConcentration(portfolioId: string): Promise<SectorConcentrationResult> {
  const response = await apiClient.get('/ai/sector-concentration', { params: { portfolio_id: portfolioId } });
  return response.data.data;
}

// Export default client
export default apiClient;
