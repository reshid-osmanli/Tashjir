'use client';

import type {
  ClassicLine,
  ClassicLineOrderChoice,
  ClassicLineOrderChoiceSlot,
} from '@/lib/tashjeer/classic-tashjeer';
import { toArabicDigits as ar } from '@/lib/utils/arabic-numbers';

type Tone = 'blue' | 'emerald' | 'amber' | 'violet' | 'slate';

interface Reason {
  heading: string;
  detail: string;
  tone: Tone;
  currentChoice?: ClassicLineOrderChoice;
  nextChoice?: ClassicLineOrderChoice;
}

interface EngineOrderTraceDialogProps {
  line: ClassicLine;
  nextLine: ClassicLine | null;
  lineIndex: number;
  totalLines: number;
  onClose: () => void;
}

const TONE: Record<Tone, { panel: string; border: string; text: string; pill: string; dot: string }> = {
  blue: {
    panel: 'bg-blue-50/70',
    border: 'border-blue-300',
    text: 'text-blue-950',
    pill: 'bg-blue-100 text-blue-800',
    dot: 'bg-blue-500',
  },
  emerald: {
    panel: 'bg-emerald-50/70',
    border: 'border-emerald-300',
    text: 'text-emerald-950',
    pill: 'bg-emerald-100 text-emerald-800',
    dot: 'bg-emerald-500',
  },
  amber: {
    panel: 'bg-amber-50/70',
    border: 'border-amber-300',
    text: 'text-amber-950',
    pill: 'bg-amber-100 text-amber-800',
    dot: 'bg-amber-500',
  },
  violet: {
    panel: 'bg-violet-50/70',
    border: 'border-violet-300',
    text: 'text-violet-950',
    pill: 'bg-violet-100 text-violet-800',
    dot: 'bg-violet-500',
  },
  slate: {
    panel: 'bg-slate-50',
    border: 'border-slate-300',
    text: 'text-slate-900',
    pill: 'bg-slate-100 text-slate-700',
    dot: 'bg-slate-500',
  },
};

function selectedChoice(slot?: ClassicLineOrderChoiceSlot): ClassicLineOrderChoice | undefined {
  if (!slot) return undefined;
  return slot.options[slot.selectedOptionIndex];
}

function firstDifferentSlot(
  current: ClassicLineOrderChoiceSlot[],
  next: ClassicLineOrderChoiceSlot[]
): { current?: ClassicLineOrderChoice; next?: ClassicLineOrderChoice; index: number } | null {
  const count = Math.max(current.length, next.length);
  for (let index = 0; index < count; index += 1) {
    const a = current[index];
    const b = next[index];
    if (!a || !b || a.bucketKey !== b.bucketKey || a.selectedOptionIndex !== b.selectedOptionIndex) {
      return { current: selectedChoice(a), next: selectedChoice(b), index };
    }
  }
  return null;
}

function choiceReason(
  current?: ClassicLineOrderChoice,
  next?: ClassicLineOrderChoice
): Reason | null {
  if (!current || !next) return null;
  if (current.variantId === next.variantId) {
    if (
      typeof current.alternativeOrderIndex === 'number' &&
      typeof next.alternativeOrderIndex === 'number' &&
      current.alternativeOrderIndex !== next.alternativeOrderIndex
    ) {
      const wins = current.alternativeOrderIndex < next.alternativeOrderIndex;
      return {
        heading: wins ? 'ترتيب الأوجه الصريح' : 'ترتيب الأوجه الصريح',
        detail: 'الوجه في السطر الأول مرتب قبل وجه السطر التالي داخل الاختلاف نفسه وفق ترتيب الأوجه المحفوظ.',
        tone: 'violet',
        currentChoice: current,
        nextChoice: next,
      };
    }
    if (
      typeof current.strengthRank === 'number' &&
      typeof next.strengthRank === 'number' &&
      current.strengthRank !== next.strengthRank
    ) {
      return {
        heading: current.strengthRank < next.strengthRank ? 'قوة الوجه' : 'قوة الوجه',
        detail: 'حسم المحرك ترتيب هذين الوجهين بدرجة القوة الخاصة بوحدة القراءة؛ الرقم الأصغر يتقدم.',
        tone: 'emerald',
        currentChoice: current,
        nextChoice: next,
      };
    }
    return {
      heading: 'ترتيب أوجه الاختلاف',
      detail: 'الاختلاف واحد، وقد رجّح المحرك هذا الوجه وفق قاعدة ترتيب الأوجه الحالية ثم قواعد الفصل المعتمدة.',
      tone: 'blue',
      currentChoice: current,
      nextChoice: next,
    };
  }
  if (current.explicitVariantRank !== undefined || next.explicitVariantRank !== undefined) {
    return {
      heading: 'رتبة اختلاف صريحة',
      detail: 'توجد رتبة محددة للمحقق في بيانات أحد الاختلافين؛ الرتبة الصريحة تسبق قاعدة ترتيب المواضع التلقائية.',
      tone: 'violet',
      currentChoice: current,
      nextChoice: next,
    };
  }
  return {
    heading: 'اختيار من مجموعة الأوجه',
    detail: 'هذان السطران يمثلان اختيارين مختلفين في مجموعة التنافي/التركيب نفسها؛ موضع المجموعة داخل حاصل ضرب الأوجه هو الذي يحدد أيهما يظهر أولًا.',
    tone: 'amber',
    currentChoice: current,
    nextChoice: next,
  };
}

function explainOrdering(line: ClassicLine, nextLine: ClassicLine | null, lineIndex: number): Reason {
  const trace = line.orderTrace;
  const nextTrace = nextLine?.orderTrace;
  if (!nextLine || !trace || !nextTrace) {
    return {
      heading: 'نهاية قائمة الأسطر',
      detail: 'هذا آخر سطر ظاهر في القائمة الحالية؛ لا يوجد سطر تالٍ لمقارنة أسبقية الترتيب معه.',
      tone: 'slate',
    };
  }

  if (trace.overrideSource === 'DOCUMENT' || nextTrace.overrideSource === 'DOCUMENT' ||
      trace.documentOrderRank !== undefined || nextTrace.documentOrderRank !== undefined) {
    return {
      heading: 'ترتيب يدوي خاص بهذه الآية',
      detail: 'سبق هذا السطر لأن المحرر ثبّت ترتيب الأسطر في المستند. الرتبة المحفوظة تتقدم على ترتيب المحرك لهذه الآية.',
      tone: 'violet',
    };
  }

  if (trace.overrideSource === 'GLOBAL' || nextTrace.overrideSource === 'GLOBAL' ||
      trace.globalOrderRank !== undefined || nextTrace.globalOrderRank !== undefined) {
    return {
      heading: 'قاعدة ترتيب عامة للمحرك',
      detail: 'سبق هذا السطر بسبب قاعدة ترتيب مجموعات القراء المحفوظة في إعدادات المحرك، وهي مطبقة على الآيات التي تنطبق عليها.',
      tone: 'violet',
    };
  }

  if (line.source === 'MANUAL' || nextLine.source === 'MANUAL') {
    return {
      heading: 'سطر أضافه المحرر',
      detail: line.source === 'MANUAL'
        ? 'هذا السطر أنشأه المحرر يدويا، وليس نتيجة تركيب آلي. يظهر بعد الأسطر المولدة ما لم يحدد له المحرر رتبة في ترتيب هذا المستند أو القاعدة العامة.'
        : 'السطر التالي أُضيف يدويا، أما السطر الحالي فمخرَج من المحرك؛ لذلك يظهر المخرج الآلي قبله في ترتيب القائمة الحالية.',
      tone: 'amber',
    };
  }

  if (trace.mode === 'COMBINED' && nextTrace.mode === 'COMBINED') {
    if (trace.leadOrder !== undefined && nextTrace.leadOrder !== undefined &&
        trace.leadOrder !== nextTrace.leadOrder) {
      return {
        heading: 'ترتيب وحدة القراءة في طيبة النشر',
        detail: 'وحدة القراءة الرائدة لهذا السطر تسبق وحدة السطر التالي في ترتيب طيبة النشر؛ لذلك عُرض تركيبها أولًا.',
        tone: 'blue',
      };
    }

    const different = firstDifferentSlot(trace.choiceSlots, nextTrace.choiceSlots);
    if (different) {
      return choiceReason(different.current, different.next) ?? {
        heading: 'ترتيب حاصل ضرب الأوجه',
        detail: 'اختلاف أول اختيار بين التركيبين في هذه المجموعة هو سبب اختلاف رتبتهما.',
        tone: 'amber',
        currentChoice: different.current,
        nextChoice: different.next,
      };
    }

    if (trace.rankInLead !== undefined && nextTrace.rankInLead !== undefined &&
        trace.rankInLead !== nextTrace.rankInLead) {
      return {
        heading: 'رتبة التركيب داخل وحدة القراءة',
        detail: 'التركيبان يتبعان وحدة القراءة نفسها؛ رتبة حاصل ضرب الأوجه الأصغر تظهر أولًا.',
        tone: 'emerald',
      };
    }

    return {
      heading: 'الفصل النهائي بين تركيبين',
      detail: 'تساوت مفاتيح الاختيارات المسجلة؛ أبقى المحرك ترتيب التوليد الحتمي للتركيبين.',
      tone: 'slate',
    };
  }

  const currentChoice = selectedChoice(trace.choiceSlots[0]);
  const nextChoice = selectedChoice(nextTrace.choiceSlots[0]);
  if (trace.positionRank !== undefined && nextTrace.positionRank !== undefined &&
      trace.positionRank !== nextTrace.positionRank) {
    if (
      currentChoice?.explicitVariantRank !== undefined ||
      nextChoice?.explicitVariantRank !== undefined
    ) {
      return {
        heading: 'رتبة الموضع الصريحة',
        detail: 'قدّم المحرك الاختلاف بحسب الرتبة الصريحة المحفوظة في بيانات الاختلاف قبل الرجوع إلى موضعه في اتجاه القراءة.',
        tone: 'violet',
        currentChoice,
        nextChoice,
      };
    }
    const traversal = trace.traversal ?? 'END_TO_START';
    return {
      heading: traversal === 'END_TO_START' ? 'السير من آخر الآية إلى أولها' : 'السير من أول الآية إلى آخرها',
      detail: traversal === 'END_TO_START'
        ? 'اعتمد المحرك نهاية مدى الاختلاف نقطة ارتكاز، وبدأ بالموضع الأبعد في اتجاه القراءة من آخر الآية.'
        : 'اعتمد المحرك بداية مدى الاختلاف نقطة ارتكاز، وبدأ بالموضع الأسبق في اتجاه القراءة من أول الآية.',
      tone: 'blue',
      currentChoice,
      nextChoice,
    };
  }

  const different = firstDifferentSlot(trace.choiceSlots, nextTrace.choiceSlots);
  if (different) {
    return choiceReason(different.current, different.next) ?? {
      heading: 'ترتيب الأوجه داخل الموضع',
      detail: 'قدّم المحرك الخيار الأول بحسب قاعدة ترتيب الأوجه المفعّلة.',
      tone: 'amber',
      currentChoice: different.current,
      nextChoice: different.next,
    };
  }

  return {
    heading: 'ترتيب التوليد الحتمي',
    detail: 'لم يظهر اختلاف في مفاتيح الأولوية المسجلة بين السطرين؛ استعمل المحرك قاعدة الفصل الحتمية النهائية.',
    tone: 'slate',
    currentChoice,
    nextChoice,
  };
}

function ChoiceCard({ choice, label }: { choice?: ClassicLineOrderChoice; label: string }) {
  if (!choice) return null;
  return (
    <div className="min-w-0 rounded-lg border border-stone-200 bg-white p-3">
      <p className="mb-2 text-[10px] font-semibold text-stone-500">{label}</p>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 h-3 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: choice.color }} />
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-stone-900">{choice.title}</p>
          <p className="mt-1 text-[11px] text-stone-600">{choice.ruleLabel}</p>
          {choice.readingLabel && <p className="mt-1 text-[10px] text-stone-500">{choice.readingLabel}</p>}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">{choice.categoryLabel}</span>
        {choice.explicitVariantRank !== undefined && (
          <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] text-violet-800">رتبة اختلاف {ar(choice.explicitVariantRank)}</span>
        )}
        {choice.alternativeOrderIndex !== undefined && (
          <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] text-violet-800">ترتيب وجه {ar(choice.alternativeOrderIndex + 1)}</span>
        )}
        {choice.strengthRank !== undefined && (
          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-800">قوة {ar(choice.strengthRank)}</span>
        )}
        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">موضع {ar(choice.startPosition)}–{ar(choice.endPosition)}</span>
      </div>
    </div>
  );
}

export function EngineOrderTraceDialog({
  line,
  nextLine,
  lineIndex,
  totalLines,
  onClose,
}: EngineOrderTraceDialogProps) {
  const trace = line.orderTrace;
  const reason = explainOrdering(line, nextLine, lineIndex);
  const tone = TONE[reason.tone];
  const nextRank = nextLine?.orderTrace?.finalIndex;

  return (
    <div
      data-ui-id="A2214"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="أثر ترتيب سطر المحرك"
      onClick={onClose}
    >
      <section
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        dir="rtl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-stone-200 bg-slate-50 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">أثر ترتيب السطر</h2>
              <span className={'rounded-full px-2 py-0.5 text-[10px] font-semibold ' + tone.pill}>
                {reason.heading}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              مقارنة مباشرة بين هذا السطر والسطر الذي يليه، مع عرض الاختيار الذي رجّح التقديم.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100">
            إغلاق
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-blue-800">السطر الحالي</span>
                <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">الرتبة {ar(lineIndex + 1)}</span>
              </div>
              <p className="mt-2 text-sm font-bold text-slate-900">{line.label || line.ruleLabel}</p>
              <p className="mt-1 text-[11px] text-slate-600">{line.primaryNarratorName}</p>
              {trace?.leadUnitLabel && <p className="mt-1 text-[10px] text-slate-500">وحدة القراءة: {trace.leadUnitLabel}</p>}
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-stone-600">السطر التالي</span>
                <span className="rounded bg-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                  {nextLine ? 'الرتبة ' + ar(nextRank !== undefined ? nextRank + 1 : lineIndex + 2) : 'لا يوجد'}
                </span>
              </div>
              {nextLine ? (
                <>
                  <p className="mt-2 text-sm font-bold text-slate-900">{nextLine.label || nextLine.ruleLabel}</p>
                  <p className="mt-1 text-[11px] text-slate-600">{nextLine.primaryNarratorName}</p>
                  {nextLine.orderTrace?.leadUnitLabel && <p className="mt-1 text-[10px] text-slate-500">وحدة القراءة: {nextLine.orderTrace.leadUnitLabel}</p>}
                </>
              ) : <p className="mt-2 text-xs text-stone-500">هذا آخر سطر في القائمة الحالية.</p>}
            </div>
          </div>

          <div className={'rounded-xl border-r-4 p-4 ' + tone.panel + ' ' + tone.border}>
            <div className="flex items-center gap-2">
              <span className={'h-2.5 w-2.5 rounded-full ' + tone.dot} />
              <h3 className={'text-sm font-extrabold ' + tone.text}>لماذا قُدّم هذا السطر؟</h3>
            </div>
            <p className={'mt-2 text-xs leading-7 ' + tone.text}>{reason.detail}</p>
            {trace?.leadOrder !== undefined && (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-lg border border-white/80 bg-white/80 px-2.5 py-1 text-[10px] text-slate-700">ترتيب الوحدة: {ar(trace.leadOrder)}</span>
                {trace.rankInLead !== undefined && <span className="rounded-lg border border-white/80 bg-white/80 px-2.5 py-1 text-[10px] text-slate-700">تركيب الرائد: {ar(trace.rankInLead + 1)}</span>}
              </div>
            )}
          </div>

          {(reason.currentChoice || reason.nextChoice) && (
            <div className="grid gap-3 md:grid-cols-2">
              <ChoiceCard choice={reason.currentChoice} label="الاختيار الذي قدّم السطر الحالي" />
              <ChoiceCard choice={reason.nextChoice} label="اختيار السطر التالي" />
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-white p-3">
            <h3 className="text-xs font-bold text-stone-800">مصادر الترتيب المسجلة</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <TraceFact label="طريقة البناء" value={trace?.mode === 'COMBINED' ? 'تركيب قراءة كامل' : 'سطر لكل اختلاف/وجه'} />
              <TraceFact label="ترتيب المحرك قبل التصحيح" value={trace?.engineIndex !== undefined ? ar(trace.engineIndex + 1) : 'غير مسجل'} />
              <TraceFact label="الرتبة النهائية" value={trace?.finalIndex !== undefined ? ar(trace.finalIndex + 1) : ar(lineIndex + 1)} />
              <TraceFact label="اتجاه المرور" value={trace?.traversal === 'END_TO_START' ? 'من آخر الآية إلى أولها' : trace?.traversal === 'START_TO_END' ? 'من أول الآية إلى آخرها' : 'حسب وحدات القراءة'} />
              {trace?.documentOrderRank !== undefined && <TraceFact label="ترتيب المستند اليدوي" value={ar(trace.documentOrderRank)} />}
              {trace?.globalOrderRank !== undefined && <TraceFact label="ترتيب القاعدة العامة" value={ar(trace.globalOrderRank)} />}
            </div>
            {trace?.adjustedByEditor && (
              <p className="mt-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-[11px] leading-6 text-violet-900">
                هذا السطر يحمل تصحيحًا يدويًا في العلاقات أو الأجزاء؛ يعرض الأثر ترتيب المحرك قبل هذا التصحيح وبعده.
              </p>
            )}
          </div>
          <p className="text-[10px] leading-5 text-stone-400">
            هذا التتبع يشرح ترتيب العرض الفعلي المسجل أثناء التوليد، ولا يغيّر بيانات القراءة أو قواعد المحرك.
          </p>
        </div>
        <footer className="flex items-center justify-between border-t border-stone-200 bg-stone-50 px-5 py-3 text-[10px] text-stone-500">
          <span>السطر {ar(lineIndex + 1)} من {ar(totalLines)}</span>
          <span>تتبع المحرك · Engine Trace</span>
        </footer>
      </section>
    </div>
  );
}

function TraceFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-stone-50 px-3 py-2">
      <p className="text-[10px] text-stone-500">{label}</p>
      <p className="mt-1 text-xs font-bold text-stone-800">{value}</p>
    </div>
  );
}
