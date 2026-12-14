// مستعرض الآيات - Ayah Navigator
// مشروع التشجير - نظام القراءات العشر
//
// شريط التنقل بين السور والآيات. يعمل على المصحف كاملا (114 سورة / 6236 آية)
// ويوفّر:
//   - اختيار السورة والآية.
//   - التنقل بالسابق والتالي مع العبور بين السور تلقائيا.
//   - بحث نصي في المصحف كله مع تجاهل التشكيل.
//   - مؤشر يبيّن أي الآيات فيها عمل محفوظ.

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SURAHS,
  getAyahCount,
  getSurahOrFirst,
  makeAyahKey,
  parseAyahKey,
  searchQuran,
  MUSHAF_EDITIONS,
  CURRENT_QIRAAH,
  type QuranSearchHit,
} from '@/data/quran';
import { listDocuments } from '@/lib/storage/document-store';
import { toArabicDigits } from '@/lib/utils/arabic-numbers';

interface AyahNavigatorProps {
  ayahKey: number;
  onNavigate: (ayahKey: number) => void;
}

// Immutable UI identity tables.
const UI_AyahNavigator_Qiraat = {
  "hafs": "A2207",
  "warsh": "A2208",
  "qalun": "A2209",
  "shubah": "A2210"
} as const;

export function AyahNavigator({ ayahKey, onNavigate }: AyahNavigatorProps) {
  const { surahNumber, ayahNumber } = parseAyahKey(ayahKey);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<QuranSearchHit[]>([]);
  const [savedKeys, setSavedKeys] = useState<Set<number>>(new Set());
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const surah = getSurahOrFirst(surahNumber);
  const ayahCount = getAyahCount(surahNumber);

  // فهرس المستندات المحفوظة يُقرأ بعد التركيب فقط (localStorage غير متاح في SSR).
  useEffect(() => {
    setSavedKeys(new Set(listDocuments().map((entry) => entry.ayahKey)));
  }, [ayahKey]);

  // بحث مؤجّل: لا نبحث في 6236 آية عند كل ضغطة مفتاح.
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);

    if (query.trim().length < 2) {
      setHits([]);
      return;
    }

    searchTimer.current = setTimeout(() => setHits(searchQuran(query, 25)), 220);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query]);

  const ayahOptions = useMemo(
    () => Array.from({ length: ayahCount }, (_, index) => index + 1),
    [ayahCount]
  );

  /** ينتقل خطوة للأمام أو للخلف، مع العبور بين السور. */
  const step = (delta: number) => {
    const next = ayahNumber + delta;

    if (next >= 1 && next <= ayahCount) {
      onNavigate(makeAyahKey(surahNumber, next));
      return;
    }

    if (next < 1 && surahNumber > 1) {
      const previousSurah = surahNumber - 1;
      onNavigate(makeAyahKey(previousSurah, getAyahCount(previousSurah)));
      return;
    }

    if (next > ayahCount && surahNumber < 114) {
      onNavigate(makeAyahKey(surahNumber + 1, 1));
    }
  };

  return (
    <div data-ui-id="A107" className="editor-ayah-navigator relative flex flex-wrap items-center gap-2 border-b border-line bg-page px-3 py-2.5">
      <label className="flex items-center gap-1.5 text-xs text-stone-700">
        السورة
        <select
          data-ui-id="A108"
          value={surahNumber}
          onChange={(event) => onNavigate(makeAyahKey(Number(event.target.value), 1))}
          className="input h-8 w-48 text-xs"
        >
          {SURAHS.map((item) => (
            <option data-ui-instance={String(item.name)} data-ui-id="A733" key={item.number} value={item.number}>
              {toArabicDigits(item.number)}. {item.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-stone-700">
        الآية
        <select
          data-ui-id="A109"
          value={ayahNumber}
          onChange={(event) => onNavigate(makeAyahKey(surahNumber, Number(event.target.value)))}
          className="input h-8 w-24 text-xs"
        >
          {ayahOptions.map((number) => (
            <option data-ui-id="A734" key={number} value={number}>
              {toArabicDigits(number)}
              {savedKeys.has(makeAyahKey(surahNumber, number)) ? ' ●' : ''}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-1">
        <NavButton data-ui-id="A735" onClick={() => step(-1)} disabled={surahNumber === 1 && ayahNumber === 1}>
          السابقة
        </NavButton>
        <NavButton data-ui-id="A736"
          onClick={() => step(1)}
          disabled={surahNumber === 114 && ayahNumber === ayahCount}
        >
          التالية
        </NavButton>
      </div>

      {/* محدد الرواية/القراءة — يغير نص المصحف (A1431) عند توفر بيانات الروايات */}
      <label className="flex items-center gap-1.5 text-xs text-stone-700" title="اختر رواية المصحف — حاليا حفص فقط؛ باقي الروايات ستتاح قريبا">
        الرواية
        <select
          data-ui-id="A2206"
          value={CURRENT_QIRAAH}
          onChange={(event) => {
            const edition = MUSHAF_EDITIONS.find((e) => e.id === event.target.value);
            if (edition && !edition.available) {
              alert('هذه الرواية ستتاح قريباً. النص الحالي هو رواية حفص عن عاصم من مجمع الملك فهد.');
              event.target.value = CURRENT_QIRAAH;
            }
          }}
          className="input h-8 w-36 text-xs"
        >
          {MUSHAF_EDITIONS.map((edition) => (
            <option data-ui-id={UI_AyahNavigator_Qiraat[edition.id as keyof typeof UI_AyahNavigator_Qiraat]} key={edition.id} value={edition.id} disabled={!edition.available}>
              {edition.name}{!edition.available ? ' (قريباً)' : ''}
            </option>
          ))}
        </select>
      </label>

      <span className="text-[11px] text-stone-500">
        {surah.name} · {surah.revelationType === 'MECCAN' ? 'مكية' : 'مدنية'} · {ayahCount} آية
      </span>

      {/* البحث */}
      <div className="relative ms-auto w-full max-w-xs">
        <input
          data-ui-id="A110"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث في المصحف كله..."
          className="input h-8 w-full text-xs"
          aria-label="بحث في نص المصحف"
        />

        {hits.length > 0 && (
          <ul data-ui-id="A737" className="absolute end-0 top-9 z-40 max-h-72 w-[26rem] overflow-y-auto rounded-lg border border-stone-200 bg-white p-1 shadow-xl">
            {hits.map((hit) => (
              <li data-ui-id="A738" key={hit.ayahKey}>
                <button data-ui-id="A739"
                  type="button"
                  onClick={() => {
                    onNavigate(hit.ayahKey);
                    setQuery('');
                    setHits([]);
                  }}
                  className="w-full rounded px-2 py-1.5 text-start hover:bg-stone-50"
                >
                  <span className="text-[11px] text-emerald-700">
                    {hit.surahName} {hit.ayahNumber}
                  </span>
                  <span
                    className="mt-0.5 block truncate text-sm text-stone-800"
                    style={{ fontFamily: "'Amiri Quran', 'Amiri', serif" }}
                  >
                    {hit.text}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function NavButton({ 'data-ui-id': uiId,
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
} & { 'data-ui-id'?: string }) {
  return (
    <button data-ui-id={uiId}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-700 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
