import { io, Socket } from 'socket.io-client';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:3000';

type Listener = (...args: any[]) => void;

/** Sau số lần thử này mà vẫn chưa nối được thì hiện banner "Mất kết nối". Vẫn thử tiếp mãi. */
const ATTEMPTS_BEFORE_BANNER = 2;

class WebSocketService {
  private socket: Socket | null = null;
  private failedAttempts = 0;
  private bannerShown = false;

  // Giữ ở đây chứ không chỉ trên socket: mỗi lần nối lại, server quên hết các phòng đã vào,
  // và component con đăng ký listener trước khi MainApp kịp gọi connect().
  private listeners = new Map<string, Set<Listener>>();
  private portfolios = new Set<string>();
  private symbols = new Set<string>();

  /**
   * Connect to WebSocket server
   */
  connect() {
    const token = localStorage.getItem('auth_token');
    if (!token) return;

    this.closeSocket();
    this.socket = io(WS_URL, {
      auth: { token },
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 30000,
      reconnectionAttempts: Infinity,
      timeout: 10000,
    });

    this.setupEventListeners(this.socket);
  }

  private setupEventListeners(socket: Socket) {
    this.listeners.forEach((callbacks, event) => {
      callbacks.forEach((cb) => socket.on(event, cb));
    });

    socket.on('connect', () => {
      this.failedAttempts = 0;
      this.portfolios.forEach((id) => socket.emit('subscribe_portfolio', id));
      this.symbols.forEach((symbol) => socket.emit('subscribe_symbol', symbol));
      if (this.bannerShown) {
        this.bannerShown = false;
        window.dispatchEvent(new CustomEvent('ws:reconnected'));
      }
    });

    socket.on('disconnect', (reason) => {
      // Server chủ động ngắt (ví dụ khởi động lại) thì socket.io không tự nối lại.
      if (reason === 'io server disconnect') socket.connect();
    });

    socket.on('connect_error', (err: Error) => {
      // MDI-02: BE từ chối token → không thử lại, để App đăng xuất.
      if (err?.message === 'UNAUTHENTICATED' || err?.message === 'INVALID_TOKEN') {
        console.warn('WebSocket: Authentication failed, logging out.');
        this.disconnect();
        window.dispatchEvent(new CustomEvent('ws:unauthenticated', { detail: { reason: err.message } }));
        return;
      }

      this.failedAttempts++;
      if (this.failedAttempts === 1) {
        console.warn('WebSocket: chưa kết nối được server, sẽ tự thử lại.');
      }
      if (this.failedAttempts >= ATTEMPTS_BEFORE_BANNER && !this.bannerShown) {
        this.bannerShown = true;
        window.dispatchEvent(new CustomEvent('ws:disconnected'));
      }
    });
  }

  /**
   * Subscribe to portfolio updates
   */
  subscribeToPortfolio(portfolioId: string) {
    this.portfolios.add(portfolioId);
    if (this.socket?.connected) this.socket.emit('subscribe_portfolio', portfolioId);
  }

  /**
   * Unsubscribe from portfolio updates
   */
  unsubscribeFromPortfolio(portfolioId: string) {
    this.portfolios.delete(portfolioId);
    if (this.socket?.connected) this.socket.emit('unsubscribe_portfolio', portfolioId);
  }

  /**
   * Subscribe to symbol price updates
   */
  subscribeToSymbol(symbol: string) {
    this.symbols.add(symbol);
    if (this.socket?.connected) this.socket.emit('subscribe_symbol', symbol);
  }

  /**
   * Unsubscribe from symbol price updates
   */
  unsubscribeFromSymbol(symbol: string) {
    this.symbols.delete(symbol);
    if (this.socket?.connected) this.socket.emit('unsubscribe_symbol', symbol);
  }

  /**
   * Listen to price updates
   */
  onPriceUpdate(callback: (data: any) => void) {
    this.on('price_update', callback);
  }

  /**
   * Listen to risk updates
   */
  onRiskUpdate(callback: (data: any) => void) {
    this.on('risk_update', callback);
  }

  /**
   * Listen to notifications
   */
  onNotification(callback: (data: any) => void) {
    this.on('notification', callback);
  }

  /**
   * Listen to market updates
   */
  onMarketUpdate(callback: (data: any) => void) {
    this.on('market_update', callback);
  }

  /**
   * Listen to trade alerts (price alerts triggered, SL/TP approaching)
   */
  onTradeAlert(callback: (data: any) => void) {
    this.on('trade_alert', callback);
  }

  /**
   * Listen to dynamic SL updates (cả uppercase và lowercase event)
   */
  onDynamicSLUpdate(callback: (data: any) => void) {
    this.on('DYNAMIC_SL_UPDATE', callback);
    this.on('dynamic_sl_update', callback);
  }

  /**
   * Listen to portfolio_update events (covers ai_position_review, dynamic_sl_updated, etc.)
   */
  onPortfolioUpdate(callback: (data: any) => void) {
    this.on('portfolio_update', callback);
  }

  offPortfolioUpdate(callback: (data: any) => void) {
    this.off('portfolio_update', callback);
  }

  /**
   * Generic on listener
   */
  on(event: string, callback: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    const callbacks = this.listeners.get(event)!;
    if (callbacks.has(callback)) return;
    callbacks.add(callback);
    this.socket?.on(event, callback);
  }

  /**
   * Remove listener for an event. If callback provided, removes only that listener.
   */
  off(event: string, callback?: Listener) {
    if (callback) {
      this.listeners.get(event)?.delete(callback);
      this.socket?.off(event, callback);
      return;
    }
    // Chỉ gỡ listener đã đăng ký qua service, không đụng listener nội bộ.
    this.listeners.get(event)?.forEach((cb) => this.socket?.off(event, cb));
    this.listeners.delete(event);
  }

  private closeSocket() {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.failedAttempts = 0;
  }

  /** Ngắt hẳn (đăng xuất). Listener và phòng do component tự gỡ khi unmount. */
  disconnect() {
    this.closeSocket();
    this.bannerShown = false;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.socket?.connected || false;
  }
}

// Export singleton instance
const wsService = new WebSocketService();
export default wsService;
