// لوحة الاختلافات - Variants Panel
// مشروع التشجير - نظام القراءات العشر
//
// هذه اللوحة هي مكان العمل العلمي الفعلي: عرض اختلافات الآية، وإضافة اختلاف
// جديد من الكلمات المعلّمة، وتحرير الأوجه ونطاقاتها وأدلتها.
//
// ترتيب العرض يتبع القاعدة المعتمدة: من آخر الآية إلى أولها.

'use client';

import { selectRange } from '@/lib/tashjeer/multi-selection';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useEditorStore } from '@/stores/editor-store';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { documentWindowWords } from '@/lib/tashjeer/reading-window';
import { toArabicDigits } from '@/lib/utils/arabic-numbers';
import { useTransmissionCatalog } from '@/hooks/useTransmissionCatalog';
import { CATEGORY_LABELS } from '@/lib/tashjeer/branch-engine';
import { getCategoryColor, getCategorySoftColor } from '@/lib/tashjeer/color-system';
import { describeScope, resolveScope } from '@/lib/tashjeer/scope';
import { VariantEditor } from './VariantEditor';
import { GlobalRuleBuilder, type GlobalRuleSeed } from './GlobalRuleBuilder';
import { RulesIndexDialog } from './RulesIndexDialog';
import { characterCount, rangeFromCharacterAnchors, textForCharacterRange } from '@/lib/quran-logic/characters';
import { listGlobalRules, type GlobalRule } from '@/lib/storage/global-rules-store';
import { findGlobalRuleMatchesInAyah } from '@/lib/quran-logic/global-rule-engine';
import { deletedOccurrenceIds, occurrenceIdFor } from '@/lib/storage/rule-occurrences-store';
import { useRuleOccurrences } from '@/hooks/useRuleOccurrences';
import { RuleOccurrenceReview } from './RuleOccurrenceReview';
import type { Variant } from '@/types/tashjeer';
import type { VariantCategory } from '@/types';
import { buildLociFromMarks, describeLoci, lociOfVariant } from '@/lib/tashjeer/loci';
import { createEntityId } from '@/lib/tashjeer/model/v8';


export function VariantsPanel() {
  const {
    document,
    markedPositions,
    markedCharacters,
    markingMode,
    selectedVariantId,
    selectedAlternativeId,
    selectVariant,
    selectAlternative,
    multiSelection,
    setMultiSelection,
    requestDeleteItems,
    updateVariant,
    addVariant,
    clearMarks,
    refreshDerivedBranches,
    openAyah,
    newVariantRequest,
  } = useEditorStore();
  // آخر طلب إنشاء اختلاف جديد استُهلك من الاختصار N أو زر «إضافة اختلاف».
  const consumedNewVariantRequest = useRef(0);
  // رسالة حالة تعدد الاختلافات لموضع واحد (حزمة 05 — معيار القبول ٢).
  const multiDifferenceNotice = useEditorStore((state) => state.multiDifferenceNotice);
  const clearMultiDifferenceNotice = useEditorStore((state) => state.clearMultiDifferenceNotice);

  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [showGlobalBuilder, setShowGlobalBuilder] = useState(false);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);
  const [globalBuilderKind, setGlobalBuilderKind] = useState<'CHARACTERS' | 'MORPHOLOGY'>('CHARACTERS');
  const [globalBuilderSeed, setGlobalBuilderSeed] = useState<GlobalRuleSeed | undefined>(undefined);
  // مدى حروف بديل عن التحديد الحالي، يُستعمل عند تعميم اختلاف حرفي قائم.
  const [globalBuilderRange, setGlobalBuilderRange] = useState<import('@/types/tashjeer').CharacterRange | null>(null);
  const [reviewingRule, setReviewingRule] = useState<GlobalRule | null>(null);
  const [showRulesIndex, setShowRulesIndex] = useState(false);
  const [creatingNewVariant, setCreatingNewVariant] = useState(false);
  const [listSearch, setListSearch] = useState('');
  // مرجع الصف المحدد: يُرسم دائمًا حتى خارج نافذة التنافذ ليعمل التمرير إليه.
  const selectedRowRef = useRef<HTMLLIElement>(null);
  // استثناءات المواضع كلها: تغيّرها يعيد حساب عدّادات هذه اللوحة فورا.
  const occurrences = useRuleOccurrences();
  const catalog = useTransmissionCatalog();

  const words = useMemo(
    () => documentWindowWords(document),
    [document]
  );

  const markedCharacterRange = useMemo(
    () => rangeFromCharacterAnchors(markedCharacters),
    [markedCharacters]
  );

  const draftLoci = useMemo(() => {
    const wordLengths = new Map(words.map((word) => [word.position, characterCount(word.text)]));
    return buildLociFromMarks({
      mode: markingMode,
      positions: markedPositions,
      characters: markedCharacters,
      wordLengths,
    });
  }, [markingMode, markedCharacters, markedPositions, words]);

  const markedText = useMemo(() => {
    if (draftLoci.length === 0) return '';
    return draftLoci
      .map((locus) =>
        locus.characterRange
          ? textForCharacterRange(words, locus.characterRange)
          : words
              .filter((word) => word.position >= locus.startPosition && word.position <= locus.endPosition)
              .map((word) => word.text)
              .join(' ')
      )
      .filter(Boolean)
      .join('  ·  ');
  }, [draftLoci, words]);

  const hasMarks = draftLoci.length > 0;

  const visibleVariants = useMemo(() => {
    const query = listSearch.trim().toLowerCase();
    if (!query || !document) return document?.variants ?? [];
    return document.variants.filter((variant) => {
      const title = variant.title.toLowerCase();
      const category = CATEGORY_LABELS[variant.category] ?? variant.category;
      const status = variant.status.toLowerCase();
      const source = variant.isGlobalDerived ? 'قاعدة عامة' : variant.origin === 'EDITOR' ? 'محرر' : 'محرك';
      return (
        title.includes(query) ||
        category.includes(query) ||
        status.includes(query) ||
        source.includes(query)
      );
    });
  }, [document, listSearch]);


  const activeGlobalRules = useMemo(() => {
    if (!document) return [];
    // المفتاح ضمن الاعتماديات ليُعاد العدّ بعد حذف موضع أو إرجاعه.
    void occurrences.key;
    const deleted = deletedOccurrenceIds();

    return listGlobalRules()
      .filter((rule) => rule.isActive && rule.pattern)
      .map((rule) => {
        const matches = findGlobalRuleMatchesInAyah(rule, document.ayahKey);
        const removedHere = matches.filter((match) => deleted.has(occurrenceIdFor(rule.id, match))).length;
        return { rule, matches, removedHere };
      })
      .filter((item) => item.matches.length > 0);
  }, [document, occurrences.key]);


  // الاختصار N أو زر «إضافة اختلاف» ينشئ اختلافا جديدا مباشرة.
  useEffect(() => {
    if (newVariantRequest > consumedNewVariantRequest.current) {
      consumedNewVariantRequest.current = newVariantRequest;
      handleCreateNewVariant();
    }
  }, [newVariantRequest]);

  // الخطافات تُستدعى بالترتيب نفسه في كل تصيير: لا توضع بعد عودة مشروطة.
  // الاختلاف الجديد الذي يُنشأ الآن ليُحرر (نحدده بالـ id الذي عيّناه handleCreateNewVariant)
  const [newVariantId, setNewVariantId] = useState<string | null>(null);

  if (!document) return null;

  const editingVariant = document.variants.find((variant) => variant.id === editingVariantId);
  const newVariantDraft = newVariantId ? document.variants.find((v) => v.id === newVariantId) : null;

  /**
   * القاعدة العامة تحتاج نمطا حرفيا محددا. في اختلاف الكلمات نحوّل مدى
   * الكلمات المتصل إلى حروفه كاملة، فلا نُعمّم عنوان الحكم وحده بلا شاهد.
   * الاختلافات متعددة المواضع المتباعدة تحتاج إنشاء قاعدة مستقلة لكل نمط.
   */
  const generalizationRangeFor = (variant: Variant) => {
    const loci = variant.loci ?? [];
    if (loci.length > 1) return null;
    const locus = loci[0];
    const startPosition = locus?.startPosition ?? variant.startPosition;
    const endPosition = locus?.endPosition ?? variant.endPosition;
    const startWord = words.find((word) => word.position === startPosition);
    const endWord = words.find((word) => word.position === endPosition);
    if (!startWord || !endWord) return null;
    return variant.characterRange ?? locus?.characterRange ?? {
      start: { position: startPosition, characterIndex: 1 },
      end: { position: endPosition, characterIndex: characterCount(endWord.text) },
    };
  };

  const openGeneralization = (variant: Variant, closeEditor = false) => {
    const range = generalizationRangeFor(variant);
    const selectedFace = selectedVariantId === variant.id
      ? variant.alternatives.find((alternative) => alternative.id === selectedAlternativeId && !alternative.isBase)
      : undefined;
    const first = selectedFace ?? variant.alternatives.find((alternative) => !alternative.isBase);
    if (!range || !first) {
      setGlobalNotice('لا يمكن تعميم هذا الاختلاف تلقائيا: اختر موضعا متصلا ووجها غير أساسي أولا.');
      return;
    }
    if (closeEditor) {
      setEditingVariantId(null);
      setCreatingNewVariant(false);
      setNewVariantId(null);
    }
    setGlobalBuilderKind('CHARACTERS');
    setGlobalBuilderRange(range);
    setGlobalBuilderSeed({
      title: variant.title,
      category: variant.category,
      scope: first.scope,
      ruleLabel: first.ruleLabel ?? first.label,
      maddHarakat: first.maddHarakat,
      description: variant.description,
      sourceRef: variant.sourceRef,
      strengthDegreeId: first.strengthDegreeId,
      strengthByNarrator: first.strengthByNarrator,
      orderRank: variant.orderRank,
    });
    setShowGlobalBuilder(true);
  };

  /**
   * إنشاء اختلاف جديد فارغ من التحديد الحالي، ثم فتح محرره مباشرة.
   * هذا هو استبدال زر «الإنشاء الذكي» (A116) القديم — إنشاء مباشر بلا معالج.
   */
  const handleCreateNewVariant = () => {
    if (!document) return;
    
    // استعمل التحديد الحالي إن وجد، وإلا ابدأ من الكلمة الأولى
    let startPos = 1;
    let endPos = 1;
    let targetKind: 'WORDS' | 'CHARACTERS' = 'WORDS';
    let charRange;
    let lociData;

    if (draftLoci.length > 0) {
      const first = draftLoci[0]!;
      startPos = first.startPosition;
      endPos = first.endPosition;
      if (first.characterRange) {
        targetKind = 'CHARACTERS';
        charRange = first.characterRange;
      }
      if (draftLoci.length > 1) {
        lociData = draftLoci;
        const bounds = { startPosition: Math.min(...draftLoci.map(l => l.startPosition)), endPosition: Math.max(...draftLoci.map(l => l.endPosition)) };
        startPos = bounds.startPosition;
        endPos = bounds.endPosition;
      }
    }

    const baseText = startPos === endPos ? (words.find(w => w.position === startPos)?.text ?? '') : markedText.trim();
    const newId = createEntityId('d');
    
    const newVariant = {
      id: newId,
      category: 'FARSH' as VariantCategory,
      title: baseText || 'اختلاف جديد',
      startPosition: startPos,
      endPosition: endPos,
      targetKind,
      characterRange: charRange,
      loci: lociData,
      alternatives: [
        {
          id: `${newId}-base`,
          text: baseText || '',
          label: 'وجه المصحف',
          scope: { kind: 'ALL' as const },
          isBase: true,
        },
        {
          id: `${newId}-alt-1`,
          text: '',
          label: 'وجه جديد',
          scope: { kind: 'NARRATORS' as const, narratorIds: [] },
        },
      ],
      status: 'DRAFT' as const,
      origin: 'EDITOR' as const,
    };

    addVariant(newVariant);
    setEditingVariantId(newId);
    setNewVariantId(newId);
    setCreatingNewVariant(true);
    clearMarks();
  };

  return (
    <aside data-ui-id="A114" className="editor-side-panel editor-variants-panel flex h-full min-h-0 w-[340px] shrink-0 flex-col overflow-hidden border-s border-line bg-panel">
      <header data-ui-id="A1562" className="border-b border-stone-200 px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-stone-900">اختلافات الآية</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {toArabicDigits(document.variants.length)} اختلافا — مرتبة من آخر الآية إلى أولها
            </p>
          </div>
          <button
            type="button"
            data-ui-id="A115"
            onClick={() => setShowRulesIndex(true)}
            className="shrink-0 rounded border border-violet-200 px-2 py-1 text-[10px] text-violet-800 hover:bg-violet-50"
            title="فهرس القواعد والاختلافات كاملا داخل المحرر: بحث وتتبع وتحرير"
          >
            الفهرس
          </button>
        </div>
      </header>

      {/* إرشاد منهجي مختصر: كل موضع اختلاف مستقل، والمحرك هو الذي يجمع. */}
      <p className="border-b border-stone-100 bg-emerald-50/60 px-4 py-2 text-[11px] leading-relaxed text-emerald-950">
        علّم الكلمات أو الحروف المتباعدة: كل موضع علامة مستقلة على السطر نفسه، بلا خط يملأ ما
        بينهما. سجّل المد والفرش والأصول اختلافا اختلافا؛ يجمعها المحرك في سطر الراوي ويضرب أوجهه.
      </p>

      {/* رسالة حالة تعدد الاختلافات لموضع واحد (حزمة 05/AC-2): الإضافة استقلت
          ولم تستبدل السابق ولا تدمجه — والقرار (تنافٍ/ارتباط) على المحرك. */}
      {multiDifferenceNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2"
        >
          <p className="text-[11px] leading-relaxed text-amber-950">{multiDifferenceNotice}</p>
          <button data-ui-id="A1563"
            type="button"
            onClick={clearMultiDifferenceNotice}
            className="shrink-0 rounded border border-amber-300 px-1.5 py-0.5 text-[10px] text-amber-900 hover:bg-amber-100"
            title="إخفاء الرسالة"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* القواعد العامة المطبقة على هذه الآية، مع بقائها محفوظة مرة واحدة فقط. */}
      <section data-ui-id="A1564" className="border-b border-stone-200 bg-violet-50/50 px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-violet-950">قواعد عامة في هذا الموضع</h3>
            <p className="mt-0.5 text-[11px] leading-relaxed text-violet-900/75">
              تظهر هنا النتائج المشتقة من قواعد المصحف، ولا تُنسخ إلى قائمة اختلافات الآية.
            </p>
          </div>
          <button data-ui-id="A1565"
            type="button"
            onClick={() => {
              setGlobalBuilderKind('MORPHOLOGY');
              setGlobalBuilderSeed(undefined);
              setGlobalBuilderRange(null);
              setShowGlobalBuilder(true);
            }}
            className="shrink-0 rounded border border-violet-300 bg-white px-2 py-1 text-[10px] text-violet-900 hover:bg-violet-100"
            title="قاعدة بالمعايير النحوية والصرفية: كلمة أو سلسلة كلمات متجاورة"
          >
            + قاعدة نحوية
          </button>
        </div>
        {globalNotice && (
          <p role="status" className="mt-2 rounded bg-emerald-50 px-2 py-1.5 text-[11px] text-emerald-800">{globalNotice}</p>
        )}
        {activeGlobalRules.length === 0 ? (
          <p className="mt-2 text-[11px] text-violet-900/65">لا توجد قاعدة نمطية نشطة مطابقة لهذه الآية.</p>
        ) : (
          <ul data-ui-id="A1566" className="mt-2 space-y-1.5">
            {activeGlobalRules.map(({ rule, matches, removedHere }) => (
              <li data-ui-id="A1567" key={rule.id} className="rounded border border-violet-100 bg-white px-2 py-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-medium text-stone-800">{rule.ruleLabel || rule.title}</span>
                  <span className="shrink-0 text-violet-800">
                    {matches.length - removedHere} من {matches.length} موضع
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  {removedHere > 0 ? (
                    <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-800">
                      حُذف هنا {removedHere} موضعا
                    </span>
                  ) : (
                    <span className="text-[10px] text-stone-400">مطبَّقة في هذه الآية</span>
                  )}
                  <button data-ui-id="A1568"
                    type="button"
                    onClick={() => setReviewingRule(rule)}
                    className="shrink-0 rounded border border-violet-300 px-1.5 py-0.5 text-[10px] text-violet-900 hover:bg-violet-50"
                    title="مراجعة مواضع القاعدة في المصحف كله موضعا موضعا"
                  >
                    تتبّع المواضع
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* إنشاء اختلاف جديد مباشر (استبدال A116 القديم) */}
      <section data-ui-id="A1569" className="border-b border-stone-200 bg-stone-50 px-4 py-3">
        <h3 className="text-xs font-semibold text-stone-700">اختلاف جديد</h3>

        {!hasMarks ? (
          <div className="mt-1.5 space-y-2">
            <p className="text-xs leading-relaxed text-stone-500">
              فعّل أداة التعليم (M) ثم انقر الكلمات أو الحروف، ثم اضف الاختلاف مباشرة.
              يمكنك تحديد الموضع بدقة من داخل محرر الاختلاف.
            </p>
            <button
              type="button"
              data-ui-id="A116"
              onClick={handleCreateNewVariant}
              className="w-full rounded-md border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-950 hover:bg-emerald-100"
              title="إضافة اختلاف جديد وفتح محرره مباشرة"
            >
              + إضافة اختلاف
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-2">
            <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2">
              <p
                className="text-base leading-loose text-stone-900"
                style={{ fontFamily: "'Amiri Quran', 'Amiri', serif" }}
              >
                {markedText}
              </p>
              <p className="mt-1 text-[11px] text-stone-500">
                {toArabicDigits(draftLoci.length)} موضعا منفصلا: {toArabicDigits(describeLoci(draftLoci))}
              </p>
            </div>

            <button
              type="button"
              data-ui-id="A116"
              onClick={handleCreateNewVariant}
              className="w-full rounded-md border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-950 hover:bg-emerald-100"
              title="إنشاء اختلاف على الموضع المحدد وفتح محرره"
            >
              + إضافة اختلاف على الموضع المحدد
            </button>

            <div className="grid gap-2 sm:grid-cols-2">
              {markingMode === 'CHARACTERS' && markedCharacterRange && (
                <button data-ui-id="A1574"
                  type="button"
                  onClick={() => {
                    setGlobalBuilderKind('CHARACTERS');
                    setGlobalBuilderSeed(undefined);
                    setGlobalBuilderRange(null);
                    setShowGlobalBuilder(true);
                  }}
                  className="rounded-md border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-900 hover:bg-violet-100"
                  title="حفظ نمط الحروف وتطبيقه في كل المصحف"
                >
                  حفظ كقاعدة في كل المصحف
                </button>
              )}
              <button data-ui-id="A1575"
                type="button"
                onClick={clearMarks}
                className="rounded-md border border-stone-300 px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-100 sm:col-span-2"
              >
                إلغاء التحديد
              </button>
            </div>
          </div>
        )}
      </section>

      <div data-ui-id="A1576"
        onKeyDown={(event) => {
          // Ctrl+A داخل القائمة يحدد كل المعروض/المصفّى (FR-ED-07) — لا
          // يلزم تركيز صف بعينه: أي تركيز داخل اللوحة (الرأس أو منطقة
          // التمرير) يكفي، وحقول الإدخال مستثناة عبر فحص الهدف.
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
            const tag = (event.target as HTMLElement).tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            event.preventDefault();
            setMultiSelection({ kind: 'DIFFERENCE', ids: visibleVariants.map((item) => item.id) });
          }
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
      <ScrollableList
        itemCount={visibleVariants.length}
        ariaLabel="قائمة اختلافات الآية"
        estimateHeight={132}
        header={
          <div className="space-y-2 px-4 py-2">
            <input
              type="search"
              data-ui-id="A117"
              value={listSearch}
              onChange={(event) => setListSearch(event.target.value)}
              placeholder="بحث فوري: نص، فئة، حالة، مصدر…"
              aria-label="بحث في اختلافات الآية"
              className="w-full rounded-md border border-stone-300 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
            />
            {multiSelection?.kind === 'DIFFERENCE' && multiSelection.ids.length > 0 && (
              <div
                role="toolbar"
                data-ui-id="A119"
                aria-label="إجراءات التحديد المتعدد"
                className="flex flex-wrap items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50/80 px-2 py-1.5"
              >
                <span className="text-[11px] font-medium text-emerald-900">
                  المحدد: {toArabicDigits(multiSelection.ids.length)} {multiSelection.ids.length === 1 ? 'اختلاف' : multiSelection.ids.length === 2 ? 'اختلافان' : 'اختلافات'}
                </span>
                <button
                  type="button"
                  data-ui-id="A333"
                  className="rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                  onClick={() => void requestDeleteItems({ kind: 'DIFFERENCE', ids: multiSelection.ids })}
                  title="حذف كل الاختلافات المحددة دفعة واحدة — بتأكيد كمي وقابل للتراجع"
                >
                  حذف المحدد
                </button>
                <button data-ui-id="A1577"
                  type="button"
                  className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-700 hover:bg-stone-50"
                  onClick={() => useEditorStore.getState().copySelection()}
                  title="نسخ المحدد إلى الحافظة (Ctrl+C) ثم الصقه بـ Ctrl+V"
                >
                  نسخ
                </button>
                <button data-ui-id="A1578"
                  type="button"
                  className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-700 hover:bg-stone-50"
                  onClick={() => setMultiSelection(null)}
                  title="تفريغ التحديد المتعدد"
                >
                  تفريغ
                </button>
                <span className="ms-auto text-[10px] text-stone-400">Ctrl+نقر إضافة · Shift+نقر مدى · Ctrl+A كل المعروض</span>
              </div>
            )}
          </div>
        }
        emptyState={
          <p className="px-4 py-6 text-center text-xs text-stone-500">
            {document.variants.length === 0
              ? 'لا توجد اختلافات مسجّلة في هذه الآية بعد.'
              : 'لا نتائج مطابقة للبحث أو التصفية.'}
          </p>
        }
        activeIndex={visibleVariants.findIndex((variant) => variant.id === selectedVariantId)}
        renderWindow={(range) => (
          <ul data-ui-id="A118" className="divide-y divide-stone-100">
            {visibleVariants.map((variant, index) => {
              // خارج النافذة: لا يُرسم إلا الصف المحدد (ليبقى التمرير إليه ممكنا).
              if (range.active && (index < range.start || index > range.end) && variant.id !== selectedVariantId) {
                return null;
              }
              return (
              <VariantRow
                key={variant.id}
                variant={variant}
                catalog={catalog}
                isSelected={variant.id === selectedVariantId}
                selectedAlternativeId={variant.id === selectedVariantId ? selectedAlternativeId : null}
                  rowRef={variant.id === selectedVariantId ? selectedRowRef : undefined}
                  listIndex={index}
                  onMeasure={(element) => range.measure(index, element)}
                  isChecked={multiSelection?.kind === 'DIFFERENCE' && multiSelection.ids.includes(variant.id)}
                  onSelect={(event) => {
                  // Shift للمدى وCtrl للإضافة على الاختلافات الظاهرة (FR-ED-07)؛
                  // النقرة العادية تحديد واحد عبر التحديد الموحد.
                  if (event.shiftKey || event.ctrlKey || event.metaKey) {
                    const ids = visibleVariants.map((item) => item.id);
                    setMultiSelection(
                      selectRange(
                        multiSelection?.kind === 'DIFFERENCE'
                          ? multiSelection
                          : { kind: 'DIFFERENCE', ids: [] },
                        variant.id,
                        ids,
                        { shift: event.shiftKey, toggle: event.ctrlKey || event.metaKey }
                      )
                    );
                    return;
                  }
                  selectVariant(variant.id);
                }}
                onSelectAlternative={(alternativeId) => selectAlternative(variant.id, alternativeId)}
                onRecitationModeChange={(recitationMode) => updateVariant(variant.id, { recitationMode })}
                onEdit={() => setEditingVariantId(variant.id)}
                onGeneralize={
                  generalizationRangeFor(variant) && variant.alternatives.some((alternative) => !alternative.isBase)
                    ? () => openGeneralization(variant)
                    : undefined
                }
                onDelete={() => void requestDeleteItems({ kind: 'DIFFERENCE', ids: [variant.id] })}
                onBulkDeleteFaces={(faceIds) => requestDeleteItems({ kind: 'FACE', ownerId: variant.id, ids: faceIds })}
              />
              );
            })}
          </ul>
        )}
      />
      </div>

      {(editingVariant || newVariantDraft) && (
        <VariantEditor
          variant={editingVariant ?? newVariantDraft!}
          onClose={() => {
            setEditingVariantId(null);
            setCreatingNewVariant(false);
            setNewVariantId(null);
          }}
          onGeneralize={
            (editingVariant ?? newVariantDraft) &&
            generalizationRangeFor(editingVariant ?? newVariantDraft!) &&
            (editingVariant ?? newVariantDraft)!.alternatives.some((alternative) => !alternative.isBase)
              ? () => openGeneralization(editingVariant ?? newVariantDraft!, true)
              : undefined
          }
        />
      )}

      {reviewingRule && (
        <RuleOccurrenceReview
          rule={reviewingRule}
          startAtAyahKey={document.ayahKey}
          onOpenInEditor={(ayahKey) => {
            setReviewingRule(null);
            refreshDerivedBranches();
            openAyah(ayahKey);
          }}
          onClose={() => {
            setReviewingRule(null);
            refreshDerivedBranches();
          }}
        />
      )}

      {showGlobalBuilder && (
        <GlobalRuleBuilder
          ayahKey={document.ayahKey}
          characterRange={globalBuilderRange ?? markedCharacterRange}
          initialKind={globalBuilderKind}
          seed={globalBuilderSeed}
          onClose={() => {
            setShowGlobalBuilder(false);
            setGlobalBuilderSeed(undefined);
            setGlobalBuilderRange(null);
          }}
          onSaved={(rule, matchCount) => {
            setShowGlobalBuilder(false);
            setGlobalBuilderSeed(undefined);
            setGlobalBuilderRange(null);
            clearMarks();
            refreshDerivedBranches();
            setGlobalNotice(`تم حفظ القاعدة وتطبيقها على ${matchCount} موضع في المصحف.`);
            // بعد الحفظ يُفتح التتبع مباشرة ليدقق المحقق المواضع واحدا واحدا.
            setReviewingRule(rule);
          }}
        />
      )}

      {showRulesIndex && (
        <RulesIndexDialog
          currentAyahKey={document.ayahKey}
          onClose={() => setShowRulesIndex(false)}
          onNavigate={(ayahKey, variantId) => {
            openAyah(ayahKey);
            if (variantId) selectVariant(variantId);
          }}
          onRulesChanged={refreshDerivedBranches}
        />
      )}
    </aside>
  );
}

// ==================== صف الاختلاف ====================

function VariantRow({
  variant,
  catalog,
  isSelected,
  selectedAlternativeId,
  rowRef,
  listIndex,
  onMeasure,
  onSelect,
  isChecked,
  onSelectAlternative,
  onRecitationModeChange,
  onEdit,
  onGeneralize,
  onDelete,
  onBulkDeleteFaces,
}: {
  variant: Variant;
  catalog: import('@/lib/transmissions/catalog').TransmissionCatalog;
  isSelected: boolean;
  selectedAlternativeId: string | null;
  rowRef?: RefObject<HTMLLIElement | null>;
  /** فهرس الصف في القائمة المرئية: يمكّن التمركز الدقيق (data-list-index). */
  listIndex?: number;
  /** قياس ارتفاع الصف للتنافذ (اختياري). */
  onMeasure?: (element: HTMLLIElement | null) => void;
  isChecked?: boolean;
  onSelect: (event: React.MouseEvent) => void;
  onSelectAlternative: (alternativeId: string) => void;
  onRecitationModeChange: (mode: Variant['recitationMode']) => void;
  onEdit: () => void;
  /** يحوّل هذا الاختلاف الحرفي إلى قاعدة عامة على المصحف كله. */
  onGeneralize?: () => void;
  onDelete: () => void;
  /** يحذف الأوجه المحددة دفعة واحدة (FR-ED-07). */
  onBulkDeleteFaces: (faceIds: string[]) => Promise<boolean>;
}) {
  const drawnAlternatives = variant.alternatives.filter((alternative) => !alternative.isBase);
  const multi = useEditorStore((state) => state.multiSelection);
  const setMulti = useEditorStore((state) => state.setMultiSelection);
  const checkedFaces = new Set(multi?.kind === 'FACE' && multi.ownerId === variant.id ? multi.ids : []);
  const setCheckedFaces = (faces: Set<string>) => setMulti({ kind: 'FACE', ownerId: variant.id, ids: [...faces], anchor: multi?.anchor });
  const copyFaces = useEditorStore((state) => state.copyFaces);
  const listRef = useRef<HTMLUListElement | null>(null);
  const chooseFace = (faceId: string, modifiers: { shift?: boolean; toggle?: boolean }) => {
    onSelectAlternative(faceId);
    setMulti(selectRange(multi?.kind === 'FACE' && multi.ownerId === variant.id ? multi : { kind: 'FACE', ownerId: variant.id, ids: [] }, faceId, variant.alternatives.map((face) => face.id), modifiers));
  };
  const toggleFaceCheck = (faceId: string) => chooseFace(faceId, { toggle: true });
  const rangeFaceCheck = (faceId: string) => chooseFace(faceId, { shift: true });

  /** Ctrl+A داخل قائمة الأوجه يحدد كل الأوجه، وCtrl+C ينسخ المحدد. */
  const handleFaceListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const modifier = event.ctrlKey || event.metaKey;
    if (!modifier) return;
    if (event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      event.stopPropagation();
      setCheckedFaces(new Set(variant.alternatives.map((alternative) => alternative.id)));
    } else if (event.key.toLowerCase() === 'x' && checkedFaces.size > 0) {
      event.preventDefault(); event.stopPropagation();
      useEditorStore.getState().cutSelection();
    } else if ((event.key === 'c' || event.key === 'C') && checkedFaces.size > 0) {
      event.preventDefault();
      event.stopPropagation();
      copyFaces(variant.id, [...checkedFaces]);
    }
  };

  return (
    <li data-ui-id="A1579"
      ref={(element) => {
        if (rowRef) rowRef.current = element;
        onMeasure?.(element);
      }}
      data-difference-id={variant.id}
      data-list-index={listIndex}
      className={
        isChecked
          ? 'bg-cyan-50 ring-2 ring-inset ring-cyan-300'
          : isSelected
            ? 'bg-emerald-50/70'
            : undefined
      }
    >
      <div className="px-4 py-3">
        <button data-ui-id="A1580" type="button" onClick={onSelect} className="w-full text-start">
          <div className="flex items-start justify-between gap-2">
            <span className="flex flex-wrap items-center gap-1">
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: getCategorySoftColor(variant.category),
                  color: getCategoryColor(variant.category),
                }}
              >
                {CATEGORY_LABELS[variant.category]}
              </span>
              {variant.origin === 'EDITOR' && (
                <span
                  className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800"
                  title="أضافه المحرر يدويا — يظهر في التتبع ضمن «ما أضافه المحرر»"
                >
                  من المحرر
                </span>
              )}
            </span>
            <StatusBadge status={variant.status} />
          </div>

          <p className="mt-1.5 text-sm font-medium leading-relaxed text-stone-900">
            {variant.title}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            {toArabicDigits(describeLoci(lociOfVariant(variant)))} — {toArabicDigits(drawnAlternatives.length)} وجها مرسوما
          </p>
        </button>

        {isSelected && (
          <>
          <label className="mt-2 flex items-center justify-between gap-2 rounded border border-cyan-200 bg-cyan-50 px-2 py-1 text-[10px] text-cyan-950">
            <span>سياق الأداء</span>
            <select data-ui-id="A1581"
              value={variant.recitationMode ?? 'ALWAYS'}
              onChange={(event) =>
                onRecitationModeChange(
                  event.target.value === 'ALWAYS'
                    ? undefined
                    : (event.target.value as NonNullable<Variant['recitationMode']>)
                )
              }
              className="h-6 rounded border border-cyan-300 bg-white px-1 text-[10px]"
            >
              <option data-ui-id="A1582" value="ALWAYS">وقفا ووصلا</option>
              <option data-ui-id="A1583" value="WAQF_ONLY">وقفا فقط</option>
              <option data-ui-id="A1584" value="WASL_ONLY">وصلا فقط</option>
            </select>
          </label>
          <ul
            data-ui-id="A121"
            ref={listRef}
            className="mt-2 space-y-1.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            tabIndex={0}
            onKeyDown={handleFaceListKeyDown}
            aria-label="أوجه الموضع: Shift للمدى، Ctrl+A للكل، Ctrl+C للنسخ"
          >
            {variant.alternatives.map((alternative) => (
              <li data-ui-instance={String(alternative.id)} data-ui-id="A1585"
                key={alternative.id}
                onClick={(event) => {
                  event.stopPropagation();
                  if (event.shiftKey) {
                    rangeFaceCheck(alternative.id);
                    return;
                  }
                  if (event.ctrlKey || event.metaKey) {
                    toggleFaceCheck(alternative.id);
                    return;
                  }
                  chooseFace(alternative.id, {});
                }}
                className={`cursor-pointer rounded border bg-white px-2 py-1.5 transition ${
                  alternative.id === selectedAlternativeId
                    ? 'border-cyan-600 ring-2 ring-cyan-200'
                    : 'border-stone-200 hover:border-cyan-300'
                }`}
                data-selected={checkedFaces.has(alternative.id)}
                data-face-id={alternative.id}
                title="انقر لتحديد هذا الوجه؛ يمكن نسخه أو قصه ثم لصقه في اختلاف آخر. أو ضع علامة للحذف الجماعي."
              >
                <div className="flex items-baseline justify-between gap-2">
                  <input
                    data-ui-id="A122"
                    data-ui-instance={alternative.id}
                    type="checkbox"
                    checked={checkedFaces.has(alternative.id)}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (event.shiftKey) {
                        event.preventDefault();
                        rangeFaceCheck(alternative.id);
                      }
                    }}
                    onChange={(event) => {
                      if ((event.nativeEvent as MouseEvent).shiftKey) return;
                      toggleFaceCheck(alternative.id);
                    }}
                    className="h-3.5 w-3.5 shrink-0 accent-rose-600"
                    aria-label={`تحديد الوجه ${alternative.label} للحذف الجماعي`}
                  />
                  <span
                    className="text-sm text-stone-900"
                    style={{ fontFamily: "'Amiri Quran', 'Amiri', serif" }}
                  >
                    {alternative.text}
                  </span>
                  {alternative.isBase && (
                    <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">
                      وجه المصحف
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-stone-600">{alternative.label}</p>
                <p className="text-[11px] text-stone-500">
                  {describeScope(alternative.scope, { catalog })} ({resolveScope(alternative.scope, catalog).length} راويا)
                </p>
              </li>
            ))}
          </ul>
          {checkedFaces.size > 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] text-rose-800">
              <span>محدَّد {toArabicDigits(checkedFaces.size)} من {toArabicDigits(variant.alternatives.length)} وجها</span>
              <div className="flex flex-wrap gap-1.5">
                <button data-ui-id="A1586"
                  type="button"
                  onClick={() => setCheckedFaces(new Set(variant.alternatives.map((alternative) => alternative.id)))}
                  className="rounded border border-rose-300 bg-white px-2 py-0.5 text-rose-700 hover:bg-rose-100"
                  title="Ctrl+A"
                >
                  تحديد الكل
                </button>
                <button data-ui-id="A1587"
                  type="button"
                  onClick={() => copyFaces(variant.id, [...checkedFaces])}
                  className="rounded border border-cyan-300 bg-white px-2 py-0.5 text-cyan-800 hover:bg-cyan-50"
                  title="Ctrl+C: نسخ الأوجه المحددة للصقها في موضع آخر"
                >
                  نسخ المحدد
                </button>
                <button data-ui-id="A1588"
                  type="button"
                  onClick={() => setCheckedFaces(new Set())}
                  className="rounded border border-rose-300 bg-white px-2 py-0.5 text-rose-700 hover:bg-rose-100"
                >
                  إلغاء التحديد
                </button>
                <button data-ui-id="A1589"
                  type="button"
                  onClick={async () => {
                    if (await onBulkDeleteFaces([...checkedFaces])) setCheckedFaces(new Set());
                  }}
                  className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-700"
                >
                  حذف المحدد
                </button>
              </div>
            </div>
          )}
          </>
        )}

        <div className="mt-2 flex flex-wrap gap-2">
          <button data-ui-id="A1590"
            type="button"
            onClick={onEdit}
            className="rounded border border-stone-300 px-2 py-1 text-[11px] text-stone-700 hover:bg-stone-100"
          >
            تحرير
          </button>
          {onGeneralize && (
            <button data-ui-id="A1591"
              type="button"
              onClick={onGeneralize}
              className="rounded border border-violet-300 px-2 py-1 text-[11px] text-violet-800 hover:bg-violet-50"
              title="إنشاء قاعدة من موضع الكلمات أو الحروف، ومعاينة مطابقاتها في المصحف ثم تتبع كل موضع"
            >
              تعميم وتتبع
            </button>
          )}
          <button data-ui-id="A1592"
            type="button"
            onClick={onDelete}
            className="rounded border border-red-200 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50"
          >
            حذف
          </button>
        </div>
      </div>
    </li>
  );
}

export function StatusBadge({ status }: { status: Variant['status'] }) {
  const styles: Record<Variant['status'], { label: string; className: string }> = {
    DRAFT: { label: 'مسودة', className: 'bg-stone-100 text-stone-600' },
    REVIEW: { label: 'قيد المراجعة', className: 'bg-amber-100 text-amber-800' },
    APPROVED: { label: 'معتمد', className: 'bg-emerald-100 text-emerald-800' },
    REJECTED: { label: 'مرفوض', className: 'bg-red-100 text-red-800' },
  };

  const style = styles[status];

  return (
    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${style.className}`}>
      {style.label}
    </span>
  );
}
