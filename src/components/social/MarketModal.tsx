import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FoodArt } from '../FoodArt';
import type { MarketItem } from '../../types';

export interface MarketModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'shop' | 'cart';
}

const CATEGORIES: Array<'全部' | MarketItem['category']> = [
  '全部',
  '特色食材',
  '手工酱料',
  '创新食谱',
];

export const MarketModal: React.FC<MarketModalProps> = ({
  open,
  onClose,
  initialTab = 'shop',
}) => {
  const {
    marketItems,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    checkoutCart,
  } = useApp();

  const [view, setView] = useState<'shop' | 'cart'>(initialTab);
  const [category, setCategory] = useState<'全部' | MarketItem['category']>('全部');
  const [justOrderedId, setJustOrderedId] = useState<string | null>(null);

  const filteredItems = useMemo(
    () =>
      category === '全部'
        ? marketItems
        : marketItems.filter((item) => item.category === category),
    [category, marketItems]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, c) => sum + c.quantity, 0),
    [cart]
  );

  const cartTotal = useMemo(
    () => Number(cart.reduce((sum, c) => sum + c.item.price * c.quantity, 0).toFixed(2)),
    [cart]
  );

  if (!open) return null;

  const handleCheckout = () => {
    const order = checkoutCart();
    if (order) {
      setJustOrderedId(order.id);
    }
  };

  const handleBuyNow = (item: MarketItem) => {
    addToCart(item);
    setJustOrderedId(null);
    setView('cart');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
      style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[404px] h-[86vh] sm:h-[760px] max-h-[90vh] flex flex-col zf-modal overflow-hidden animate-zf-pop"
        style={{ backgroundColor: 'var(--bg-page)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div
          className="px-4 py-3.5 border-b flex items-center justify-between shrink-0"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border)',
            borderBottomWidth: 'var(--border-w)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 flex items-center justify-center"
              style={{
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--brand)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <Store className="w-4 h-4" />
            </div>
            <div>
              <div className="zf-eyebrow">CURATED MARKET</div>
              <h3 className="text-[15px] font-bold leading-tight zf-display" style={{ color: 'var(--text-primary)' }}>
                掌饭好物市集
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setJustOrderedId(null);
                setView(view === 'shop' ? 'cart' : 'shop');
              }}
              className={`relative px-3 py-1.5 text-[12px] flex items-center gap-1.5 cursor-pointer ${
                view === 'cart' ? 'zf-btn-primary' : 'zf-btn-secondary'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{view === 'cart' ? '回市集' : '购物车'}</span>
              {cartCount > 0 && view === 'shop' && (
                <span
                  className="px-1.5 text-[10px] font-bold zf-num"
                  style={{
                    backgroundColor: 'var(--brand)',
                    color: 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭市集弹窗"
              className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {view === 'shop' ? (
          <>
            {/* 分类分段条 */}
            <div
              className="px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 border-b"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
            >
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1 text-[12px] font-semibold shrink-0 cursor-pointer ${
                      active ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* 商品列表 */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
              {filteredItems.map((item) => (
                <div key={item.id} className="zf-card p-3 flex gap-3">
                  <div className="relative w-24 h-24 shrink-0">
                    <FoodArt kind={item.art} className="w-full h-full" />
                    {item.badge && (
                      <span
                        className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9px] font-bold"
                        style={{
                          backgroundColor: 'var(--brand)',
                          color: 'var(--text-on-brand, #FFFFFF)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <h4
                        className="text-[13.5px] font-bold leading-snug line-clamp-2 zf-display"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.name}
                      </h4>
                      <p
                        className="text-[11px] mt-1 line-clamp-2 leading-relaxed"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {item.description}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                        <span>{item.seller}</span>
                        <span>·</span>
                        <span>已售 {item.sales}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-baseline gap-1.5 zf-num">
                        <span className="text-[15px] font-bold" style={{ color: 'var(--brand)' }}>
                          ¥{item.price.toFixed(1)}
                        </span>
                        {item.originalPrice && (
                          <span className="text-[11px] line-through" style={{ color: 'var(--text-muted)' }}>
                            ¥{item.originalPrice.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer zf-btn-secondary"
                        >
                          加购
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBuyNow(item)}
                          className="px-2.5 py-1 text-[11px] zf-btn-primary cursor-pointer"
                        >
                          下单
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* 底部购物车条 */}
            {cartCount > 0 && (
              <div
                className="px-4 py-3 border-t flex items-center justify-between shrink-0 pb-safe"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border)',
                  borderTopWidth: 'var(--border-w)',
                }}
              >
                <div>
                  <div className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                    购物车共 {cartCount} 件
                  </div>
                  <div className="text-[16px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
                    合计 ¥{cartTotal.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setView('cart')}
                  className="px-5 py-2 text-[13px] zf-btn-primary cursor-pointer"
                >
                  去结算 ({cartCount})
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
              {justOrderedId ? (
                <div className="zf-card p-6 text-center space-y-3 mt-6">
                  <div
                    className="w-12 h-12 mx-auto flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--success-soft)',
                      color: 'var(--success)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <h4 className="text-[16px] font-bold zf-display" style={{ color: 'var(--text-primary)' }}>
                    模拟下单成功
                  </h4>
                  <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    订单号 <span className="font-mono font-bold zf-num">{justOrderedId}</span> 已同步至「我的 → 侧边栏 → 订单」。
                  </p>
                  <div className="flex gap-2 justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setJustOrderedId(null);
                        setView('shop');
                      }}
                      className="px-4 py-2 text-[12px] cursor-pointer zf-btn-secondary"
                    >
                      继续逛市集
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 text-[12px] zf-btn-primary cursor-pointer"
                    >
                      完成返回
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="zf-card p-10 text-center space-y-3">
                  <ShoppingBag className="w-9 h-9 mx-auto opacity-35" style={{ color: 'var(--text-muted)' }} />
                  <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                    购物车空空如也，去市集挑选好食材吧。
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('shop')}
                    className="px-4 py-2 text-[12px] cursor-pointer zf-btn-secondary"
                  >
                    返回市集
                  </button>
                </div>
              ) : (
                cart.map(({ item, quantity }) => (
                  <div key={item.id} className="zf-card p-3 flex items-center gap-3">
                    <FoodArt kind={item.art} className="w-16 h-16 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-[13px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {item.name}
                      </h4>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {item.seller}
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[14px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
                          ¥{(item.price * quantity).toFixed(2)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, -1)}
                            className="w-6 h-6 flex items-center justify-center cursor-pointer zf-btn-secondary"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-[12.5px] font-bold w-5 text-center zf-num" style={{ color: 'var(--text-primary)' }}>
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, 1)}
                            className="w-6 h-6 flex items-center justify-center cursor-pointer zf-btn-secondary"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            aria-label="移除商品"
                            className="w-6 h-6 flex items-center justify-center cursor-pointer ml-1"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && !justOrderedId && (
              <div
                className="px-4 py-3.5 border-t flex items-center justify-between shrink-0 pb-safe"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border)',
                  borderTopWidth: 'var(--border-w)',
                }}
              >
                <div>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    模拟支付（无真实扣费）
                  </span>
                  <div className="text-[17px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
                    ¥{cartTotal.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCheckout}
                  className="px-5 py-2.5 text-[13px] zf-btn-primary cursor-pointer"
                >
                  立即模拟下单
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
