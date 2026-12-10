import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileEdit,
  Headphones,
  HeartHandshake,
  LogOut,
  Minus,
  Package,
  Palette,
  Plus,
  QrCode,
  ScanLine,
  Settings,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FoodArt } from '../FoodArt';
import type { DraftItem } from '../../types';

export type DrawerSubPanel =
  | null
  | 'friends'
  | 'drafts'
  | 'history'
  | 'orders'
  | 'cart'
  | 'guidelines'
  | 'scan'
  | 'help';

export interface MeDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: (mode: 'personalization' | 'system') => void;
  onEditDraft: (draft: DraftItem) => void;
  onOpenMarket: () => void;
  initialSubPanel?: DrawerSubPanel;
}

export const MeDrawer: React.FC<MeDrawerProps> = ({
  open,
  onClose,
  onOpenSettings,
  onEditDraft,
  onOpenMarket,
  initialSubPanel = null,
}) => {
  const {
    profile,
    currentTheme,
    currentUiStyle,
    drafts,
    deleteDraft,
    recentRecipeIds,
    getRecipeById,
    orders,
    cart,
    updateCartQty,
    removeFromCart,
    checkoutCart,
    toggleFriend,
    addFriendBySearch,
    addFridgeItem,
    navigate,
    showToast,
    authUser,
    logout,
  } = useApp();

  const [subPanel, setSubPanel] = useState<DrawerSubPanel>(initialSubPanel);
  const [friendQuery, setFriendQuery] = useState('');

  React.useEffect(() => {
    if (open) {
      setSubPanel(initialSubPanel);
    }
  }, [open, initialSubPanel]);

  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);
  const cartTotal = useMemo(
    () => Number(cart.reduce((s, c) => s + c.item.price * c.quantity, 0).toFixed(2)),
    [cart]
  );

  const recentRecipes = useMemo(
    () =>
      recentRecipeIds
        .map((id) => getRecipeById(id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r)),
    [recentRecipeIds, getRecipeById]
  );

  if (!open) return null;

  const menuItems = [
    {
      key: 'personalization',
      label: '个性化设置',
      icon: Palette,
      badge: `${currentUiStyle.name.slice(0, 2)} · ${currentTheme.name}`,
      dotColor: currentTheme.preview.brand,
      onClick: () => {
        onClose();
        onOpenSettings('personalization');
      },
    },
    {
      key: 'friends',
      label: '添加好友',
      icon: UserPlus,
      badge: `${profile.friendsCount}`,
      onClick: () => setSubPanel('friends'),
    },
    {
      key: 'drafts',
      label: '我的草稿',
      icon: FileEdit,
      badge: drafts.length > 0 ? `${drafts.length}` : undefined,
      onClick: () => setSubPanel('drafts'),
    },
    {
      key: 'history',
      label: '浏览记录',
      icon: Clock,
      badge: recentRecipes.length > 0 ? `${recentRecipes.length}` : undefined,
      onClick: () => setSubPanel('history'),
    },
    {
      key: 'orders',
      label: '订单',
      icon: Package,
      badge: orders.length > 0 ? `${orders.length}` : undefined,
      onClick: () => setSubPanel('orders'),
    },
    {
      key: 'cart',
      label: '购物车',
      icon: ShoppingCart,
      badge: cartCount > 0 ? `${cartCount}` : undefined,
      highlightBadge: cartCount > 0,
      onClick: () => setSubPanel('cart'),
    },
    {
      key: 'guidelines',
      label: '社区公约',
      icon: HeartHandshake,
      onClick: () => setSubPanel('guidelines'),
    },
  ];

  const handleSearchAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendQuery.trim()) return;
    addFriendBySearch(friendQuery);
    setFriendQuery('');
  };

  const handleCheckoutFromDrawer = () => {
    const order = checkoutCart();
    if (order) {
      setSubPanel('orders');
    }
  };

  const renderSubPanelContent = () => {
    switch (subPanel) {
      case 'friends':
        return (
          <div className="space-y-4">
            <form onSubmit={handleSearchAddFriend} className="flex gap-2">
              <input
                type="text"
                value={friendQuery}
                onChange={(e) => setFriendQuery(e.target.value)}
                placeholder="输入昵称或 ID（如 ZF8821）"
                className="flex-1 px-3 py-2 text-[13px] zf-input"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-[12px] zf-btn-primary cursor-pointer shrink-0"
              >
                添加
              </button>
            </form>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="zf-eyebrow">RECOMMENDED</span>
                <span className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                  已加 {profile.friendsCount} 位好友
                </span>
              </div>
              <div className="space-y-2.5">
                {profile.friends.map((frd) => (
                  <div key={frd.id} className="zf-card p-3 flex items-center gap-3">
                    <span
                      className="w-9 h-9 flex items-center justify-center text-base shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-soft)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      {frd.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {frd.nickname}
                        </span>
                        <span className="zf-chip px-1.5 py-0.5 text-[10px] shrink-0">
                          {frd.personaLabel}
                        </span>
                      </div>
                      <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {frd.bio}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFriend(frd.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer ${
                        frd.isAdded ? 'zf-btn-secondary' : 'zf-btn-primary'
                      }`}
                    >
                      {frd.isAdded ? '已是好友' : '+ 好友'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'drafts':
        return drafts.length === 0 ? (
          <div className="zf-card p-8 text-center space-y-2">
            <FileEdit className="w-8 h-8 mx-auto opacity-35" style={{ color: 'var(--text-muted)' }} />
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              暂无未发布草稿，随时将做饭灵感暂存于此。
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {drafts.map((dr) => (
              <div key={dr.id} className="zf-card p-3 flex gap-3">
                <FoodArt kind={dr.art} className="w-16 h-16 shrink-0" />
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
                    {dr.title}
                  </h4>
                  <p className="text-[11px] line-clamp-2 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {dr.content}
                  </p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                      {dr.savedAt}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          deleteDraft(dr.id);
                          showToast('草稿已删除', 'info');
                        }}
                        className="p-1.5 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label="删除草稿"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditDraft(dr);
                        }}
                        className="px-2.5 py-1 text-[11px] zf-btn-primary cursor-pointer"
                      >
                        继续发布
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        );

      case 'history':
        return recentRecipes.length === 0 ? (
          <div className="zf-card p-8 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            暂无食谱浏览记录。
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentRecipes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onClose();
                  navigate({ name: 'recipe-learn', recipeId: r.id });
                }}
                className="w-full zf-card p-2.5 flex items-center gap-3 text-left cursor-pointer"
              >
                <FoodArt kind={r.art} className="w-16 h-14 shrink-0" />
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
                    {r.name}
                  </h4>
                  <p className="text-[11px] truncate mt-0.5 zf-num" style={{ color: 'var(--text-muted)' }}>
                    {r.cookTime} 分钟 · {r.difficulty} · {r.calories} kcal
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
              </button>
            ))}
          </div>
        );

      case 'orders':
        return orders.length === 0 ? (
          <div className="zf-card p-8 text-center space-y-3">
            <Package className="w-8 h-8 mx-auto opacity-35" style={{ color: 'var(--text-muted)' }} />
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              还没有市集订单，去社区市集挑选特色好物吧。
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMarket();
              }}
              className="px-4 py-2 text-[12px] zf-btn-primary cursor-pointer"
            >
              前往掌饭市集
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((ord) => (
              <div key={ord.id} className="zf-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-semibold zf-num" style={{ color: 'var(--text-secondary)' }}>
                    NO. {ord.id}
                  </span>
                  <span
                    className="px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      borderRadius: 'var(--r-chip)',
                      backgroundColor: 'var(--success-soft)',
                      color: 'var(--success)',
                    }}
                  >
                    {ord.status}
                  </span>
                </div>
                <div className="space-y-2">
                  {ord.items.map(({ item, quantity }) => (
                    <div key={item.id} className="flex items-center gap-2.5">
                      <FoodArt kind={item.art} className="w-11 h-11 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {item.name}
                        </div>
                        <div className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                          ¥{item.price.toFixed(1)} × {quantity}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div
                  className="pt-2 border-t flex items-center justify-between text-[12px]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="zf-num" style={{ color: 'var(--text-muted)' }}>
                    {ord.createdAt}
                  </span>
                  <span className="font-bold zf-num" style={{ color: 'var(--brand)' }}>
                    实付 ¥{ord.total.toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        );

      case 'cart':
        return cart.length === 0 ? (
          <div className="zf-card p-8 text-center space-y-3">
            <ShoppingCart className="w-8 h-8 mx-auto opacity-35" style={{ color: 'var(--text-muted)' }} />
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              购物车暂无商品，前往市集浏览手工酱料与食材。
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMarket();
              }}
              className="px-4 py-2 text-[12px] zf-btn-primary cursor-pointer"
            >
              前往市集
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {cart.map(({ item, quantity }) => (
              <div key={item.id} className="zf-card p-3 flex items-center gap-2.5">
                <FoodArt kind={item.art} className="w-14 h-14 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {item.name}
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[13px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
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
                      <span className="text-[12px] font-bold w-4 text-center zf-num">{quantity}</span>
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
                        className="p-1 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="zf-card p-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                  共 {cartCount} 件商品
                </div>
                <div className="text-[16px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
                  ¥{cartTotal.toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCheckoutFromDrawer}
                className="px-4 py-2 text-[12.5px] zf-btn-primary cursor-pointer"
              >
                模拟结算
              </button>
            </div>
          </div>
        );

      case 'guidelines':
        return (
          <div className="space-y-3">
            <div
              className="zf-card p-4 space-y-1.5"
              style={{ borderLeft: '3px solid var(--brand)' }}
            >
              <div className="zf-eyebrow">COMMUNITY CHARTER</div>
              <div className="text-[15px] font-bold zf-display" style={{ color: 'var(--text-primary)' }}>
                掌饭小厨「鼓励不攀比」社区公约
              </div>
              <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                厨房不是竞技场，而是每天照顾好自己的小小避风港。无论新手试手还是日常三餐，都值得尊重与喝彩。
              </p>
            </div>

            {[
              {
                num: '01',
                title: '拥抱真实烟火，拒绝摆盘焦虑',
                desc: '哪怕煎蛋碎了或焦糖略苦，也欢迎发进「#翻车互助」，大家一起分享补救妙招。',
              },
              {
                num: '02',
                title: '友善反馈，多送温暖鼓励',
                desc: '每一顿亲手完成的饭菜都倾注了时间，提出建议时保持真诚克制与善意。',
              },
              {
                num: '03',
                title: '珍惜食材，倡导零浪费厨房',
                desc: '善用冰箱保质期提醒与余料搭配，把边角食材做成惊喜晚餐。',
              },
              {
                num: '04',
                title: '尊重原创与下厨安全提示',
                desc: '分享创意味道注明灵感来源，遇到热油与蒸汽步骤不忘提醒新手防烫。',
              },
            ].map((rule) => (
              <div key={rule.num} className="zf-card p-3.5 flex gap-3">
                <span className="text-[12px] font-bold zf-num shrink-0" style={{ color: 'var(--brand)' }}>
                  {rule.num}
                </span>
                <div>
                  <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    {rule.title}
                  </div>
                  <p className="text-[11.5px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {rule.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        );

      case 'scan':
        return (
          <div className="space-y-4">
            <div
              className="p-6 text-center space-y-3"
              style={{
                backgroundColor: 'var(--surface-contrast)',
                color: 'var(--surface-contrast-text)',
                borderRadius: 'var(--r-card)',
              }}
            >
              <div
                className="w-36 h-36 mx-auto border border-dashed flex flex-col items-center justify-center gap-2"
                style={{
                  borderColor: 'color-mix(in srgb, var(--surface-contrast-text) 45%, transparent)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <QrCode className="w-12 h-12 opacity-90" />
                <span className="text-[10.5px] opacity-75">对准条码或好友名片</span>
              </div>
              <p className="text-[11px] opacity-70">支持演示扫描入库与扫码加好友</p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  addFridgeItem({
                    name: '有机贝贝南瓜',
                    category: '鲜蔬',
                    emoji: '🎃',
                    quantity: '1个 (约450g)',
                    remainingDays: 6,
                    inputType: 'fresh',
                  });
                  onClose();
                }}
                className="w-full py-2.5 text-[12.5px] zf-btn-primary cursor-pointer"
              >
                模拟扫码：录入「有机贝贝南瓜」进冰箱
              </button>
              <button
                type="button"
                onClick={() => {
                  addFriendBySearch('扫码饭搭子小北');
                  setSubPanel('friends');
                }}
                className="w-full py-2.5 text-[12.5px] zf-btn-secondary cursor-pointer"
              >
                模拟扫码：添加好友「扫码饭搭子小北」
              </button>
            </div>
          </div>
        );

      case 'help':
        return (
          <div className="space-y-2.5">
            {[
              {
                q: '如何切换 4 种界面风格与 6 套主题色盘（含暗色模式）？',
                a: '在「我的 → 右上角 ≡ → 个性化设置」或首页右上角快捷外观浮层中，可实时切换现代柔光 / 杂志编辑 / 器物轻奢 / 瑞士直角风格，以及晴空微光、午夜琉璃（暗色）与 4 套低饱和冷暖色盘。',
              },
              {
                q: '小厨 AI 助手需要配置 API 吗？',
                a: '无需任何配置，后端已内置 GLM 小厨路由开箱即用，会读取你的冰箱库存与口味偏好；也可在「设置」填入自定义 OpenAI 兼容接口通过后端代理转发。',
              },
              {
                q: '怎么告别食谱里的“少许盐、适量油”？',
                a: '食谱学习页内置动态人数换算与新手瓷勺/盐勺量化单位，一步一读避免翻车。',
              },
            ].map((faq) => (
              <div key={faq.q} className="zf-card p-3.5">
                <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {faq.q}
                </div>
                <p className="text-[11.5px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {faq.a}
                </p>
              </div>
            ))}

            <button
              type="button"
              onClick={() => {
                onClose();
                navigate({ name: 'assistant', initialPrompt: '你好小厨，能介绍一下掌饭小厨怎么用吗？' });
              }}
              className="w-full py-2.5 text-[13px] zf-btn-primary cursor-pointer"
            >
              召唤小厨在线解答
            </button>
          </div>
        );

      default:
        return null;
    }
  };

  const subPanelTitles: Record<Exclude<DrawerSubPanel, null>, string> = {
    friends: '添加好友',
    drafts: '我的草稿',
    history: '浏览记录',
    orders: '我的订单',
    cart: '我的购物车',
    guidelines: '社区公约',
    scan: '扫一扫',
    help: '帮助与客服',
  };

  return (
    <div
      className="absolute inset-0 z-40 flex justify-end animate-zf-fade"
      style={{ backgroundColor: 'rgba(20, 18, 16, 0.42)' }}
      onClick={onClose}
    >
      {/* 右侧滑出抽屉（保留左侧半透明主页边缘） */}
      <aside
        aria-label="我的侧边栏菜单"
        className="w-[82%] max-w-[322px] h-full flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderLeft: 'var(--border-w) solid var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {subPanel ? (
          <div className="flex-1 flex flex-col min-h-0" style={{ backgroundColor: 'var(--bg-page)' }}>
            <div
              className="px-4 py-3.5 pt-safe border-b flex items-center justify-between shrink-0"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border)',
                borderBottomWidth: 'var(--border-w)',
              }}
            >
              <button
                type="button"
                onClick={() => setSubPanel(null)}
                className="px-2 py-1 text-[12px] font-semibold flex items-center gap-0.5 cursor-pointer zf-btn-secondary"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                返回
              </button>
              <h3 className="text-[14px] font-bold zf-display" style={{ color: 'var(--text-primary)' }}>
                {subPanelTitles[subPanel]}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭抽屉"
                className="w-7 h-7 flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 no-scrollbar pb-safe">
              {renderSubPanelContent()}
            </div>
          </div>
        ) : (
          <>
            {/* 顶部精简名片 */}
            <div
              className="px-5 pt-safe pb-4 border-b flex items-center justify-between shrink-0"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                borderBottomWidth: 'var(--border-w)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 flex items-center justify-center text-xl shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    border: 'var(--border-w) solid var(--border-strong)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  {profile.avatarEmoji}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
                    {profile.nickname}
                  </div>
                  <div className="text-[11px] flex items-center gap-1.5 mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                    <span
                      className="w-2 h-2 shrink-0 inline-block"
                      style={{ backgroundColor: currentTheme.preview.brand }}
                    />
                    <span className="truncate">
                      {currentUiStyle.name} · {currentTheme.name}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭侧边栏"
                className="w-8 h-8 flex items-center justify-center cursor-pointer shrink-0 zf-btn-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 7 项核心功能列表（细线分隔） */}
            <div className="flex-1 overflow-y-auto px-4 py-2 no-scrollbar">
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onClick}
                      className="w-full flex items-center justify-between py-3.5 px-1 transition-colors cursor-pointer text-left"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-8 h-8 flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'var(--bg-soft)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--r-btn)',
                          }}
                        >
                          <Icon className="w-[16px] h-[16px]" strokeWidth={1.8} />
                        </div>
                        <span className="text-[13.5px] font-semibold truncate">{item.label}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {item.dotColor && (
                          <span
                            className="w-2 h-2 inline-block"
                            style={{ backgroundColor: item.dotColor }}
                          />
                        )}
                        {item.badge && (
                          <span
                            className="text-[10.5px] px-1.5 py-0.5 font-semibold zf-num max-w-[104px] truncate"
                            style={{
                              borderRadius: 'var(--r-chip)',
                              backgroundColor: item.highlightBadge ? 'var(--brand)' : 'var(--bg-soft)',
                              color: item.highlightBadge ? 'var(--text-on-brand, #FFFFFF)' : 'var(--text-secondary)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 退出登录 / 切换账号 */}
              <div className="pt-2 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    logout();
                  }}
                  className="w-full py-2.5 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    borderRadius: 'var(--r-btn)',
                    backgroundColor: 'var(--danger-soft)',
                    color: 'var(--danger)',
                    border: 'var(--border-w) solid var(--danger)',
                  }}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>退出登录 / 切换账号{authUser ? ` (${authUser.username})` : ''}</span>
                </button>
              </div>
            </div>

            {/* 底部 3 个快捷入口：扫一扫 / 帮助与客服 / 设置 */}
            <div
              className="px-3 py-3 pb-safe border-t grid grid-cols-3 divide-x shrink-0"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                borderTopWidth: 'var(--border-w)',
              }}
            >
              <button
                type="button"
                onClick={() => setSubPanel('scan')}
                className="flex flex-col items-center gap-1.5 py-1.5 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ScanLine className="w-[18px] h-[18px]" strokeWidth={1.8} style={{ color: 'var(--text-primary)' }} />
                <span className="text-[11px] font-medium">扫一扫</span>
              </button>

              <button
                type="button"
                onClick={() => setSubPanel('help')}
                className="flex flex-col items-center gap-1.5 py-1.5 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Headphones className="w-[18px] h-[18px]" strokeWidth={1.8} style={{ color: 'var(--text-primary)' }} />
                <span className="text-[11px] font-medium">帮助与客服</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings('system');
                }}
                className="flex flex-col items-center gap-1.5 py-1.5 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Settings className="w-[18px] h-[18px]" strokeWidth={1.8} style={{ color: 'var(--text-primary)' }} />
                <span className="text-[11px] font-medium">设置</span>
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
};
