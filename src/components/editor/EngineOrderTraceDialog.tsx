'use client';

import { useEffect } from 'react';
import type { EngineOrderPair, OrderTraceTone } from '@/lib/tashjeer/order-trace';
import type { ClassicLine } from '@/lib/tashjeer/classic-tashjeer';

const TONE_CLASS: Record<OrderTraceTone, string> = {
  violet: 'border-violet-400 bg-violet-50 text-violet-950',
  blue: 'border-sky-400 bg-sky-50 text-sky-950',
  emerald: 'border-emerald-400 bg-emerald-50 text-emerald-950',
  amber: 'border-amber-400 bg-amber-50 text-amber-950',
  slate: 'border-slate-300 bg-slate-50 text-slate-800',
};

function lineSummary(line: ClassicLine): string {
  const names = line.entries
    .slice(0, 3)
    .map((entry) => entry.ruleLabel || entry.categoryLabel)
    .filter(Boolean);
  return names.length ? names.join(' · ') : line.ruleLabel || line.categoryLabel || 'سطر تشجير';
}

export function EngineOrderTraceDialog({
  pairs,
  onClose,
  onInspectLine,
}: {
  pairs: EngineOrderPair[];
  onClose: () => void;
  onInspectLine: (line: ClassicLine) => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // لا تمرر اختصارات المحرر إلى خلفية الحوار أثناء الفحص.
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div
      data-ui-id="A2214"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="تتبّع ترتيب محرك التشجير"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">تتبّع ترتيب المحرك</h2>
            <p className="mt-1 max-w-2xl text-xs leading-6 text-slate-600">
              كل بطاقة تقارن سطرين متجاورين في ناتج المحرك، وتعرض مفتاح الترتيب الحاسم والقيم التي اعتمد عليها.
              اضغط «فحص السطر» لإبرازه في اللوحة.
            </p>
          </div>
          <button
            data-ui-id="A2217"
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            إغلاق
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3 text-[11px] text-slate-600">
          <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-violet-800">بنفسجي: ترتيب يدوي</span>
          <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-sky-800">أزرق: مجموعة القراءة أو الموضع</span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800">أخضر: ترتيب الوجه أو التركيب</span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800">كهرماني: جهة الرسم</span>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {pairs.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-600">
              لا توجد أسطر متجاورة للمقارنة في الآية الحالية.
            </p>
          ) : (
            pairs.map((pair) => (
              <article
                key={`${pair.previous.id}::${pair.next.id}`}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                  <div className="min-w-0 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-emerald-800">السطر السابق · {pair.previousRank}</span>
                      <button
                        data-ui-id="A2218"
                        data-ui-instance={`${pair.previous.id}:previous`}
                        type="button"
                        onClick={() => onInspectLine(pair.previous)}
                        className="rounded-md border border-emerald-300 bg-white px-2 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        فحص السطر
                      </button>
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-slate-900">{pair.previous.label || pair.previous.primaryNarratorName}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-slate-600">{lineSummary(pair.previous)}</p>
                    <p className="mt-1 text-[10px] text-slate-500">المجموعة {pair.previous.groupIndex + 1} · الترتيب الداخلي {pair.previous.indexInGroup + 1} · المسار {pair.previous.lane + 1}</p>
                  </div>

                  <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-slate-500">
                    <span className="hidden h-px w-4 bg-slate-300 sm:block" />
                    <span className="rounded-full border border-slate-200 bg-white px-2 py-1">قبل</span>
                    <span className="hidden h-px w-4 bg-slate-300 sm:block" />
                  </div>

                  <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-slate-700">السطر التالي · {pair.nextRank}</span>
                      <button
                        data-ui-id="A2218"
                        data-ui-instance={`${pair.next.id}:next`}
                        type="button"
                        onClick={() => onInspectLine(pair.next)}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        فحص السطر
                      </button>
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-slate-900">{pair.next.label || pair.next.primaryNarratorName}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-slate-600">{lineSummary(pair.next)}</p>
                    <p className="mt-1 text-[10px] text-slate-500">المجموعة {pair.next.groupIndex + 1} · الترتيب الداخلي {pair.next.indexInGroup + 1} · المسار {pair.next.lane + 1}</p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-100 bg-white p-3">
                  {pair.steps.map((step) => (
                    <div
                      key={step.id}
                      className={`rounded-lg border-r-4 px-3 py-2.5 ${TONE_CLASS[step.tone]}`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold">{step.title}</span>
                        {step.decisive && <span className="rounded-full bg-white/75 px-2 py-0.5 text-[9px] font-bold">العامل الحاسم</span>}
                      </div>
                      <p className="mt-1 text-[11px] leading-6">{step.detail}</p>
                    </div>
                  ))}
                </div>
              </article>
            ))
          )}
        </div>

        <footer className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-[11px] leading-5 text-slate-500">
          التتبّع للشرح والمراجعة فقط؛ فتحه لا يغيّر ترتيب الأسطر ولا بيانات الآية.
        </footer>
      </section>
    </div>
  );
}
