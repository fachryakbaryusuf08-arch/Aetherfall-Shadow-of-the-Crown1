import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

export function OrientationOverlay() {
  const [isPortrait, setIsPortrait] = useState(
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  useEffect(() => {
    const check = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortrait) return null;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#06080d] px-8 text-center">
      <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-950/20">
        <Smartphone className="h-12 w-12 text-amber-400 animate-rotate-phone" />
      </div>
      <h2 className="font-display text-xl font-bold text-amber-300 tracking-wide mb-2">
        Mode Landscape Diperlukan
      </h2>
      <p className="max-w-sm text-sm leading-relaxed text-stone-300">
        Putar perangkat ke posisi mendatar (Landscape) untuk masuk ke dunia Aetherfall
      </p>
    </div>
  );
}
