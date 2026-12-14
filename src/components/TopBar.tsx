import { Flame, Heart, MessageCircle, User } from 'lucide-react';
import { AppTab } from '../types';

interface TopBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  likesCount: number;
  matchesCount: number;
  hideBottomNav?: boolean;
}

export function TopBar({
  activeTab,
  onSelectTab,
  likesCount,
  matchesCount,
  hideBottomNav = false,
}: TopBarProps) {
  const navItems: { id: AppTab; label: string; count?: number; icon: typeof Flame }[] = [
    { id: 'discover', label: 'Temukan', icon: Flame },
    { id: 'likes', label: 'Suka', count: likesCount, icon: Heart },
    { id: 'chats', label: 'Obrolan', count: matchesCount, icon: MessageCircle },
    { id: 'profile', label: 'Profil', icon: User },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#282a30] bg-[#18191d]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-12 lg:h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onSelectTab('discover')}
            className="font-display text-lg lg:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3390ec] rounded-md"
          >
            LeoMatch
          </button>

          <nav className="hidden lg:flex items-center gap-7" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3390ec] rounded-md ${
                    isActive
                      ? 'text-[#3390ec]'
                      : 'text-[#8e939c] hover:text-zinc-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="text-xs font-semibold tabular-nums text-[#3390ec]">
                      {item.count}
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#3390ec] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {!hideBottomNav && (
        <nav
          aria-label="Navigasi bawah"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#282a30] bg-[#18191d]/95 backdrop-blur-md pb-safe"
        >
          <div className="grid grid-cols-4 h-14 max-w-md mx-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3390ec] ${
                    isActive
                      ? 'text-white'
                      : 'text-[#8e939c] hover:text-zinc-200'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon
                      className={`w-5 h-5 ${isActive ? 'text-[#3390ec] fill-[#3390ec]/20' : ''}`}
                      aria-hidden="true"
                    />
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="ml-1 text-[11px] font-semibold tabular-nums text-[#3390ec]">
                        {item.count}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
