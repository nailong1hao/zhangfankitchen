import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Clock,
  FileEdit,
  Headphones,
  HeartHandshake,
  LogOut,
  Mail,
  Minus,
  Package,
  Plus,
  QrCode,
  ScanLine,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { FoodArt } from '../FoodArt';
import { SubPageHeader } from '../common/SubPageHeader';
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
    openDmWith,
    navigate,
    showToast,
    authUser,
    logout,
  } = useApp();

  const [subPanel, setSubPanel] = useState<DrawerSubPanel>(initialSubPanel);
  const [friendQuery, setFriendQuery] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  const dialogRef = useDialogAccessibility<HTMLElement>({
    open,
    onClose: () => {
      if (subPanel) {
        setSubPanel(null);
      } else {
        onClose();
      }
    },
  });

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
      label: '口味与交互偏好',
      icon: SlidersHorizontal,
      badge: `${profile.spiceLevel} · ${profile.defaultServings}人`,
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
      label: '我的订单',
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
    void addFriendBySearch(friendQuery)
      .then(() => setFriendQuery(''))
      .catch(() => {});
  };

  const handleCheckoutFromDrawer = async () => {
    if (checkingOut) return;
    setCheckingOut(true);
    try {
      const order = await Promise.resolve(checkoutCart());
      if (order) {
        setSubPanel('orders');
      }
    } catch {
      // 保留购物车便于重试
    } finally {
      setCheckingOut(false);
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
                placeholder="输入厨友昵称或编号"
                className="flex-1 px-3.5 py-2 rounded-full bg-white border border-[#E8EFE3] focus:border-[#91A982] text-[12.5px] text-[#42483F] outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[#5B7350] text-white text-[12px] font-semibold cursor-pointer shrink-0"
              >
                添加
              </button>
            </form>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-bold text-[#526A46]">
                  好友与推荐
                </span>
                <span className="text-[11px] text-[#616A5D] zf-num">
                  已加 {profile.friendsCount} 位好友
                </span>
              </div>
              <div className="space-y-2.5">
                {profile.friends.map((frd) => (
                  <div
                    key={frd.id}
                    className="bg-white rounded-[18px] p-3 border border-[#E8EFE3] flex items-center gap-2.5"
                  >
                    <span className="w-10 h-10 rounded-full bg-[#E8EFE3] flex items-center justify-center text-base shrink-0">
                      {frd.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-bold text-[#42483F] truncate">
                          {frd.nickname}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[9.5px] font-semibold shrink-0">
                          {frd.personaLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8A9185] truncate mt-0.5">{frd.bio}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          openDmWith(frd.nickname, frd.avatar);
                        }}
                        aria-label={`给 ${frd.nickname} 发私信`}
                        className="w-7 h-7 rounded-full bg-[#FDF1E8] text-[#D88246] flex items-center justify-center cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleFriend(frd.id).catch(() => {})}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                          frd.isAdded
                            ? 'bg-[#E8EFE3] text-[#5B7350]'
                            : 'bg-[#91A982] text-white'
                        }`}
                      >
                        {frd.isAdded ? '已是好友' : '+ 好友'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'drafts':
        return drafts.length === 0 ? (
          <div className="bg-white rounded-[20px] p-8 border border-[#E8EFE3] text-center space-y-2">
            <FileEdit className="w-8 h-8 mx-auto text-[#8A9185] opacity-40" />
            <p className="text-[12.5px] text-[#8A9185]">
              暂无未发布草稿，随时将做饭灵感暂存于此。
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {drafts.map((dr) => (
              <div
                key={dr.id}
                className="bg-white rounded-[18px] p-3 border border-[#E8EFE3] flex gap-3"
              >
                <FoodArt kind={dr.art} className="w-16 h-16 rounded-[14px] shrink-0" />
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13px] font-bold truncate text-[#42483F]">{dr.title}</h4>
                  <p className="text-[11px] line-clamp-2 mt-0.5 text-[#8A9185]">{dr.content}</p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[10px] text-[#8A9185] zf-num">{dr.savedAt}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void deleteDraft(dr.id)
                            .then(() => showToast('草稿已删除', 'info'))
                            .catch(() => {});
                        }}
                        className="p-1.5 cursor-pointer text-[#8A9185] hover:text-[#D96B52]"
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
                        className="px-2.5 py-1 rounded-full bg-[#91A982] text-white text-[11px] font-semibold cursor-pointer"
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
          <div className="bg-white rounded-[20px] p-8 border border-[#E8EFE3] text-center text-[12.5px] text-[#8A9185]">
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
                className="w-full bg-white rounded-[18px] p-2.5 border border-[#E8EFE3] flex items-center gap-3 text-left cursor-pointer hover:border-[#91A982]/60 transition-colors"
              >
                <FoodArt kind={r.art} className="w-16 h-14 rounded-[12px] shrink-0" />
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13px] font-bold truncate text-[#42483F]">{r.name}</h4>
                  <p className="text-[11px] truncate mt-0.5 text-[#616A5D] zf-num">
                    {r.cookTime} 分钟 · {r.difficulty} · {r.calories} 千卡
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#8A9185] shrink-0" />
              </button>
            ))}
          </div>
        );

      case 'orders':
        return orders.length === 0 ? (
          <div className="bg-white rounded-[20px] p-8 border border-[#E8EFE3] text-center space-y-3">
            <Package className="w-8 h-8 mx-auto text-[#8A9185] opacity-40" />
            <p className="text-[12.5px] text-[#8A9185]">
              还没有市集订单，去好物市集挑选特色食材吧。
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMarket();
              }}
              className="px-4 py-2 rounded-full bg-[#91A982] text-white text-[12px] font-semibold cursor-pointer"
            >
              前往掌饭市集
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="bg-white rounded-[18px] p-3.5 border border-[#E8EFE3] space-y-2.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-semibold text-[#5B6356] zf-num">
                    订单号 {ord.id}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[10px] font-bold">
                    {ord.status}
                  </span>
                </div>
                <div className="space-y-2">
                  {ord.items.map(({ item, quantity }) => (
                    <div key={item.id} className="flex items-center gap-2.5">
                      <FoodArt kind={item.art} className="w-11 h-11 rounded-[12px] shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] font-semibold truncate text-[#42483F]">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#8A9185] zf-num">
                          ¥{item.price.toFixed(1)} × {quantity}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-[#E8EFE3] flex items-center justify-between text-[12px]">
                  <span className="text-[#8A9185] zf-num">{ord.createdAt}</span>
                  <span className="font-bold text-[#D88246] zf-num">
                    实付 ¥{ord.total.toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        );

      case 'cart':
        return cart.length === 0 ? (
          <div className="bg-white rounded-[20px] p-8 border border-[#E8EFE3] text-center space-y-3">
            <ShoppingCart className="w-8 h-8 mx-auto text-[#8A9185] opacity-40" />
            <p className="text-[12.5px] text-[#8A9185]">
              购物车暂无商品，前往市集浏览手工酱料与食材。
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMarket();
              }}
              className="px-4 py-2 rounded-full bg-[#91A982] text-white text-[12px] font-semibold cursor-pointer"
            >
              前往市集
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {cart.map(({ item, quantity }) => (
              <div
                key={item.id}
                className="bg-white rounded-[18px] p-3 border border-[#E8EFE3] flex items-center gap-2.5"
              >
                <FoodArt kind={item.art} className="w-14 h-14 rounded-[12px] shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[12.5px] font-bold truncate text-[#42483F]">{item.name}</div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[13.5px] font-bold text-[#D88246] zf-num">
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
                      <span className="text-[12px] font-bold w-4 text-center zf-num">{quantity}</span>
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
                        aria-label={`移除 ${item.name}`}
                        onClick={() => void removeFromCart(item.id).catch(() => {})}
                        className="w-8 h-8 flex items-center justify-center cursor-pointer text-[#616A5D] hover:text-[#C04832]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="bg-white rounded-[18px] p-3.5 border border-[#E8EFE3] flex items-center justify-between">
              <div>
                <div className="text-[11px] text-[#8A9185] zf-num">共 {cartCount} 件商品</div>
                <div className="text-[16px] font-bold text-[#D88246] zf-num">
                  ¥{cartTotal.toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                disabled={checkingOut}
                onClick={() => void handleCheckoutFromDrawer()}
                className="px-4 py-2 rounded-full bg-[#5B7350] text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {checkingOut ? '结算中…' : '模拟结算'}
              </button>
            </div>
          </div>
        );

      case 'guidelines':
        return (
          <div className="space-y-3">
            <div className="bg-[#E8EFE3]/80 rounded-[20px] p-4 border border-[#91A982]/25 space-y-1">
              <div className="text-[15px] font-bold text-[#42483F]">
                掌饭小厨「鼓励不攀比」社区公约
              </div>
              <p className="text-[12px] leading-relaxed text-[#5B6356]">
                无论新手试手还是日常三餐，都值得尊重与喝彩。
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
              <div
                key={rule.num}
                className="bg-white rounded-[18px] p-3.5 border border-[#E8EFE3] flex gap-3"
              >
                <span className="text-[12px] font-bold text-[#6E8760] zf-num shrink-0">
                  {rule.num}
                </span>
                <div>
                  <div className="text-[13px] font-bold text-[#42483F]">{rule.title}</div>
                  <p className="text-[11.5px] mt-1 leading-relaxed text-[#687063]">{rule.desc}</p>
                </div>
              </div>
            ))}
          </div>
        );

      case 'scan':
        return (
          <div className="space-y-4">
            <div className="p-6 rounded-[22px] bg-[#42483F] text-[#FAFAF6] text-center space-y-3">
              <div className="w-36 h-36 mx-auto rounded-[20px] border border-dashed border-[#FAFAF6]/40 flex flex-col items-center justify-center gap-2">
                <QrCode className="w-12 h-12 opacity-90" />
                <span className="text-[10.5px] opacity-75">对准条码或好友名片</span>
              </div>
              <p className="text-[11px] opacity-70">支持演示扫描入库与扫码加好友</p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  void addFridgeItem({
                    name: '有机贝贝南瓜',
                    category: '鲜蔬',
                    emoji: '🎃',
                    quantity: '1个 (约450g)',
                    remainingDays: 6,
                    inputType: 'fresh',
                  }).catch(() => {});
                  onClose();
                }}
                className="w-full py-2.5 rounded-full bg-[#91A982] text-white text-[12.5px] font-semibold cursor-pointer"
              >
                模拟扫码：录入「有机贝贝南瓜」进冰箱
              </button>
              <button
                type="button"
                onClick={() => {
                  void addFriendBySearch('扫码饭搭子小北').catch(() => {});
                  setSubPanel('friends');
                }}
                className="w-full py-2.5 rounded-full bg-white border border-[#E8EFE3] text-[#42483F] text-[12.5px] font-semibold cursor-pointer"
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
                q: '如何在做菜视频里开启隔空手势？',
                a: '点开任意食谱进入教学视频页，点击右上角「隔空手势」即可免触屏暂停、快进与调节音量。',
              },
              {
                q: '小厨智能助手怎么用？',
                a: '点击首页右下角小厨即可对话，结合冰箱库存和口味为你推荐食谱。',
              },
              {
                q: '调料用量看不懂怎么办？',
                a: '食谱页提供小勺、大勺实物对照和按人数自动换算。',
              },
            ].map((faq) => (
              <div
                key={faq.q}
                className="bg-white rounded-[18px] p-3.5 border border-[#E8EFE3]"
              >
                <div className="text-[13px] font-bold text-[#42483F]">{faq.q}</div>
                <p className="text-[11.5px] mt-1 leading-relaxed text-[#687063]">{faq.a}</p>
              </div>
            ))}

            <button
              type="button"
              onClick={() => {
                onClose();
                navigate({
                  name: 'assistant',
                  initialPrompt: '你好小厨，能介绍一下掌饭小厨怎么用吗？',
                });
              }}
              className="w-full py-2.5 rounded-full bg-[#91A982] text-white text-[13px] font-bold cursor-pointer"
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
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={onClose}
    >
      <div className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white flex justify-start overflow-hidden pointer-events-none">
      {/* 左侧滑出奶油抽屉（对应左上角 ≡ 入口，完整覆盖含底栏在内的全屏画框） */}
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="我的侧边栏菜单"
        tabIndex={-1}
        className="w-[84%] max-w-[328px] h-full flex flex-col overflow-hidden bg-[#FAFAF6] border-r border-[#E8EFE3] shadow-2xl pointer-events-auto outline-none overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        {subPanel ? (
          <div className="flex-1 flex flex-col min-h-0 bg-[#FAFAF6]">
            <SubPageHeader
              title={subPanelTitles[subPanel]}
              onBack={() => setSubPanel(null)}
            />
            <div className="flex-1 overflow-y-auto p-4 no-scrollbar pb-safe">
              {renderSubPanelContent()}
            </div>
          </div>
        ) : (
          <>
            {/* 顶部奶油个人简卡 */}
            <div className="px-4 pt-safe pb-4 border-b border-[#E8EFE3] bg-[#E8EFE3]/55 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-white border border-[#91A982]/25 flex items-center justify-center text-xl shrink-0">
                  {profile.avatarEmoji}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-[#42483F] truncate">
                    {profile.nickname}
                  </div>
                  <div className="text-[11px] text-[#5B6356] mt-0.5 truncate zf-num">
                    {profile.city}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭侧边栏"
                className="w-8 h-8 rounded-full bg-white/90 text-[#42483F] flex items-center justify-center cursor-pointer shrink-0 border border-[#E8EFE3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 核心功能列表 */}
            <div className="flex-1 overflow-y-auto px-3.5 py-3 no-scrollbar space-y-1.5">
              {menuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="w-full flex items-center justify-between px-3 py-3 rounded-[16px] bg-white hover:bg-[#E8EFE3]/55 border border-[#E8EFE3] transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#5B7350] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" strokeWidth={1.9} />
                      </div>
                      <span className="text-[13.5px] font-semibold text-[#42483F] truncate">
                        {item.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {item.badge && (
                        <span
                          className={`text-[10.5px] px-2 py-0.5 rounded-full font-semibold zf-num max-w-[100px] truncate ${
                            item.highlightBadge
                              ? 'bg-[#E99A68] text-white'
                              : 'bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-[#8A9185]" />
                    </div>
                  </button>
                );
              })}

              {/* 退出登录 / 切换账号 */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    logout();
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FCECE8] hover:bg-[#F9DFD8] border border-[#D96B52]/30 text-[#D96B52] text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>退出登录 / 切换账号{authUser ? ` (${authUser.username})` : ''}</span>
                </button>
              </div>
            </div>

            {/* 底部 3 个快捷入口：扫一扫 / 帮助与客服 / 设置 */}
            <div className="px-3 py-3 pb-safe border-t border-[#E8EFE3] bg-white grid grid-cols-3 shrink-0">
              <button
                type="button"
                onClick={() => setSubPanel('scan')}
                className="flex flex-col items-center gap-1 py-1 cursor-pointer text-[#687063] hover:text-[#42483F]"
              >
                <ScanLine className="w-[18px] h-[18px]" strokeWidth={1.8} />
                <span className="text-[11px] font-medium">扫一扫</span>
              </button>

              <button
                type="button"
                onClick={() => setSubPanel('help')}
                className="flex flex-col items-center gap-1 py-1 cursor-pointer text-[#687063] hover:text-[#42483F]"
              >
                <Headphones className="w-[18px] h-[18px]" strokeWidth={1.8} />
                <span className="text-[11px] font-medium">帮助与客服</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings('system');
                }}
                className="flex flex-col items-center gap-1 py-1 cursor-pointer text-[#687063] hover:text-[#42483F]"
              >
                <Settings className="w-[18px] h-[18px]" strokeWidth={1.8} />
                <span className="text-[11px] font-medium">设置</span>
              </button>
            </div>
          </>
        )}
      </aside>
      </div>
    </div>
  );
};
