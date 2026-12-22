import { describe, it, expect } from 'vitest';
import { resolveOrderStops, type OrderStopsInput } from './orderStops';

const base: OrderStopsInput = {
  entryVnd: 45400, quantity: 300, exchange: 'HOSE', stopType: 'FIXED', stopPrice: '43',
  stopPercent: '', stopMaxLossVnd: '', takeProfitType: '', takeProfitPrice: '', takeProfitPercent: '', takeProfitRR: '',
};
const run = (x: Partial<OrderStopsInput>) => resolveOrderStops({ ...base, ...x });

describe('resolveOrderStops', () => {
  it('giá cố định theo nghìn đồng, nhận cả dấu phẩy', () => {
    expect(run({}).stopLossVnd).toBe(43000);
    expect(run({ stopPrice: '43,5' }).stopLossVnd).toBe(43500);
  });
  it('phần trăm: 45.400 trừ 5% = 43.130, tròn về bước giá 43.150', () => {
    expect(run({ stopType: 'PERCENT', stopPercent: '5' }).stopLossVnd).toBe(43150);
  });
  it('lỗ tối đa 600.000đ cho 300 CP = cách 2.000đ', () => {
    expect(run({ stopType: 'MAX_LOSS', stopMaxLossVnd: '600.000' }).stopLossVnd).toBe(43400);
  });
  it('chốt lời: giá, phần trăm, R:R', () => {
    expect(run({ takeProfitType: 'FIXED', takeProfitPrice: '50' }).takeProfitVnd).toBe(50000);
    expect(run({ takeProfitType: 'PERCENT', takeProfitPercent: '10' }).takeProfitVnd).toBe(49950);
    expect(run({ takeProfitType: 'R_RATIO', takeProfitRR: '2' }).takeProfitVnd).toBe(50200);
  });
  it('không nhập % thì không có SL, không lỗi', () => {
    expect(run({ stopType: 'PERCENT' })).toEqual({ stopLossVnd: null, takeProfitVnd: null, error: null });
  });
  it.each([
    [{ stopPrice: '' }], [{ stopPrice: '43abc' }], [{ stopPrice: '46' }], [{ stopPrice: '43000' }],
    [{ stopType: 'PERCENT', stopPercent: '100' }],
    [{ stopType: 'MAX_LOSS', stopMaxLossVnd: '99.000.000' }],
    [{ takeProfitType: 'FIXED', takeProfitPrice: '40' }],
    [{ stopType: 'PERCENT', takeProfitType: 'R_RATIO', takeProfitRR: '2' }],
  ] as Partial<OrderStopsInput>[][])('báo lỗi, không lưu giá sai: %o', (x) => {
    const r = run(x);
    expect(r.error).toBeTruthy();
    expect(r.stopLossVnd).toBeNull();
  });
});
