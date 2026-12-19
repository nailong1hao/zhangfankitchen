import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { FoodArt } from '../FoodArt';
import { SubPageHeader } from '../common/SubPageHeader';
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
  const [checkingOut, setCheckingOut] = useState(false);

  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    open,
    onClose,
    disableEscapeClose: checkingOut,
  });

  // 每次重新打开市集时同步初始页签并重置旧订单成功态
  useEffect(() => {
    if (open) {
      setView(initialTab);
      setJustOrderedId(null);
      setCheckingOut(false);
    }
  }, [open, initialTab]);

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

  const handleCheckout = async () => {
    if (checkingOut) return;
    setCheckingOut(true);
    try {
      const order = await Promise.resolve(checkoutCart());
      if (order && order.id) {
        setJustOrderedId(order.id);
      }
    } catch {
      // 错误提示由 AppContext 统一处理，留在购物车页便于重试
    } finally {
      setCheckingOut(false);
    }
  };

  const handleBuyNow = async (item: MarketItem) => {
    try {
      await addToCart(item);
    } catch {
      // 错误提示由 AppContext 统一处理，加购失败时停留在商品页
      return;
    }
    setJustOrderedId(null);
    setView('cart');
  };

  const handleBack = () => {
    if (view === 'cart' && initialTab !== 'cart') {
      setJustOrderedId(null);
      setView('shop');
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={checkingOut ? undefined : onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={view === 'cart' ? '市集购物车' : '掌饭好物市集'}
        tabIndex={-1}
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl outline-none overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <SubPageHeader
          title={view === 'cart' ? '市集购物车' : '掌饭好物市集'}
          onBack={handleBack}
          rightSlot={
            <button
              type="button"
              onClick={() => {
                setJustOrderedId(null);
                setView(view === 'shop' ? 'cart' : 'shop');
              }}
              className={`relative px-3 py-1.5 rounded-full text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                view === 'cart'
                  ? 'bg-[#91A982] text-white'
                  : 'bg-[#E8EFE3] text-[#42483F] hover:bg-[#DCE7D5]'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{view === 'cart' ? '回市集' : '购物车'}</span>
              {cartCount > 0 && view === 'shop' && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#E99A68] text-white text-[10px] font-bold zf-num">
                  {cartCount}
                </span>
              )}
            </button>
          }
        />

        {view === 'shop' ? (
          <>
            {/* 分类分段条 */}
            <div className="px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 bg-[#FAFAF6] border-b border-[#E8EFE3]">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#91A982] text-white shadow-[0_3px_10px_rgba(145,169,130,0.25)]'
                        : 'bg-white text-[#687063] border border-[#E8EFE3] hover:bg-[#E8EFE3]/60'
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
                <div
                  key={item.id}
                  className="bg-white rounded-[20px] p-3 border border-[#E8EFE3] flex gap-3 shadow-[0_3px_12px_rgba(66,72,63,0.035)]"
                >
                  <div className="relative w-24 h-24 rounded-[16px] overflow-hidden shrink-0 bg-[#E8EFE3]">
                    <FoodArt kind={item.art} className="w-full h-full" />
                    {item.badge && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#E99A68] text-white text-[9.5px] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <h4 className="text-[13.5px] font-bold leading-snug line-clamp-2 text-[#42483F]">
                        {item.name}
                      </h4>
                      <p className="text-[11px] mt-1 line-clamp-2 leading-relaxed text-[#8A9185]">
                        {item.description}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[10.5px] text-[#8A9185] zf-num">
                        <span>{item.seller}</span>
                        <span>·</span>
                        <span>已售 {item.sales}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-baseline gap-1.5 zf-num">
                        <span className="text-[15.5px] font-bold text-[#D88246]">
                          ¥{item.price.toFixed(1)}
                        </span>
                        {item.originalPrice && (
                          <span className="text-[11px] line-through text-[#8A9185]">
                            ¥{item.originalPrice.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void addToCart(item).catch(() => {})}
                          className="px-2.5 py-1 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          加购
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBuyNow(item)}
                          className="px-2.5 py-1 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[11px] font-semibold cursor-pointer transition-colors"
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
              <div className="px-4 py-3 border-t border-[#E8EFE3] bg-white flex items-center justify-between shrink-0 pb-safe">
                <div>
                  <div className="text-[11px] text-[#8A9185] zf-num">
                    购物车共 {cartCount} 件
                  </div>
                  <div className="text-[16.5px] font-bold text-[#D88246] zf-num">
                    合计 ¥{cartTotal.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setView('cart')}
                  className="px-5 py-2.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[13px] font-bold cursor-pointer shadow-[0_4px_14px_rgba(145,169,130,0.28)]"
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
                <div className="bg-white rounded-[24px] border border-[#E8EFE3] p-6 text-center space-y-3 mt-6 shadow-[0_4px_16px_rgba(66,72,63,0.04)]">
                  <div className="w-13 h-13 rounded-full mx-auto bg-[#E8EFE3] text-[#6E8760] flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <h4 className="text-[16px] font-bold text-[#42483F]">模拟下单成功</h4>
                  <p className="text-[12.5px] leading-relaxed text-[#687063]">
                    演示订单号 <span className="font-mono font-bold text-[#42483F] zf-num">{justOrderedId}</span> 已同步至「我的 → 侧边栏 → 订单」。
                  </p>
                  <div className="flex gap-2 justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setJustOrderedId(null);
                        setView('shop');
                      }}
                      className="px-4 py-2 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12px] font-semibold cursor-pointer"
                    >
                      继续逛市集
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-full bg-[#91A982] text-white text-[12px] font-semibold cursor-pointer"
                    >
                      完成返回
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="bg-white rounded-[24px] border border-[#E8EFE3] p-10 text-center space-y-3 mt-4">
                  <ShoppingBag className="w-9 h-9 mx-auto text-[#8A9185] opacity-40" />
                  <p className="text-[13px] text-[#8A9185]">
                    购物车空空如也，去市集挑选好食材吧。
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('shop')}
                    className="px-4 py-2 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12px] font-semibold cursor-pointer"
                  >
                    返回市集
                  </button>
                </div>
              ) : (
                cart.map(({ item, quantity }) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-[20px] p-3 border border-[#E8EFE3] flex items-center gap-3"
                  >
                    <FoodArt kind={item.art} className="w-16 h-16 rounded-[14px] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-[13px] font-bold truncate text-[#42483F]">
                        {item.name}
                      </h4>
                      <div className="text-[11px] mt-0.5 text-[#8A9185]">{item.seller}</div>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[14.5px] font-bold text-[#D88246] zf-num">
                          ¥{(item.price * quantity).toFixed(2)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`减少 ${item.name} 数量`}
                            onClick={() => void updateCartQty(item.id, -1).catch(() => {})}
                            className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[12.5px] font-bold w-5 text-center text-[#42483F] zf-num">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`增加 ${item.name} 数量`}
                            onClick={() => void updateCartQty(item.id, 1).catch(() => {})}
                            className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeFromCart(item.id).catch(() => {})}
                            aria-label={`移除 ${item.name}`}
                            className="w-8 h-8 flex items-center justify-center cursor-pointer ml-0.5 text-[#616A5D] hover:text-[#C04832]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && !justOrderedId && (
              <div className="px-4 py-3.5 border-t border-[#E8EFE3] bg-white flex items-center justify-between shrink-0 pb-safe">
                <div>
                  <span className="text-[11px] text-[#616A5D]">合计</span>
                  <div className="text-[17px] font-bold text-[#D88246] zf-num">
                    ¥{cartTotal.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkingOut}
                  onClick={() => void handleCheckout()}
                  className="px-5 py-2.5 rounded-full bg-[#5B7350] hover:bg-[#4B6141] text-white text-[13px] font-bold cursor-pointer disabled:opacity-50 shadow-[0_4px_14px_rgba(91,115,80,0.28)]"
                >
                  {checkingOut ? '正在生成订单…' : '立即模拟下单'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
