import { useMemo, useState } from 'react';
import {
  X,
  Hammer,
  Sword,
  Shield,
  Gem,
  FlaskConical,
  ArrowUpCircle,
  Trash2,
  Check,
  Flame,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {
  DISMANTLE_CRYSTAL_YIELD,
  ELEMENT_META,
  RARITY_COLORS,
  SHOP_GEAR_CATALOG,
  getEnhancedStats,
  makeGearItemFromTemplate,
  resolveItemDetails,
} from '../data/gameData';
import { sortInventoryItems } from '../game/combatMath';
import { soundEngine } from '../audio/soundEngine';
import type { GearSlot, InventoryGearItem, InventorySortMode, PlayerProfile } from '../types/game';

interface ShopModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onClose: () => void;
}

type BagTab = 'weapon' | 'armor' | 'relic' | 'consumable' | 'shop';

function formatStatDelta(diff: number, suffix = ''): { text: string; cls: string } {
  if (Math.abs(diff) < 0.0001) {
    return { text: `0${suffix}`, cls: 'text-stone-400' };
  }
  const sign = diff > 0 ? '+' : '';
  return {
    text: `${sign}${Number.isInteger(diff) ? diff : diff.toFixed(1)}${suffix}`,
    cls: diff > 0 ? 'text-emerald-400' : 'text-rose-400',
  };
}

export function ShopModal({ profile, onUpdateProfile, onClose }: ShopModalProps) {
  const [tab, setTab] = useState<BagTab>('weapon');
  const [sortMode, setSortMode] = useState<InventorySortMode>('rarity');
  const [selectedUid, setSelectedUid] = useState<string | null>(
    profile.equipped_weapon || profile.gearItems[0]?.uid || null
  );
  const [msg, setMsg] = useState<string | null>(null);

  const notify = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 2600);
  };

  const isItemEquipped = (item: InventoryGearItem): boolean =>
    item.uid === profile.equipped_weapon ||
    item.uid === profile.equipped_armor ||
    item.uid === profile.meta.equippedRelicUid;

  const getEquippedForSlot = (slot: GearSlot): InventoryGearItem | undefined => {
    const uid =
      slot === 'weapon'
        ? profile.equipped_weapon
        : slot === 'armor'
        ? profile.equipped_armor
        : profile.meta.equippedRelicUid;
    return profile.gearItems.find((g) => g.uid === uid);
  };

  const equippedSet = useMemo(() => {
    const s = new Set<string>();
    if (profile.equipped_weapon) s.add(profile.equipped_weapon);
    if (profile.equipped_armor) s.add(profile.equipped_armor);
    if (profile.meta.equippedRelicUid) s.add(profile.meta.equippedRelicUid);
    return s;
  }, [profile.equipped_weapon, profile.equipped_armor, profile.meta.equippedRelicUid]);

  const weapons = useMemo(
    () => sortInventoryItems(profile.gearItems.filter((g) => g.slot === 'weapon'), equippedSet, sortMode),
    [profile.gearItems, equippedSet, sortMode]
  );
  const armors = useMemo(
    () => sortInventoryItems(profile.gearItems.filter((g) => g.slot === 'armor'), equippedSet, sortMode),
    [profile.gearItems, equippedSet, sortMode]
  );
  const relics = useMemo(
    () => sortInventoryItems(profile.gearItems.filter((g) => g.slot === 'relic'), equippedSet, sortMode),
    [profile.gearItems, equippedSet, sortMode]
  );

  const activeGearList = tab === 'weapon' ? weapons : tab === 'armor' ? armors : tab === 'relic' ? relics : [];

  const selectedItem = useMemo(() => {
    if (tab !== 'weapon' && tab !== 'armor' && tab !== 'relic') return null;
    return (
      activeGearList.find((g) => g.uid === selectedUid) ||
      getEquippedForSlot(tab) ||
      activeGearList[0] ||
      null
    );
  }, [tab, activeGearList, selectedUid, profile.equipped_weapon, profile.equipped_armor, profile.meta.equippedRelicUid]);

  const bulkDismantleInfo = useMemo(() => {
    const targets = profile.gearItems.filter(
      (item) =>
        !isItemEquipped(item) && (item.rarity === 'Common' || item.rarity === 'Rare')
    );
    const crystalTotal = targets.reduce(
      (acc, item) => acc + DISMANTLE_CRYSTAL_YIELD[item.rarity] + item.enhanceLevel * 5,
      0
    );
    return { targets, crystalTotal };
  }, [profile.gearItems, profile.equipped_weapon, profile.equipped_armor, profile.meta.equippedRelicUid]);

  const handleSelectTab = (nextTab: BagTab) => {
    soundEngine.playSfx('click');
    setTab(nextTab);
    if (nextTab === 'weapon' || nextTab === 'armor' || nextTab === 'relic') {
      const list = profile.gearItems.filter((g) => g.slot === nextTab);
      const eq = getEquippedForSlot(nextTab);
      setSelectedUid(eq?.uid || list[0]?.uid || null);
    }
  };

  const handleBuyGear = (tmplId: string) => {
    const tmpl = SHOP_GEAR_CATALOG.find((g) => g.id === tmplId);
    if (!tmpl || !tmpl.priceGold) return;
    if (profile.gold < tmpl.priceGold) {
      notify('Gold tidak cukup! Berburu monster atau klaim kode redeem.');
      return;
    }
    const newItem = makeGearItemFromTemplate(tmpl, 0);
    soundEngine.playSfx('coin');
    onUpdateProfile({
      ...profile,
      gold: profile.gold - tmpl.priceGold,
      gearItems: [newItem, ...profile.gearItems],
    });
    notify(`Berhasil membeli ${tmpl.name}!`);
  };

  const handleBuyConsumable = (kind: 'hp' | 'mp', qty: number) => {
    const unitPrice = kind === 'hp' ? 150 : 120;
    const cost = unitPrice * qty;
    if (profile.gold < cost) {
      notify('Gold tidak mencukupi.');
      return;
    }
    soundEngine.playSfx('coin');
    onUpdateProfile({
      ...profile,
      gold: profile.gold - cost,
      meta: {
        ...profile.meta,
        healthPotions: profile.meta.healthPotions + (kind === 'hp' ? qty : 0),
        manaElixirs: profile.meta.manaElixirs + (kind === 'mp' ? qty : 0),
      },
    });
    notify(`Membeli ${qty}x ${kind === 'hp' ? 'Health Potion' : 'Mana Elixir'}.`);
  };

  const handleEquip = (item: InventoryGearItem) => {
    soundEngine.playSfx('click');
    if (item.slot === 'weapon') {
      onUpdateProfile({ ...profile, equipped_weapon: item.uid });
    } else if (item.slot === 'armor') {
      onUpdateProfile({ ...profile, equipped_armor: item.uid });
    } else {
      onUpdateProfile({
        ...profile,
        meta: { ...profile.meta, equippedRelicUid: item.uid },
      });
    }
    setSelectedUid(item.uid);
    notify(`${item.name} dikenakan!`);
  };

  const handleEnhance = (item: InventoryGearItem) => {
    if (item.enhanceLevel >= 10) {
      notify('Level tempa sudah mencapai batas maksimal (+10).');
      return;
    }
    const crystalCost = 10 + item.enhanceLevel * 8;
    const goldCost = 250 + item.enhanceLevel * 300;
    if (profile.meta.crystals < crystalCost || profile.gold < goldCost) {
      notify(`Butuh ${crystalCost} Kristal & ${goldCost} Gold untuk menempa.`);
      return;
    }
    soundEngine.playSfx('gacha');
    const nextItems = profile.gearItems.map((g) =>
      g.uid === item.uid ? { ...g, enhanceLevel: g.enhanceLevel + 1 } : g
    );
    onUpdateProfile({
      ...profile,
      gold: profile.gold - goldCost,
      gearItems: nextItems,
      meta: { ...profile.meta, crystals: profile.meta.crystals - crystalCost },
    });
    notify(`${item.name} berhasil ditempa ke +${item.enhanceLevel + 1}!`);
  };

  const handleDismantle = (item: InventoryGearItem) => {
    if (isItemEquipped(item)) {
      notify('Lepas gear terlebih dahulu sebelum meleburnya.');
      return;
    }
    const gain = DISMANTLE_CRYSTAL_YIELD[item.rarity] + item.enhanceLevel * 5;
    soundEngine.playSfx('click');
    onUpdateProfile({
      ...profile,
      gearItems: profile.gearItems.filter((g) => g.uid !== item.uid),
      meta: { ...profile.meta, crystals: profile.meta.crystals + gain },
    });
    if (selectedUid === item.uid) setSelectedUid(null);
    notify(`Melebur ${item.name} → +${gain} Aether Crystal!`);
  };

  const handleBulkDismantle = () => {
    if (bulkDismantleInfo.targets.length === 0) return;
    const targetIds = new Set(bulkDismantleInfo.targets.map((t) => t.uid));
    soundEngine.playSfx('gacha');
    onUpdateProfile({
      ...profile,
      gearItems: profile.gearItems.filter((g) => !targetIds.has(g.uid)),
      meta: {
        ...profile.meta,
        crystals: profile.meta.crystals + bulkDismantleInfo.crystalTotal,
      },
    });
    if (selectedUid && targetIds.has(selectedUid)) setSelectedUid(null);
    notify(
      `Berhasil melebur ${bulkDismantleInfo.targets.length} gear Common/Rare → +${bulkDismantleInfo.crystalTotal} Kristal!`
    );
  };

  const isBagGearTab = tab === 'weapon' || tab === 'armor' || tab === 'relic';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col rounded-xl border border-stone-700 bg-[#0d111a] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-lg font-bold text-amber-300">Blacksmith &amp; Tas Petualang</h2>
            <div className="flex items-center gap-3 text-xs font-mono-num">
              <span className="text-amber-300 font-bold">{profile.gold.toLocaleString()} Gold</span>
              <span className="text-stone-600">·</span>
              <span className="text-cyan-300 font-bold">{profile.meta.crystals} Kristal</span>
              <span className="text-stone-600">·</span>
              <span className="text-purple-300 font-bold">{profile.summon_tickets} Tiket</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 4 Category Bag Tabs + Blacksmith Shop Tab */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 bg-[#090c13] px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectTab('weapon')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'weapon' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Sword className="h-3.5 w-3.5" />
              Weapon ({weapons.length})
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('armor')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'armor' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Armor ({armors.length})
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('relic')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'relic' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Gem className="h-3.5 w-3.5" />
              Relic &amp; Aksesoris ({relics.length})
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('consumable')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'consumable' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Item &amp; Material
            </button>

            <div className="mx-1 h-5 w-px bg-stone-800" />

            <button
              type="button"
              onClick={() => handleSelectTab('shop')}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'shop'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-stone-700 bg-[#111623] text-stone-300 hover:border-stone-500'
              }`}
            >
              <Hammer className="h-3.5 w-3.5 text-amber-400" />
              Toko Pandai Besi (T1–T5)
            </button>
          </div>

          <div className="flex items-center gap-3">
            {msg && <span className="text-xs font-medium text-amber-300">{msg}</span>}
            {isBagGearTab && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="inv-sort-select" className="text-[11px] font-semibold text-stone-400">
                  Urutkan:
                </label>
                <select
                  id="inv-sort-select"
                  value={sortMode}
                  onChange={(e) => {
                    soundEngine.playSfx('click');
                    setSortMode(e.target.value as InventorySortMode);
                  }}
                  className="rounded-lg border border-stone-700 bg-[#111623] px-2.5 py-1 text-xs font-semibold text-amber-200 outline-none focus:border-amber-400"
                >
                  <option value="rarity">Rarity Tertinggi</option>
                  <option value="power">ATK/DEF Tertinggi</option>
                  <option value="newest">Terbaru Didapat</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {isBagGearTab && (
            <div className="grid grid-cols-12 gap-4">
              {/* Left: Filtered Category Grid */}
              <div className="col-span-12 lg:col-span-8">
                {activeGearList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-stone-800 bg-[#090c14] py-14 text-center text-stone-400">
                    <p className="text-sm font-semibold">Belum ada item di kategori ini.</p>
                    <p className="mt-1 text-xs text-stone-500">
                      Kunjungi Altar Mystic Gacha atau Toko Pandai Besi untuk mendapatkan gear baru.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeGearList.map((item) => {
                      const rc = RARITY_COLORS[item.rarity];
                      const st = getEnhancedStats(item);
                      const details = resolveItemDetails(item);
                      const elem = details.element ? ELEMENT_META[details.element] : null;
                      const equipped = isItemEquipped(item);
                      const selected = selectedItem?.uid === item.uid;
                      const crystalCost = 10 + item.enhanceLevel * 8;
                      const goldCost = 250 + item.enhanceLevel * 300;

                      return (
                        <div
                          key={item.uid}
                          onClick={() => setSelectedUid(item.uid)}
                          className={`cursor-pointer flex flex-col justify-between rounded-xl border p-3.5 transition ${
                            selected
                              ? 'border-amber-400 bg-[#171d2f] ring-1 ring-amber-400/50'
                              : `${rc.border} bg-[#111623] hover:border-stone-500`
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`font-bold ${rc.text}`}>
                                  {item.rarity} · T{item.tier}
                                </span>
                                {elem && (
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${elem.border} ${elem.bg} ${elem.text}`}
                                  >
                                    {elem.label}
                                  </span>
                                )}
                              </div>
                              {equipped && (
                                <span className="flex items-center gap-1 text-emerald-300 font-semibold shrink-0">
                                  <Check className="h-3.5 w-3.5" /> Dipakai
                                </span>
                              )}
                            </div>

                            <div className="mt-1 text-sm font-bold text-white">
                              {item.name}{' '}
                              {item.enhanceLevel > 0 && (
                                <span className="text-amber-300 font-mono-num">+{item.enhanceLevel}</span>
                              )}
                            </div>
                            {details.classRestriction && (
                              <div className="text-[11px] text-sky-300">
                                Khusus Class: {details.classRestriction}
                              </div>
                            )}

                            <div className="mt-1.5 text-xs font-mono-num text-stone-300">
                              ATK +{st.atk} · DEF +{st.def} · HP +{st.hp}
                            </div>

                            {(details.secondary.critRate ||
                              details.secondary.critDamage ||
                              details.secondary.lifesteal ||
                              details.secondary.elementalBoost) && (
                              <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-mono-num text-purple-300">
                                {details.secondary.critRate ? (
                                  <span>Crit +{Math.round(details.secondary.critRate * 100)}%</span>
                                ) : null}
                                {details.secondary.critDamage ? (
                                  <span>Crit DMG +{Math.round(details.secondary.critDamage * 100)}%</span>
                                ) : null}
                                {details.secondary.lifesteal ? (
                                  <span>Lifesteal +{Math.round(details.secondary.lifesteal * 100)}%</span>
                                ) : null}
                                {details.secondary.elementalBoost ? (
                                  <span>Elem +{Math.round(details.secondary.elementalBoost * 100)}%</span>
                                ) : null}
                              </div>
                            )}
                          </div>

                          <div
                            className="mt-3 flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!equipped && (
                              <button
                                type="button"
                                onClick={() => handleEquip(item)}
                                className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
                              >
                                Pakai
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleEnhance(item)}
                              disabled={item.enhanceLevel >= 10}
                              className="flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/50 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 disabled:opacity-40 whitespace-nowrap font-mono-num"
                              title={`Biaya: ${crystalCost} Kristal & ${goldCost} Gold`}
                            >
                              <ArrowUpCircle className="h-3.5 w-3.5" />
                              Tempa ({crystalCost}K · {goldCost}G)
                            </button>
                            {!equipped && (
                              <button
                                type="button"
                                onClick={() => handleDismantle(item)}
                                className="ml-auto flex items-center gap-1 rounded-md border border-stone-700 bg-stone-800 px-2 py-1.5 text-xs text-stone-300 hover:text-red-300 font-mono-num"
                                title="Lebur menjadi Aether Crystal"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                +{DISMANTLE_CRYSTAL_YIELD[item.rarity] + item.enhanceLevel * 5}K
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Live Stat Comparison Inspector */}
              <div className="col-span-12 lg:col-span-4">
                <div className="sticky top-0 rounded-xl border border-stone-700 bg-[#090c14] p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                    Perbandingan Stat vs Dipakai
                  </h3>
                  {!selectedItem ? (
                    <p className="mt-4 text-xs text-stone-500">
                      Pilih salah satu item untuk membandingkan statistik dengan gear yang sedang dipakai.
                    </p>
                  ) : (
                    (() => {
                      const selStats = getEnhancedStats(selectedItem);
                      const selDetails = resolveItemDetails(selectedItem);
                      const eqItem = getEquippedForSlot(selectedItem.slot);
                      const eqStats = eqItem ? getEnhancedStats(eqItem) : { atk: 0, def: 0, hp: 0 };
                      const eqDetails = eqItem ? resolveItemDetails(eqItem) : null;
                      const isSelEquipped = isItemEquipped(selectedItem);
                      const rc = RARITY_COLORS[selectedItem.rarity];
                      const elem = selDetails.element ? ELEMENT_META[selDetails.element] : null;

                      const rows = [
                        { label: 'ATK', cur: eqStats.atk, nxt: selStats.atk, suffix: '' },
                        { label: 'DEF', cur: eqStats.def, nxt: selStats.def, suffix: '' },
                        { label: 'Max HP', cur: eqStats.hp, nxt: selStats.hp, suffix: '' },
                        {
                          label: 'Crit Rate',
                          cur: Math.round((eqDetails?.secondary.critRate || 0) * 100),
                          nxt: Math.round((selDetails.secondary.critRate || 0) * 100),
                          suffix: '%',
                        },
                        {
                          label: 'Crit DMG',
                          cur: Math.round((eqDetails?.secondary.critDamage || 0) * 100),
                          nxt: Math.round((selDetails.secondary.critDamage || 0) * 100),
                          suffix: '%',
                        },
                        {
                          label: 'Lifesteal',
                          cur: Math.round((eqDetails?.secondary.lifesteal || 0) * 100),
                          nxt: Math.round((selDetails.secondary.lifesteal || 0) * 100),
                          suffix: '%',
                        },
                        {
                          label: 'Elem Boost',
                          cur: Math.round((eqDetails?.secondary.elementalBoost || 0) * 100),
                          nxt: Math.round((selDetails.secondary.elementalBoost || 0) * 100),
                          suffix: '%',
                        },
                      ];

                      return (
                        <div className="mt-3 space-y-3">
                          <div className={`rounded-lg border p-3 ${rc.border} bg-[#111623]`}>
                            <div className="flex items-center justify-between text-xs">
                              <span className={`font-bold ${rc.text}`}>
                                {selectedItem.rarity} · Tier {selectedItem.tier}
                              </span>
                              {elem && (
                                <span className={`font-semibold ${elem.text}`}>Elemen {elem.label}</span>
                              )}
                            </div>
                            <div className="mt-0.5 text-sm font-bold text-white">
                              {selectedItem.name}{' '}
                              {selectedItem.enhanceLevel > 0 ? `+${selectedItem.enhanceLevel}` : ''}
                            </div>
                            {selectedItem.passiveDesc && (
                              <div className="mt-1 text-xs text-purple-300">{selectedItem.passiveDesc}</div>
                            )}
                          </div>

                          <div className="rounded-lg border border-stone-800 bg-[#0d111b] p-3">
                            <div className="mb-2 flex items-center justify-between text-[11px] text-stone-400">
                              <span>Atribut</span>
                              <span>{isSelEquipped ? 'Sedang Dipakai' : eqItem ? `vs ${eqItem.name}` : 'Slot Kosong'}</span>
                            </div>
                            <div className="space-y-1.5 text-xs font-mono-num">
                              {rows.map((r) => {
                                const delta = formatStatDelta(r.nxt - r.cur, r.suffix);
                                return (
                                  <div key={r.label} className="flex items-center justify-between">
                                    <span className="font-sans text-stone-300">{r.label}</span>
                                    <div className="flex items-center gap-2">
                                      <span className="text-white font-semibold">
                                        {r.nxt}
                                        {r.suffix}
                                      </span>
                                      {!isSelEquipped && (
                                        <span className={`min-w-[54px] text-right font-bold ${delta.cls}`}>
                                          ({delta.text})
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {!isSelEquipped && (
                            <button
                              type="button"
                              onClick={() => handleEquip(selectedItem)}
                              className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                            >
                              Pasang {selectedItem.name}
                            </button>
                          )}
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'consumable' && (
            <div className="space-y-4">
              {/* Material & Ticket Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-rose-500/35 bg-[#121622] p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-rose-300">
                    <FlaskConical className="h-4 w-4" /> Health Potion
                  </div>
                  <div className="mt-2 font-mono-num text-2xl font-extrabold text-white">
                    {profile.meta.healthPotions}
                  </div>
                  <p className="mt-1 text-xs text-stone-400">Pulihkan 45% Max HP (Tombol 1)</p>
                </div>

                <div className="rounded-xl border border-sky-500/35 bg-[#121622] p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
                    <FlaskConical className="h-4 w-4" /> Mana Elixir
                  </div>
                  <div className="mt-2 font-mono-num text-2xl font-extrabold text-white">
                    {profile.meta.manaElixirs}
                  </div>
                  <p className="mt-1 text-xs text-stone-400">Cadangan energi arcane</p>
                </div>

                <div className="rounded-xl border border-cyan-500/35 bg-[#121622] p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-cyan-300">
                    <Sparkles className="h-4 w-4" /> Aether Crystal
                  </div>
                  <div className="mt-2 font-mono-num text-2xl font-extrabold text-white">
                    {profile.meta.crystals}
                  </div>
                  <p className="mt-1 text-xs text-stone-400">Bahan tempa (+1 s/d +10)</p>
                </div>

                <div className="rounded-xl border border-purple-500/35 bg-[#121622] p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-purple-300">
                    <Ticket className="h-4 w-4" /> Summon Ticket
                  </div>
                  <div className="mt-2 font-mono-num text-2xl font-extrabold text-white">
                    {profile.summon_tickets}
                  </div>
                  <p className="mt-1 text-xs text-stone-400">Digunakan di Altar Mystic Gacha</p>
                </div>
              </div>

              {/* Quick Buy Potions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-rose-500/30 bg-[#121622] p-4">
                  <div className="text-sm font-bold text-rose-300">Isi Stok Health Potion</div>
                  <p className="mt-1 text-xs text-stone-300">
                    Harga: <span className="font-mono-num text-amber-300">150 Gold</span> / botol
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleBuyConsumable('hp', 1)}
                      className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500"
                    >
                      Beli 1 (150 G)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBuyConsumable('hp', 5)}
                      className="rounded-lg border border-rose-500/50 bg-rose-950/60 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/60"
                    >
                      Beli 5 (750 G)
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-sky-500/30 bg-[#121622] p-4">
                  <div className="text-sm font-bold text-sky-300">Isi Stok Mana Elixir</div>
                  <p className="mt-1 text-xs text-stone-300">
                    Harga: <span className="font-mono-num text-amber-300">120 Gold</span> / botol
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleBuyConsumable('mp', 1)}
                      className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-500"
                    >
                      Beli 1 (120 G)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBuyConsumable('mp', 5)}
                      className="rounded-lg border border-sky-500/50 bg-sky-950/60 px-3.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-900/60"
                    >
                      Beli 5 (600 G)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'shop' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SHOP_GEAR_CATALOG.map((item) => {
                const rc = RARITY_COLORS[item.rarity];
                const elem = item.element ? ELEMENT_META[item.element] : null;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between rounded-lg border p-3.5 ${rc.border} bg-[#111623]`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-400">
                        <span className={rc.text}>{item.rarity}</span>
                        <span>·</span>
                        <span>Tier {item.tier}</span>
                        <span>·</span>
                        <span>{item.slot === 'weapon' ? 'Senjata' : 'Armor'}</span>
                        {elem && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${elem.border} ${elem.bg} ${elem.text}`}
                          >
                            {elem.label}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-stone-100">{item.name}</div>
                      <div className="mt-1 text-xs font-mono-num text-stone-300">
                        ATK +{item.baseAtk} · DEF +{item.baseDef} · HP +{item.baseHp}
                      </div>
                      {item.passiveDesc && (
                        <div className="mt-1 text-xs text-purple-300">{item.passiveDesc}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBuyGear(item.id)}
                      className="ml-3 shrink-0 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 font-mono-num"
                    >
                      {(item.priceGold || 0).toLocaleString()} G
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: Bulk Dismantle Common & Rare */}
        {isBagGearTab && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 bg-[#090c13] px-5 py-3">
            <div className="text-xs text-stone-400">
              Gear yang sedang dipakai aman dari peleburan otomatis.
            </div>
            <button
              type="button"
              disabled={bulkDismantleInfo.targets.length === 0}
              onClick={handleBulkDismantle}
              className="flex items-center gap-2 rounded-lg border border-orange-500/50 bg-orange-950/60 px-4 py-2 text-xs font-bold text-orange-200 hover:bg-orange-900/70 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap font-mono-num"
            >
              <Flame className="h-4 w-4 text-orange-400" />
              Lebur Massal (Common &amp; Rare): {bulkDismantleInfo.targets.length} item → +{bulkDismantleInfo.crystalTotal} Kristal
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
