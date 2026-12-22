import { snapToTickVnd, type Exchange } from './vnStockRules';

export type StopType = 'FIXED' | 'PERCENT' | 'MAX_LOSS';
export type TakeProfitKind = 'FIXED' | 'PERCENT' | 'R_RATIO' | '';

export interface OrderStopsInput {
  entryVnd: number;
  quantity: number | null;
  exchange?: Exchange;
  stopType: StopType;
  /** Giá theo nghìn đồng, như ô nhập trên màn Đặt lệnh (43 = 43.000đ) */
  stopPrice: string;
  stopPercent: string;
  stopMaxLossVnd: string;
  takeProfitType: TakeProfitKind;
  takeProfitPrice: string;
  takeProfitPercent: string;
  takeProfitRR: string;
}

export interface OrderStops {
  stopLossVnd: number | null;
  takeProfitVnd: number | null;
  error: string | null;
}

/** "43,5" và "43.5" đều là 43.5; chữ lẫn vào thì NaN (không đọc nửa vời như parseFloat). */
const toNumber = (s: string) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));
/** Tiền đồng: bỏ dấu ngăn nghìn "1.000.000" / "1,000,000". */
const toVndAmount = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/[.,\s]/g, '')));

/** Đổi ô nhập cắt lỗ / chốt lời của lệnh MUA thành giá VND để lưu vào vị thế. */
export function resolveOrderStops(i: OrderStopsInput): OrderStops {
  const fail = (error: string): OrderStops => ({ stopLossVnd: null, takeProfitVnd: null, error });
  const ex = i.exchange || 'HOSE';
  const ok = (n: number) => Number.isFinite(n) && n > 0;

  let sl: number | null = null;
  if (i.stopType === 'FIXED') {
    const p = toNumber(i.stopPrice);
    if (!ok(p)) return fail('Nhập giá dừng lỗ hợp lệ.');
    sl = Math.round(p * 1000);
  } else if (i.stopType === 'PERCENT' && i.stopPercent.trim()) {
    const p = toNumber(i.stopPercent);
    if (!ok(p) || p >= 100) return fail('Nhập % dừng lỗ hợp lệ.');
    sl = snapToTickVnd(i.entryVnd * (1 - p / 100), ex);
  } else if (i.stopType === 'MAX_LOSS' && i.stopMaxLossVnd.trim()) {
    const loss = toVndAmount(i.stopMaxLossVnd);
    if (!ok(loss) || !i.quantity) return fail('Nhập số tiền lỗ tối đa hợp lệ.');
    // Làm tròn lên để không lỗ quá số tiền đã nhập.
    sl = snapToTickVnd(i.entryVnd - loss / i.quantity, ex, 'up');
    if (sl <= 0) return fail('Lỗ tối đa lớn hơn giá trị lệnh.');
  }
  if (sl != null && sl >= i.entryVnd) return fail('Dừng lỗ phải thấp hơn giá vào khi MUA.');

  let tp: number | null = null;
  if (i.takeProfitType === 'FIXED' && i.takeProfitPrice.trim()) {
    const p = toNumber(i.takeProfitPrice);
    if (!ok(p)) return fail('Nhập giá chốt lời hợp lệ.');
    tp = Math.round(p * 1000);
  } else if (i.takeProfitType === 'PERCENT' && i.takeProfitPercent.trim()) {
    const p = toNumber(i.takeProfitPercent);
    if (!ok(p)) return fail('Nhập % chốt lời hợp lệ.');
    tp = snapToTickVnd(i.entryVnd * (1 + p / 100), ex);
  } else if (i.takeProfitType === 'R_RATIO' && i.takeProfitRR.trim()) {
    const r = toNumber(i.takeProfitRR);
    if (!ok(r)) return fail('Nhập tỷ lệ R:R hợp lệ.');
    if (sl == null) return fail('Chốt lời theo R:R cần có dừng lỗ.');
    tp = snapToTickVnd(i.entryVnd + r * (i.entryVnd - sl), ex);
  }
  if (tp != null && tp <= i.entryVnd) return fail('Chốt lời phải cao hơn giá vào khi MUA.');

  return { stopLossVnd: sl, takeProfitVnd: tp, error: null };
}
