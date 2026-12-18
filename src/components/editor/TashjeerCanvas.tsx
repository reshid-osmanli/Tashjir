// لوحة التشجير الكلاسيكي - Classic Tashjeer Canvas
// مشروع التشجير - نظام القراءات العشر
//
// اللوحة هي المكوّن المركزي في المحرر. تعرض التشجير الكلاسيكي:
//   - نص الآية (راوي الأساس المختار في إعدادات المحرك) في الأعلى كخط أساس.
//   - تحت كل كلمة مختلفة خطٌّ أفقيٌّ لكل وجه، يبدأ بالترتيب (قالون أولاً)،
//     وفوق الخط رمز القارئ ورموز مَن اتفق معه، وتحته نص الاختلاف ملوّناً بنوعه.
//
// كل الرسم بـ SVG: النص العربي يُرسم بخط المصحف، وكل عنصر قابل للتحديد
// والتصدير. العناصر متجهية فالتكبير لا يفقد الدقة.

'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react';
import { useEditorStore } from '@/stores/editor-store';
import { selectElement } from '@/lib/editor/selection-store';
import { useAyahTashjeer } from '@/hooks/useAyahTashjeer';
import {
  CATEGORY_LABELS,
} from '@/lib/tashjeer/branch-engine';
import { getCategoryColor, getCategorySoftColor } from '@/lib/tashjeer/color-system';
import { TashjeerFigure } from './TashjeerFigure';
import { EngineOrderTraceDialog } from './EngineOrderTraceDialog';
import { buildEngineOrderTrace } from '@/lib/tashjeer/order-trace';
import { getNarratorsByTayyibah } from '@/lib/tashjeer/symbols';
import { resolveScope } from '@/lib/tashjeer/scope';
import { getImamsWithSymbols } from '@/lib/tashjeer/reader-symbols';
import { getNarratorProfile } from '@/data/qiraat-data/narrator-profiles';
import { getEffectiveVariants } from '@/lib/quran-logic/global-rule-engine';
import { lociOfVariant, positionsOfVariant } from '@/lib/tashjeer/loci';
import { useTransmissionCatalog } from '@/hooks/useTransmissionCatalog';
import { useEngineSettings } from '@/hooks/useEngineSettings';
import { useEngineConfig } from '@/hooks/useEngineConfig';
import { useStrengthDegrees } from '@/hooks/useStrengthDegrees';
import { useRuleOccurrences } from '@/hooks/useRuleOccurrences';
import { parseAyahKey } from '@/data/quran';
import {
  computeFocusPan,
  isRectOutsideViewport,
  selectionTargetSelector,
  toMeasuredRect,
} from '@/lib/editor/selection-store';
import { SelectionContextMenu, type ContextMenuState } from './SelectionContextMenu';
import { SelectionFocusCard } from './SelectionFocusCard';
import type { ClassicLine, ClassicLineEntry, ClassicReaderChip } from '@/lib/tashjeer/classic-tashjeer';
import { manualLineOrderKey, moveLineToIndex } from '@/lib/tashjeer/manual-links';
import { readEngineSettings, saveEngineSettings } from '@/lib/tashjeer/engine-settings';
import { lineOrderIsFiltered } from '@/lib/editor/line-order-filter';
import { describeLineOrderMove } from '@/lib/editor/line-drag-geometry';
import { confirmAction } from '@/lib/ui/confirm-store';
import { toArabicDigits as ar } from '@/lib/utils/arabic-numbers';
import type { VariantCategory } from '@/types';
import type { EditorSelection, WordBox } from '@/types/tashjeer';
import type { TransmissionCatalog } from '@/lib/transmissions/catalog';

interface CanvasLineOrderGesture {
  pointerId: number;
  pointerType: string;
  lineId: string;
  startClientX: number;
  startClientY: number;
  startY: number;
  started: boolean;
  timer: number | null;
  previousTouchAction: string;
  element: SVGGElement;
}

interface CanvasLineOrderPreview {
  lineId: string;
  offsetY: number;
  gapIndex: number;
  guideY: number;
}

interface CanvasEntryTransferGesture {
  pointerId: number;
  mode: 'COPY' | 'MOVE';
  sourceLineId: string;
  sourceVariantId: string;
  sourceAlternativeId: string;
  sourceScope: import('@/types/tashjeer').ReadingScope;
  remainingSourceScope: import('@/types/tashjeer').ReadingScope | null;
  sourceLabel: string;
  startClientX: number;
  startClientY: number;
  started: boolean;
  targetLineId: string | null;
  targetFaceKey: string | null;
  targetWordPosition: number | null;
  removeWindowListeners: () => void;
  element: SVGGElement;
}

interface CanvasEntryTransferPreview {
  mode: 'COPY' | 'MOVE';
  sourceLabel: string;
  x: number;
  y: number;
  targetLineId: string | null;
  targetWordPosition?: number | null;
}

interface TashjeerCanvasProps {
  /** حجم خط المصحف، قابل للضبط من شريط الأدوات */
  fontSize?: number;
  /** وضع العرض فقط: يعطّل كل التفاعل التحريري */
  readOnly?: boolean;
}

export function TashjeerCanvas({ fontSize = 34, readOnly = false }: TashjeerCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const panListenersRef = useRef<(() => void) | null>(null);
  const panState = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [hoveredLineId, setHoveredLineId] = useState<string | null>(null);
  // A1448: حالات الضغط والتركيز تُدار هنا فيبقى TashjeerFigure نقي الرسم.
  const [pressedLineId, setPressedLineId] = useState<string | null>(null);
  const [focusedLineId, setFocusedLineId] = useState<string | null>(null);
  const [lineOrderDrag, setLineOrderDrag] = useState<CanvasLineOrderPreview | null>(null);
  const [lineOrderNotice, setLineOrderNotice] = useState('');
  const [showEngineOrderTrace, setShowEngineOrderTrace] = useState(false);
  const [entryTransferPreview, setEntryTransferPreview] = useState<CanvasEntryTransferPreview | null>(null);
  const lineOrderGesture = useRef<CanvasLineOrderGesture | null>(null);
  const entryTransferGesture = useRef<CanvasEntryTransferGesture | null>(null);
  const lineOrderRaf = useRef<number | null>(null);
  const pendingLineOrderPreview = useRef<CanvasLineOrderPreview | null>(null);
  const suppressLineClick = useRef(false);
  useEffect(() => () => {
    panListenersRef.current?.();
    panListenersRef.current = null;
    panState.current = null;
    const active = lineOrderGesture.current;
    if (active?.timer !== null && active?.timer !== undefined) window.clearTimeout(active.timer);
    if (lineOrderRaf.current !== null) window.cancelAnimationFrame(lineOrderRaf.current);
    if (active) active.element.style.touchAction = active.previousTouchAction;
    const entryTransfer = entryTransferGesture.current;
    entryTransfer?.removeWindowListeners();
    if (entryTransfer?.element.hasPointerCapture(entryTransfer.pointerId)) {
      entryTransfer.element.releasePointerCapture(entryTransfer.pointerId);
    }
    entryTransferGesture.current = null;
  }, []);
  const [showSymbols, setShowSymbols] = useState(false);
  useEffect(() => {
    const release = () => setPressedLineId(null);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);
  // الراوي المفتوحة بطاقته بعد النقر على رمزه في طرف السطر.
  const [openReader, setOpenReader] = useState<ClassicReaderChip | null>(null);

  const {
    document,
    filter,
    zoom,
    pan,
    currentTool,
    markingMode,
    markedPositions,
    markedCharacters,
    selectedWordId,
    selectedVariantId,
    setZoom,
    setPan,
    selectWord,
    selectVariant,
    selectAlternative,
    selectLine,
    selectBranch,
    refreshDerivedBranches,
    toggleMarkedPosition,
    toggleMarkedCharacter,
  } = useEditorStore();

  const catalog = useTransmissionCatalog();
  const engine = useEngineSettings();
  const engineConfig = useEngineConfig();
  const strengthDegrees = useStrengthDegrees();
  const occurrences = useRuleOccurrences();

  // عند تعديل قارئ أو رمز أو طريق من لوحة التحكم، حدّث الخطوط المشتقة مع
  // إبقاء مواضع الأسطر اليدوية كما هي. لا يحتاج المحرر إلى إعادة فتح الآية.
  useEffect(() => {
    refreshDerivedBranches();
  }, [
    catalog.updatedAt,
    engine.rowSpacing,
    engine.textToTreeGap,
    engine.tieBreakOrder,
    engine.symbolDisplay,
    strengthDegrees.updatedAt,
    occurrences.key,
    refreshDerivedBranches,
  ]);

  const { ayah, layout, classic, viewBox, window: readingWindow } = useAyahTashjeer(
    document,
    filter,
    { fontSize, singleLine: engine.singleLineText },
    { catalog, engine, strengthDegrees, engineConfig, occurrencesKey: occurrences.key }
  );

  // نهاية الآية الأولى حين تُوصل بالتالية: يُطبع عندها رقم الآية.
  const ayahMarkers = useMemo(() => {
    if (!readingWindow.isLinked) return [];
    return [
      {
        position: readingWindow.firstAyahEndPosition,
        ayahNumber: parseAyahKey(readingWindow.ayahKeys[0]).ayahNumber,
      },
    ];
  }, [readingWindow]);

  const focusSegment = document?.readingWindow?.focusSegment ?? null;
  const lineOrderFiltered = lineOrderIsFiltered(filter, document);
  const canReorderLines = !readOnly && currentTool === 'select' && !lineOrderFiltered && classic.lines.length > 1;

  // يشمل هذا القائمة المحلية والقواعد العامة المشتقة؛ لذلك يتفاعل النقر
  // مع موضع القاعدة العامة كما يتفاعل مع الاختلاف الذي أضيف يدويا.
  const effectiveVariants = useMemo(
    () => (document ? getEffectiveVariants(document) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [document, occurrences.key]
  );

  // تشخيص مقارنات الأسطر: نفس ترتيب الناتج الذي سلّمه المحرك، مع بيانات المجموعة والرتبة.
  const engineOrderPairs = useMemo(
    () => buildEngineOrderTrace({
      lines: classic.lines,
      variants: effectiveVariants,
      engine,
      readingPlan: classic.readingPlan,
      catalog,
      strengthDegrees,
      savedLineOrder: document?.lineOrder,
    }),
    [classic.lines, classic.readingPlan, effectiveVariants, engine, catalog, strengthDegrees, document?.lineOrder]
  );

  // ==================== التفاعل ====================

  /**
   * تحويل بكسلات الشاشة إلى وحدات اللوحة.
   *
   * ضروري لا تجميلي: في وضع السطر الواحد قد يبلغ عرض اللوحة عشرات آلاف
   * الوحدات في ألف بكسل، فلو حرّكنا اللوحة ببكسلات الفأرة مباشرة لتحرك
   * المشهد بجزء من عشرين مما حرّكه المستعمل، فيبدو السحب معطلا.
   */
  const unitsPerPixel = useCallback(() => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 1;
    return viewBox.width / rect.width;
  }, [viewBox.width]);

  // ==================== بروتوكول التركيز الموحّد (FR-ED-02.3, AC-06) ====================
  //
  // كل كتابة تحديد (من أي لوحة: الاختلافات، العلاقات، الترتيب، التتبع،
  // أو اللوحة نفسها) ترفع طلب تركيز برقم متزايد في المخزن. هنا تُستهلك:
  // يُكشف عنصر اللوحة المقابل للتحديد (محدّد CSS من selection-store)، فإن
  // كان خارج الإطار حُرّكت اللوحة إليه بلا تغيير التكبير — أو وُضع في منتصف
  // الرؤية إن طُلب ذلك — ثم نُبض العنصر (السطر أو الأداة نفسها) ونعرض بطاقة
  // معلومات مصغرة. الزمن المستهدف ≤ 300ms (FOCUS_BUDGET_MS).
  const selection = useEditorStore((state) => state.selection);
  const selectionFocus = useEditorStore((state) => state.selectionFocus);
  const [pulseLineId, setPulseLineId] = useState<string | null>(null);
  const [pulseEntryKey, setPulseEntryKey] = useState<string | null>(null);
  const [focusCard, setFocusCard] = useState<EditorSelection | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const pulseTimer = useRef<number | null>(null);
  const lastHandledToken = useRef(0);
  const pendingToken = useRef<number | null>(null);

  // الأداة النشطة في التحديد الموحّد: وجه بعينه، أو اختلاف كله بأوجهه على
  // كل أسطره — يُبرَز هو بالذات لا سطره كله (FR-ED-02.5).
  const activeEntry: { variantId: string; alternativeId?: string } | null =
    selection?.kind === 'FACE'
      ? { variantId: selection.differenceId ?? '', alternativeId: selection.faceId ?? selection.id }
      : selection?.kind === 'DIFFERENCE'
        ? { variantId: selection.differenceId ?? selection.id }
        : null;


  const applyFocus = useCallback(
    (center: boolean): boolean => {
      const svg = svgRef.current;
      if (!svg || !selection) return false;
      const selector = selectionTargetSelector(selection, document?.ayahKey);
      const target = selector ? svg.querySelector<SVGGElement>(selector) : null;
      if (!target) return false;

      const svgRect = svg.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      const margin = 24;
      const outside = isRectOutsideViewport(toMeasuredRect(rect), toMeasuredRect(svgRect), margin);
      if (outside || center) {
        const scale = unitsPerPixel();
        const next = computeFocusPan(
          { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
          { x: svgRect.left + svgRect.width / 2, y: svgRect.top + svgRect.height / 2 },
          scale,
          useEditorStore.getState().pan
        );
        setPan(next);
      }

      // النبضة على العنصر المحدد بالذات: أداة (اختلاف/وجه) تُنبض هي، وإلا
      // يُنبض سطرها أو الكلمة المقصودة.
      if (selection.kind === 'FACE' && selection.differenceId) {
        setPulseEntryKey(`${selection.differenceId}::${selection.faceId ?? selection.id}`);
      } else if (selection.kind === 'DIFFERENCE' || selection.kind === 'RULE') {
        const lineEl = svg.querySelector<SVGGElement>(`[data-line-id][data-variant-ids~="${CSS.escape(selection.differenceId ?? selection.id)}"]`);
        setPulseLineId(lineEl?.dataset.lineId ?? null);
      } else {
        const lineEl = target.closest<SVGGElement>('[data-line-id]');
        setPulseLineId(lineEl?.dataset.lineId ?? null);
      }
      setFocusCard(selection);
      if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current);
      pulseTimer.current = window.setTimeout(() => {
        setPulseLineId(null);
        setPulseEntryKey(null);
        setFocusCard(null);
        pulseTimer.current = null;
      }, 2200);
      return true;
    },
    [document?.ayahKey, selection, setPan, unitsPerPixel]
  );

  useEffect(() => {
    if (selectionFocus.token === lastHandledToken.current) return;
    lastHandledToken.current = selectionFocus.token;
    if (!selection) {
      setFocusCard(null);
      return;
    }
    const applied = applyFocus(selectionFocus.center);
    pendingToken.current = applied ? null : selectionFocus.token;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionFocus.token, selection]);

  // تأخر الرسم: إن لم يكن عنصر التحديد مرسومًا بعد (فتح آية جديدة من رابط
  // عميق) يُعاد المحاولة حين تجهز أسطر المحرك.
  useEffect(() => {
    if (pendingToken.current === null || pendingToken.current !== lastHandledToken.current) return;
    if (applyFocus(false)) pendingToken.current = null;
  }, [classic.lines.length, applyFocus]);

  /**
   * التكبير عند مؤشر الفأرة لا عند رأس اللوحة.
   *
   * التكبير من نقطة ثابتة يهرّب الموضع الذي ينظر إليه المحقق خارج الشاشة،
   * فيضطر إلى السحب بعد كل تكبير. هنا تبقى النقطة التي تحت المؤشر مكانها.
   */
  const handleWheel = useCallback(
    (event: WheelEvent<SVGSVGElement>) => {
      // التنقل الأفقي بلوحة اللمس، أو Shift + عجلة الفأرة، دون تغيير التكبير.
      if (!event.ctrlKey && !event.metaKey) {
        const horizontalDelta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
        if (horizontalDelta !== 0) {
          event.preventDefault();
          const scale = unitsPerPixel() / zoom;
          setPan({ x: pan.x - horizontalDelta * scale, y: pan.y });
        }
        return;
      }
      event.preventDefault();

      const factor = event.deltaY > 0 ? 0.92 : 1.08;
      const nextZoom = Math.min(6, Math.max(0.2, zoom * factor));
      const rect = svgRef.current?.getBoundingClientRect();

      if (rect) {
        const scale = unitsPerPixel();
        // إحداثيا المؤشر في فضاء اللوحة قبل التحويل.
        const cursorX = viewBox.x + (event.clientX - rect.left) * scale;
        const cursorY = viewBox.y + (event.clientY - rect.top) * scale;
        setPan({
          x: cursorX - (nextZoom * (cursorX - pan.x)) / zoom,
          y: cursorY - (nextZoom * (cursorY - pan.y)) / zoom,
        });
      }

      setZoom(nextZoom);
    },
    [pan.x, pan.y, setPan, setZoom, unitsPerPixel, viewBox.x, viewBox.y, zoom]
  );

  const handleMouseDown = useCallback(
    (event: ReactMouseEvent<SVGSVGElement>) => {
      const isMiddleButton = event.button === 1;
      const isEmptyArea = event.target === svgRef.current;
      // Alt + سحب: يمكن تحريك اللوحة حتى عندما تكون الآية تملأ مساحة الرسم.
      const isAltDrag = event.altKey && event.button === 0;
      if (!isMiddleButton && !isEmptyArea && !isAltDrag) return;
      event.preventDefault();

      panListenersRef.current?.();
      const start = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
      panState.current = start;
      const handleWindowMove = (nativeEvent: MouseEvent) => {
        if (!panState.current) return;
        const scale = unitsPerPixel() / zoom;
        setPan({
          x: start.panX + (nativeEvent.clientX - start.x) * scale,
          y: start.panY + (nativeEvent.clientY - start.y) * scale,
        });
      };
      const handleWindowUp = () => {
        panState.current = null;
        panListenersRef.current?.();
        panListenersRef.current = null;
      };
      window.addEventListener('mousemove', handleWindowMove, true);
      window.addEventListener('mouseup', handleWindowUp, true);
      panListenersRef.current = () => {
        window.removeEventListener('mousemove', handleWindowMove, true);
        window.removeEventListener('mouseup', handleWindowUp, true);
      };
    },
    [pan, setPan, unitsPerPixel, zoom]
  );

  const endPan = useCallback(() => {
    panState.current = null;
    panListenersRef.current?.();
    panListenersRef.current = null;
  }, []);

  // A1448 drag-and-drop: ترتيب مباشر من السطر المرسوم نفسه.
  const lineDocumentY = (clientX: number, clientY: number): number | null => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const viewPoint = point.matrixTransform(matrix.inverse());
    return (viewPoint.y - pan.y) / zoom;
  };

  const gapForLineY = (lineId: string, y: number) => {
    const remaining = classic.lines.filter((line) => line.id !== lineId);
    let gapIndex = 0;
    while (gapIndex < remaining.length && y > remaining[gapIndex]!.rowY) gapIndex += 1;
    const guideY = gapIndex === 0
      ? remaining[0]!.rowY - 18
      : gapIndex === remaining.length
        ? remaining[remaining.length - 1]!.rowY + 18
        : (remaining[gapIndex - 1]!.rowY + remaining[gapIndex]!.rowY) / 2;
    return { gapIndex, guideY };
  };

  const clearLineOrderGesture = (releaseCapture = true) => {
    const active = lineOrderGesture.current;
    if (!active) return;
    lineOrderGesture.current = null;
    if (active.timer !== null) window.clearTimeout(active.timer);
    if (lineOrderRaf.current !== null) window.cancelAnimationFrame(lineOrderRaf.current);
    lineOrderRaf.current = null;
    pendingLineOrderPreview.current = null;
    active.element.style.touchAction = active.previousTouchAction;
    if (releaseCapture && active.element.hasPointerCapture(active.pointerId)) {
      active.element.releasePointerCapture(active.pointerId);
    }
    setLineOrderDrag(null);
  };

  const startLineOrderDrag = (active: CanvasLineOrderGesture) => {
    if (active.started || lineOrderGesture.current !== active) return;
    active.started = true;
    active.element.style.touchAction = 'none';
    const { gapIndex, guideY } = gapForLineY(active.lineId, active.startY);
    setLineOrderDrag({ lineId: active.lineId, offsetY: 0, gapIndex, guideY });
    setLineOrderNotice('اسحب السطر إلى موضعه الجديد ثم أفلت لحفظ الترتيب.');
  };


  // Ctrl + سحب من A1450 ينسخ حكما واحدا؛ Ctrl + Shift + سحب ينقله وحده.
  const clearEntryTransferGesture = (releaseCapture = true) => {
    const active = entryTransferGesture.current;
    if (!active) return;
    entryTransferGesture.current = null;
    active.removeWindowListeners();
    if (releaseCapture && active.element.hasPointerCapture(active.pointerId)) {
      active.element.releasePointerCapture(active.pointerId);
    }
    setEntryTransferPreview(null);
  };

  const entryDropTargetAt = (
    clientX: number,
    clientY: number,
    active: CanvasEntryTransferGesture
  ): { kind: 'FACE'; lineId: string; faceKey: string; wordPosition: null } | { kind: 'WORD'; lineId: null; faceKey: null; wordPosition: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const hits = typeof window.document.elementsFromPoint === 'function'
      ? window.document.elementsFromPoint(clientX, clientY)
      : [window.document.elementFromPoint(clientX, clientY)].filter((item): item is Element => item !== null);

    // الكلمة لها الأولوية على السطر حتى يكون الإفلات على A1446 حاسما.
    for (const hit of hits) {
      const wordNode = hit.closest<SVGGElement>('[data-word-position]');
      if (!wordNode || !svg.contains(wordNode)) continue;
      const wordPosition = Number(wordNode.dataset.wordPosition);
      if (Number.isSafeInteger(wordPosition) && wordPosition > 0) {
        return { kind: 'WORD', lineId: null, faceKey: null, wordPosition };
      }
    }

    // قد تكون نقطة الإفلات على مساحة فارغة من السطر لا فوق خطه أو نصه.
    // نبحث في كل العناصر الواقعة تحت المؤشر، ونحتفظ بهوية سطر العرض نفسها.
    for (const hit of hits) {
      const lineNode = hit.closest<SVGGElement>('[data-line-id]');
      if (!lineNode || !svg.contains(lineNode)) continue;
      const lineId = lineNode.dataset.lineId;
      if (!lineId || lineId === active.sourceLineId) continue;
      if (document?.lines?.some((saved) => saved.id === lineId && saved.locked)) continue;

      const renderedLine = classic.lines.find((line) => line.id === lineId);
      if (!renderedLine) continue;
      const hitEntry = hit.closest<SVGGElement>('[data-entry-variant]');
      const hitVariantId = hitEntry?.dataset.entryVariant;
      const hitAlternativeId = hitEntry?.dataset.entryAlternative;
      const exactEntry = hitVariantId && hitAlternativeId
        ? renderedLine.entries.find((entry) => entry.variantId === hitVariantId && entry.alternativeId === hitAlternativeId)
        : undefined;
      // إذا لم يكن الإسقاط فوق وجه مرسوم بعينه، نختار أقرب حكم أفقيا
      // إلى نقطة الإفلات، لا أول حكم في السطر المركّب.
      let dropX: number | null = null;
      const screenMatrix = svg.getScreenCTM();
      if (screenMatrix) {
        try {
          const screenPoint = svg.createSVGPoint();
          screenPoint.x = clientX;
          screenPoint.y = clientY;
          const viewPoint = screenPoint.matrixTransform(screenMatrix.inverse());
          dropX = (viewPoint.x - pan.x) / zoom;
        } catch {
          dropX = null;
        }
      }
      const candidates = renderedLine.entries.filter((entry) => entry.variantId && entry.alternativeId);
      const targetEntry = exactEntry ?? (dropX === null
        ? candidates[0]
        : candidates.reduce<ClassicLineEntry | undefined>((closest, entry) => {
            const distance = entry.marks.length
              ? Math.min(...entry.marks.map((mark) => Math.abs(mark.x - dropX!)))
              : Number.POSITIVE_INFINITY;
            if (!closest) return entry;
            const closestDistance = closest.marks.length
              ? Math.min(...closest.marks.map((mark) => Math.abs(mark.x - dropX!)))
              : Number.POSITIVE_INFINITY;
            return distance < closestDistance ? entry : closest;
          }, undefined));
      if (!targetEntry?.variantId || !targetEntry.alternativeId) continue;
      if (targetEntry.variantId === active.sourceVariantId) continue;
      return { kind: 'FACE', lineId, faceKey: `${targetEntry.variantId}::${targetEntry.alternativeId}`, wordPosition: null };
    }
    return null;
  };

  const renderedScopeForEntry = (line: ClassicLine, entry: ClassicLineEntry) => {
    const source = effectiveVariants.find((item) => item.id === entry.variantId);
    const alternative = source?.alternatives.find((item) => item.id === entry.alternativeId);
    if (!alternative) return null;

    const pathChips = line.readers.filter((reader) => reader.kind === 'PATH');
    const fullNarratorIds = line.readers
      .filter((reader) => reader.kind !== 'PATH')
      .flatMap((reader) => reader.narratorIds);

    // عند وجود وحدات طرق في السطر، نمثل كل وحدات السطر بطرقها الفعلية:
    // الطريق المنفرد كما هو، والراوي الكامل بكل طرقه المعتمدة.
    if (alternative.scope.kind === 'PATHS' || pathChips.length > 0) {
      const allowedNarratorIds = alternative.scope.kind === 'PATHS'
        ? null
        : new Set(resolveScope(alternative.scope, catalog));
      const permittedPathIds = alternative.scope.kind === 'PATHS'
        ? [...(alternative.scope.pathIds ?? [])]
        : catalog.paths
            .filter((path) => allowedNarratorIds?.has(path.narratorId))
            .map((path) => path.id);
      const displayedPathIds = [
        ...pathChips.map((reader) => reader.id),
        ...catalog.paths
          .filter((path) => fullNarratorIds.includes(path.narratorId))
          .map((path) => path.id),
      ];
      const permittedSet = new Set(permittedPathIds);
      const pathIds = [...new Set(displayedPathIds)].filter((id) => permittedSet.has(id));
      if (pathIds.length === 0) return null;
      const remainingPathIds = permittedPathIds.filter((id) => !pathIds.includes(id));
      return {
        sourceScope: { kind: 'PATHS' as const, pathIds },
        remainingSourceScope: remainingPathIds.length
          ? { kind: 'PATHS' as const, pathIds: remainingPathIds }
          : null,
      };
    }

    const originalNarratorIds = resolveScope(alternative.scope, catalog);
    const renderedNarratorIds = originalNarratorIds.filter((id) => line.narratorIds.includes(id));
    if (renderedNarratorIds.length === 0) return null;
    const remainingNarratorIds = originalNarratorIds.filter((id) => !renderedNarratorIds.includes(id));
    return {
      sourceScope: { kind: 'NARRATORS' as const, narratorIds: renderedNarratorIds },
      remainingSourceScope: remainingNarratorIds.length
        ? { kind: 'NARRATORS' as const, narratorIds: remainingNarratorIds }
        : null,
    };
  };

  const onEntryPointerDown = (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => {
    if (!event.isPrimary || event.button !== 0 || (!event.ctrlKey && !event.metaKey)) return;
    if (readOnly || currentTool !== 'select' || !entry.variantId || !entry.alternativeId) return;
    event.preventDefault();
    event.stopPropagation();

    if (document?.lines?.some((saved) => saved.id === line.id && saved.locked)) {
      setLineOrderNotice('هذا السطر مقفل ولا يمكن نقل أداة منه.');
      return;
    }
    const mode = event.shiftKey ? 'MOVE' : 'COPY';
    if (mode === 'MOVE' && entry.source === 'GLOBAL_RULE') {
      setLineOrderNotice('الأداة مشتقة من قاعدة عامة؛ استخدم Ctrl للسحب والنسخ، أو أنشئ تجاوزا محليا قبل نقلها.');
      return;
    }
    const sourceScopes = renderedScopeForEntry(line, entry);
    if (!sourceScopes) {
      setLineOrderNotice('تعذّر تحديد نطاق القراء الظاهر لهذا الحكم؛ لم يتغير شيء.');
      return;
    }

    clearEntryTransferGesture();
    const active: CanvasEntryTransferGesture = {
      pointerId: event.pointerId,
      mode,
      sourceLineId: line.id,
      sourceVariantId: entry.variantId,
      sourceAlternativeId: entry.alternativeId,
      sourceScope: sourceScopes.sourceScope,
      remainingSourceScope: sourceScopes.remainingSourceScope,
      sourceLabel: entry.ruleLabel || entry.categoryLabel || 'الأداة المحددة',
      startClientX: event.clientX,
      startClientY: event.clientY,
      started: false,
      targetLineId: null,
      targetFaceKey: null,
      targetWordPosition: null,
      removeWindowListeners: () => undefined,
      element: event.currentTarget,
    };
    entryTransferGesture.current = active;
    const handleWindowMove = (nativeEvent: PointerEvent) => {
      if (nativeEvent.pointerId !== active.pointerId) return;
      nativeEvent.preventDefault();
      updateEntryTransferAt(nativeEvent.pointerId, nativeEvent.clientX, nativeEvent.clientY);
    };
    const handleWindowUp = (nativeEvent: PointerEvent) => {
      if (nativeEvent.pointerId !== active.pointerId) return;
      nativeEvent.preventDefault();
      finishEntryTransferAt(nativeEvent.pointerId, nativeEvent.clientX, nativeEvent.clientY);
    };
    const handleWindowCancel = (nativeEvent: PointerEvent) => {
      if (nativeEvent.pointerId !== active.pointerId) return;
      clearEntryTransferGesture();
    };
    window.addEventListener('pointermove', handleWindowMove, true);
    window.addEventListener('pointerup', handleWindowUp, true);
    window.addEventListener('pointercancel', handleWindowCancel, true);
    active.removeWindowListeners = () => {
      window.removeEventListener('pointermove', handleWindowMove, true);
      window.removeEventListener('pointerup', handleWindowUp, true);
      window.removeEventListener('pointercancel', handleWindowCancel, true);
    };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* the window listeners also cover browsers without SVG capture */ }
    setEntryTransferPreview({
      mode,
      sourceLabel: active.sourceLabel,
      x: event.clientX,
      y: event.clientY,
      targetLineId: null,
    });
  };

  const updateEntryTransferAt = (pointerId: number, clientX: number, clientY: number) => {
    const active = entryTransferGesture.current;
    if (!active || active.pointerId !== pointerId) return;
    const distance = Math.hypot(clientX - active.startClientX, clientY - active.startClientY);
    if (!active.started && distance < 6) return;
    active.started = true;

    const target = entryDropTargetAt(clientX, clientY, active);
    active.targetLineId = target?.kind === 'FACE' ? target.lineId : null;
    active.targetFaceKey = target?.kind === 'FACE'
      ? target.faceKey
      : target?.kind === 'WORD'
        ? `WORD::${target.wordPosition}`
        : null;
    active.targetWordPosition = target?.kind === 'WORD' ? target.wordPosition : null;
    setEntryTransferPreview({
      mode: active.mode,
      sourceLabel: active.sourceLabel,
      x: clientX,
      y: clientY,
      targetLineId: active.targetLineId,
      targetWordPosition: active.targetWordPosition,
    });
  };

  const finishEntryTransferAt = (pointerId: number, clientX: number, clientY: number) => {
    const active = entryTransferGesture.current;
    if (!active || active.pointerId !== pointerId) return;
    // الموضع النهائي هو المرجع حتى عند فقد حدث pointerup فوق كلمة A1446.
    const target = entryDropTargetAt(clientX, clientY, active);
    const targetKey = target?.kind === 'FACE'
      ? target.faceKey
      : target?.kind === 'WORD'
        ? `WORD::${target.wordPosition}`
        : null;
    const targetLineId = target?.kind === 'FACE' ? target.lineId : null;
    const wasDragging = active.started;
    const mode = active.mode;
    clearEntryTransferGesture();
    if (!wasDragging) return;
    if (!targetKey) {
      setLineOrderNotice('أفلت الحكم فوق سطر A1450 آخر أو كلمة من A1446؛ لم يتغير شيء.');
      return;
    }
    if (document?.lines?.some((saved) => saved.locked && (saved.id === active.sourceLineId || (targetLineId && saved.id === targetLineId)))) {
      setLineOrderNotice('السطر المصدر أو الهدف مقفل؛ لم يتغير شيء.');
      return;
    }

    const notice = useEditorStore.getState().transferEntryToLine({
      sourceVariantId: active.sourceVariantId,
      sourceAlternativeId: active.sourceAlternativeId,
      targetFaceKey: targetKey,
      mode,
      sourceScope: active.sourceScope,
      remainingSourceScope: active.remainingSourceScope,
      targetLineId,
    });
    setLineOrderNotice(notice);
  };

  const onEntryPointerMove = (_line: ClassicLine, _entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => {
    if (!entryTransferGesture.current || entryTransferGesture.current.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    updateEntryTransferAt(event.pointerId, event.clientX, event.clientY);
  };

  const onEntryPointerUp = (_line: ClassicLine, _entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => {
    if (!entryTransferGesture.current || entryTransferGesture.current.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    finishEntryTransferAt(event.pointerId, event.clientX, event.clientY);
  };

  const onEntryPointerCancel = (_line: ClassicLine, _entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => {
    const active = entryTransferGesture.current;
    if (active?.pointerId === event.pointerId) {
      event.stopPropagation();
      clearEntryTransferGesture();
    }
  };

  const inspectTraceLine = (line: ClassicLine) => {
    const entry = line.entries.find((item) => item.variantId && !item.variantId.startsWith('segment:'));
    if (entry?.variantId && entry.alternativeId) {
      selectAlternative(entry.variantId, entry.alternativeId);
    } else if (entry?.variantId) {
      selectVariant(entry.variantId);
    } else {
      selectLine(line.id, undefined, line.startPosition);
    }
    setShowEngineOrderTrace(false);
  };

  const onLineReorderPointerDown = (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => {
    if (!canReorderLines || !event.isPrimary || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      if (lineOrderFiltered && !readOnly && currentTool === 'select') {
        setLineOrderNotice('ألغِ تصفية الأسطر قبل تغيير ترتيبها حتى لا تختفي أسطر من الترتيب.');
      }
      return;
    }
    if (document?.lines?.some((saved) => saved.id === line.id && saved.locked)) {
      setLineOrderNotice('هذا السطر مقفل ولا يمكن نقله.');
      return;
    }
    const startY = lineDocumentY(event.clientX, event.clientY);
    if (startY === null) return;
    event.stopPropagation();
    clearLineOrderGesture();
    const active: CanvasLineOrderGesture = {
      pointerId: event.pointerId,
      pointerType: event.pointerType || 'mouse',
      lineId: line.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startY,
      started: false,
      timer: null,
      previousTouchAction: event.currentTarget.style.touchAction,
      element: event.currentTarget,
    };
    lineOrderGesture.current = active;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* best-effort for older SVG implementations */ }
    if (active.pointerType === 'touch') {
      active.timer = window.setTimeout(() => startLineOrderDrag(active), 260);
    }
  };

  const onLineReorderPointerMove = (_line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => {
    const active = lineOrderGesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - active.startClientX, event.clientY - active.startClientY);
    if (!active.started) {
      if (active.pointerType === 'touch') {
        if (distance > 7) clearLineOrderGesture();
        return;
      }
      if (distance <= 6) return;
      startLineOrderDrag(active);
    }
    event.preventDefault();
    event.stopPropagation();
    const y = lineDocumentY(event.clientX, event.clientY);
    if (y === null) return;
    const { gapIndex, guideY } = gapForLineY(active.lineId, y);
    pendingLineOrderPreview.current = { lineId: active.lineId, offsetY: y - active.startY, gapIndex, guideY };
    if (lineOrderRaf.current === null) {
      lineOrderRaf.current = window.requestAnimationFrame(() => {
        lineOrderRaf.current = null;
        if (pendingLineOrderPreview.current) setLineOrderDrag(pendingLineOrderPreview.current);
      });
    }
  };

  const onLineReorderPointerUp = (_line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => {
    const active = lineOrderGesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const wasDragging = active.started;
    const finalY = lineDocumentY(event.clientX, event.clientY);
    const finalGap = finalY === null ? null : gapForLineY(active.lineId, finalY);
    const preview = pendingLineOrderPreview.current ?? lineOrderDrag;
    const gapIndex = finalGap?.gapIndex ?? (preview?.lineId === active.lineId ? preview.gapIndex : null);
    clearLineOrderGesture();
    if (!wasDragging || gapIndex === null) return;
    event.preventDefault();
    event.stopPropagation();
    suppressLineClick.current = true;
    window.setTimeout(() => { suppressLineClick.current = false; }, 0);

    const beforeIds = classic.lines.map((item) => item.id);
    const order = moveLineToIndex(beforeIds, active.lineId, gapIndex + 1);
    if (beforeIds.every((id, index) => id === order[index])) {
      setLineOrderNotice('السطر في موضعه بالفعل؛ لم يتغير الترتيب.');
      return;
    }
    const affectedLocked = document?.lines?.some(
      (saved) => saved.locked && order.indexOf(saved.id) !== beforeIds.indexOf(saved.id)
    );
    if (affectedLocked) {
      setLineOrderNotice('يتأثر سطر مقفل بهذا النقل؛ لم يتغير أي ترتيب.');
      return;
    }

    const description = describeLineOrderMove(beforeIds, order, active.lineId);
    const applyMove = async () => {
      const accepted = await confirmAction({
        title: `نقل السطر ${ar(description.fromRank)} إلى الرتبة ${ar(description.rank)}؟`,
        message: 'سيُحفظ الترتيب في هذا المستند، ويمكن التراجع عنه بواسطة Ctrl+Z.',
        impacts: [{ label: 'أسطر متأثرة', count: description.affected }],
        undoable: true,
        confirmLabel: 'نقل السطر',
        tone: 'default',
      });
      if (!accepted) { setLineOrderNotice('أُلغي نقل السطر.'); return; }
      if (useEditorStore.getState().document !== document) {
        setLineOrderNotice('تغير المستند أثناء النقل؛ لم يُطبق الترتيب.');
        return;
      }
      useEditorStore.getState().setLineOrder(order, classic.lines);
      const moved = classic.lines.find((item) => item.id === active.lineId);
      if (moved) useEditorStore.getState().selectLine(moved.id, moved.variantId, moved.startPosition);
      setLineOrderNotice(`تم نقل السطر إلى الرتبة ${ar(description.rank)} وحُفظ الترتيب. يمكنك التراجع بـ Ctrl+Z.`);
    };
    void applyMove();
  };

  const onLineReorderPointerCancel = (_line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => {
    const active = lineOrderGesture.current;
    if (active && active.pointerId === event.pointerId) {
      clearLineOrderGesture();
      setLineOrderNotice('أُلغي السحب؛ لم يتغير ترتيب الأسطر.');
    }
  };

  const saveRenderedOrderAsEngineRule = () => {
    if (!document?.lineOrder?.length) return;
    const keys = [...new Set(classic.lines.map(manualLineOrderKey).filter(Boolean))];
    if (keys.length < 2) {
      setLineOrderNotice('لا تكفي مجموعات القراء المختلفة الظاهرة لإنشاء قاعدة عامة.');
      return;
    }
    saveEngineSettings({ ...readEngineSettings(), manualLineOrder: keys, manualLineOrderEnabled: true });
    setLineOrderNotice(`حُفظ ترتيب ${ar(keys.length)} مجموعات قراء كقاعدة عامة للمحرك، وستُستخدم في الآيات التي تتكرر فيها هذه المجموعات.`);
  };

  const disableRenderedOrderEngineRule = () => {
    saveEngineSettings({ ...readEngineSettings(), manualLineOrderEnabled: false });
    setLineOrderNotice('أُوقفت قاعدة الترتيب اليدوي العامة.');
  };

  /** Enter/Space على A1448 يفعّل التحديد ولا يعكسه (النقر وحده يبدّل). */
  const activateLine = useCallback(
    (line: ClassicLine) => {
      if (readOnly) return;
      if (line.source === 'MANUAL') selectLine(line.id);
      else selectLine(line.id, line.variantId, line.startPosition);
    },
    [readOnly, selectLine]
  );

  /** الزر الأيمن على أي عنصر: يحدده ويفتح قائمة أوامره (FR-ED-02.6). */
  const handleContextMenu = useCallback(
    (event: ReactMouseEvent<SVGSVGElement>) => {
      if (readOnly) return;
      event.preventDefault();
      const target = (event.target as Element).closest<SVGGElement>('[data-word-id],[data-line-id],[data-entry-variant]');
      if (!target) return;
      // كشف نوع العنصر من سماته: أداة ← اختلاف/وجه، سطر، كلمة.
      const entryVariant = target.dataset.entryVariant;
      const entryAlternative = target.dataset.entryAlternative;
      const lineId = target.dataset.lineId;
      const wordId = target.dataset.wordId;
      if (entryVariant) {
        if (entryAlternative) selectAlternative(entryVariant, entryAlternative);
        else selectVariant(entryVariant);
      } else if (lineId) {
        const variantId = target.dataset.variantIds?.split(' ')[0];
        selectLine(lineId, variantId);
      } else if (wordId) {
        selectWord(Number(wordId));
      } else {
        return;
      }
      const x = Number.isFinite(event.clientX) ? event.clientX : window.innerWidth / 2;
      const y = Number.isFinite(event.clientY) ? event.clientY : window.innerHeight / 2;
      setContextMenu({ x, y });
    },
    [readOnly, selectAlternative, selectLine, selectVariant, selectWord]
  );

  const handleWordClick = useCallback(
    (box: WordBox, event?: React.MouseEvent) => {
      if (readOnly) {
        selectWord(box.wordId);
        return;
      }

      if (currentTool === 'mark') {
        // في وضع الحروف لا نعتمد النقر العام على الكلمة؛ انقر خلية الحرف
        // الظاهرة فوق النص حتى يبقى التحديد دقيقا ولا يتحول سهوا إلى كلمة.
        if (markingMode === 'WORDS') toggleMarkedPosition(box.position);
        return;
      }

      // تحديد متعدد سريع (FR-ED-09/T2): Ctrl+نقر على كلمات متفرقة يعلّمها
      // دون تبديل الأداة، فتُسند إليها الاختلافات دفعة واحدة من المعالج.
      if ((event?.ctrlKey || event?.metaKey) && markingMode === 'WORDS') {
        toggleMarkedPosition(box.position);
        return;
      }

      selectWord(box.wordId === selectedWordId ? null : box.wordId);

      const variant = effectiveVariants.find(
        (item) => box.position >= item.startPosition && box.position <= item.endPosition
      );
      selectVariant(variant?.id ?? null);
    },
    [
      currentTool,
      effectiveVariants,
      markingMode,
      readOnly,
      selectVariant,
      selectWord,
      selectedWordId,
      toggleMarkedPosition,
    ]
  );

  const handleCharacterClick = useCallback(
    (box: WordBox, characterIndex: number) => {
      if (readOnly || currentTool !== 'mark' || markingMode !== 'CHARACTERS') return;
      toggleMarkedCharacter({ position: box.position, characterIndex });
      // الحرف نفسه هو العنصر النشط في التحديد الموحّد (لا كلمته فقط).
      selectElement({
        kind: 'CHARACTER',
        id: `${box.wordId}:${characterIndex}`,
        wordId: box.wordId,
        position: box.position,
        characterIndex,
      });
    },
    [currentTool, markingMode, readOnly, toggleMarkedCharacter]
  );

  const handleLineClick = useCallback(
    (line: ClassicLine) => {
      if (suppressLineClick.current) { suppressLineClick.current = false; return; }
      if (readOnly) return;
      if (line.source === 'MANUAL') {
        selectVariant(null);
        selectBranch(null);
        return;
      }
      const nextVariantId = line.variantId === selectedVariantId ? null : line.variantId;
      if (nextVariantId) selectLine(line.id, nextVariantId, line.startPosition);
      else {
        selectVariant(null);
        selectBranch(null);
      }
    },
    [readOnly, selectBranch, selectLine, selectVariant, selectedVariantId]
  );

  /**
   * النقر على حكم داخل سطر مركّب: السطر يحمل أحكاما عدة، فيجب أن يفتح
   * النقر موضع الحكم الذي تحته المؤشر لا أول أحكام السطر.
   */
  const handleEntryClick = useCallback(
    (_line: ClassicLine, entry: { variantId: string; alternativeId?: string }) => {
      if (readOnly || !entry.variantId) return;
      if (entry.alternativeId) selectAlternative(entry.variantId, entry.alternativeId);
      else selectVariant(entry.variantId);
      selectBranch(null);
    },
    [readOnly, selectAlternative, selectBranch, selectVariant]
  );

  // الكلمات المشمولة باختلاف: تُظلَّل تظليلا خفيفا يرشد المحرر.
  const coveredPositions = useMemo(() => {
    if (!document) return [];
    const positions = new Set<number>();
    for (const variant of effectiveVariants) {
      for (const position of positionsOfVariant(variant)) positions.add(position);
    }
    return [...positions];
  }, [document, effectiveVariants]);

  // النطاقات الحرفية المحفوظة تعرض بتظليل أدق من تظليل الكلمة الكاملة.
  const coveredCharacterRanges = useMemo(
    () =>
      effectiveVariants.flatMap((variant) =>
        lociOfVariant(variant)
          .map((locus) => locus.characterRange)
          .filter((range): range is NonNullable<typeof range> => Boolean(range))
      ),
    [effectiveVariants]
  );

  // ==================== حالات فارغة ====================

  if (!document) {
    return <CanvasMessage text="اختر سورة وآية لبدء التشجير." />;
  }

  if (!ayah || layout.boxes.length === 0) {
    return <CanvasMessage text="تعذر تحميل نص هذه الآية." tone="error" />;
  }

  const cursor = readOnly
    ? 'default'
    : currentTool === 'mark'
      ? 'crosshair'
      : 'default';

  return (
    <div data-ui-id="A111" className="editor-canvas relative h-full w-full overflow-auto bg-manuscript">
      <svg data-ui-id="A1431"
        ref={svgRef}
        role="img"
        aria-label={`تشجير الآية ${ayah.ayahNumber} من السورة ${ayah.surahNumber}`}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
        preserveAspectRatio="xMidYMin meet"
        className="h-full min-h-[520px] min-w-[920px] w-full"
        style={{ cursor }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseUp={endPan}
        onContextMenu={handleContextMenu}
      >
        <defs>
          <filter id="branch-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="3" floodOpacity="0.45" />
          </filter>
          <pattern id="canvas-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#d6d3d1" strokeWidth="0.5" />
          </pattern>
        </defs>

        <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
          {filter.showGrid && (
            <rect
              x={viewBox.x}
              y={viewBox.y}
              width={viewBox.width}
              height={viewBox.height}
              fill="url(#canvas-grid)"
              pointerEvents="none"
            />
          )}

          <TashjeerFigure
            layout={layout}
            classic={classic}
            viewBox={viewBox}
            fontSize={fontSize}
            showLabels={filter.showLabels}
            showRulers={filter.showRulers}
            showAnchors={filter.showAnchors}
            boundaries={document.boundaries}
            baseNarratorName={
              catalog.narrators.find((narrator) => narrator.id === 'narrator-hafs')?.name ?? 'حفص'
            }
            engine={engine}
            markedPositions={markedPositions}
            markedCharacters={markedCharacters}
            ayahMarkers={ayahMarkers}
            focusSegment={focusSegment}
            coveredPositions={coveredPositions}
            coveredCharacterRanges={coveredCharacterRanges}
            characterMarkingActive={!readOnly && currentTool === 'mark' && markingMode === 'CHARACTERS'}
            selectedWordId={selectedWordId}
            selectedVariantId={selectedVariantId}
            pulseLineId={pulseLineId}
            activeEntry={activeEntry}
            pulseEntryKey={pulseEntryKey}
            hoveredLineId={hoveredLineId}
            unifiedSelection={selection}
            pressedLineId={pressedLineId}
            focusedLineId={focusedLineId}
            interactive={!readOnly}
            lineOrderDrag={lineOrderDrag}
            canReorderLines={canReorderLines}
            entryDropTargetLineId={entryTransferPreview?.targetLineId ?? null}
            entryDropTargetWordPosition={entryTransferPreview?.targetWordPosition ?? null}
            onEntryPointerDown={onEntryPointerDown}
            onEntryPointerMove={onEntryPointerMove}
            onEntryPointerUp={onEntryPointerUp}
            onEntryPointerCancel={onEntryPointerCancel}
            onLineReorderPointerDown={onLineReorderPointerDown}
            onLineReorderPointerMove={onLineReorderPointerMove}
            onLineReorderPointerUp={onLineReorderPointerUp}
            onLineReorderPointerCancel={onLineReorderPointerCancel}
            onLinePressed={(line) => setPressedLineId(line.id)}
            onLinePressEnd={() => setPressedLineId(null)}
            onLineFocus={(line) => setFocusedLineId(line.id)}
            onLineBlur={() => setFocusedLineId(null)}
            onLineActivate={activateLine}
            onWordClick={handleWordClick}
            onCharacterClick={handleCharacterClick}
            onLineClick={handleLineClick}
            onEntryClick={handleEntryClick}
            onLineHoverStart={(line) => setHoveredLineId(line.id)}
            onLineHoverEnd={() => setHoveredLineId(null)}
            onReaderClick={setOpenReader}
          />
        </g>
      </svg>

      {!readOnly && classic.lines.length > 1 && (
        <button
          data-ui-id="A2213"
          type="button"
          onClick={() => setShowEngineOrderTrace(true)}
          title="اعرض سبب تقدّم كل سطر على السطر الذي يليه بحسب مفاتيح ترتيب المحرك"
          className="absolute right-3 top-3 z-20 rounded-lg border border-indigo-200 bg-white/95 px-3 py-2 text-xs font-semibold text-indigo-800 shadow-md backdrop-blur hover:border-indigo-300 hover:bg-indigo-50"
        >
          تتبّع ترتيب المحرك ({ar(engineOrderPairs.length)})
        </button>
      )}

      {entryTransferPreview && (
        <div
          data-ui-id="A2216"
          className="tashjeer-transfer-ghost pointer-events-none fixed z-[100] max-w-xs rounded-xl border border-violet-300 bg-white/95 px-3 py-2 shadow-xl"
          style={{ left: entryTransferPreview.x + 14, top: entryTransferPreview.y + 14 }}
        >
          <p className={`text-[10px] font-bold ${entryTransferPreview.mode === 'COPY' ? 'text-sky-800' : 'text-violet-800'}`}>
            {entryTransferPreview.mode === 'COPY' ? 'نسخ أداة واحدة' : 'نقل أداة واحدة'}
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-slate-800">{entryTransferPreview.sourceLabel}</p>
          <p className="mt-1 text-[10px] text-slate-500">
            {entryTransferPreview.targetWordPosition
              ? `أفلت على الكلمة ${ar(entryTransferPreview.targetWordPosition)} لنقل الحكم إليها مستقلا`
              : entryTransferPreview.targetLineId
                ? 'أفلت الآن لضم الحكم إلى هذا السطر وحده'
                : 'حرّكها فوق سطر A1450 آخر أو كلمة من A1446'}
          </p>
        </div>
      )}

      {(lineOrderNotice || document?.lineOrder?.length) && (
        <div role="status" aria-live="polite" className="absolute left-3 top-3 z-10 max-w-md rounded-lg border border-emerald-200 bg-white/95 px-3 py-2 text-xs text-emerald-900 shadow-sm">
          <p>{lineOrderNotice || 'هذا المستند يحفظ ترتيب الأسطر يدويا؛ يمكنك اعتماد الترتيب كقاعدة عامة للمحرك.'}</p>
          {document?.lineOrder?.length ? (
            <div className="mt-1 flex gap-2">
              <button type="button" onClick={saveRenderedOrderAsEngineRule} className="font-semibold underline">
                حفظ هذا الترتيب كقاعدة للمحرك
              </button>
              <button type="button" onClick={disableRenderedOrderEngineRule} className="underline">
                إيقاف القاعدة العامة
              </button>
            </div>
          ) : null}
        </div>
      )}
      <CanvasLegend characterMarkingActive={!readOnly && currentTool === 'mark' && markingMode === 'CHARACTERS'} />

      {/* بطاقة معلومات مصغرة للعنصر المُوجَّه إليه، أعلى اللوحة (FR-ED-02.3) */}
      {focusCard && (
        <SelectionFocusCard
          selection={focusCard}
          onClose={() => {
            setFocusCard(null);
            if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current);
          }}
        />
      )}

      {showEngineOrderTrace && (
        <EngineOrderTraceDialog
          pairs={engineOrderPairs}
          onClose={() => setShowEngineOrderTrace(false)}
          onInspectLine={inspectTraceLine}
        />
      )}

      <SelectionContextMenu state={contextMenu} onClose={() => setContextMenu(null)} />

      <button data-ui-id="A1432"
        type="button"
        onClick={() => setShowSymbols((value) => !value)}
        className="absolute bottom-3 right-3 z-10 rounded-lg border border-stone-200 bg-white/90 px-3 py-2 text-xs font-medium text-stone-700 shadow-sm backdrop-blur hover:bg-white"
        aria-expanded={showSymbols}
      >
        دليل الرموز
      </button>

      {showSymbols && <SymbolsLegend catalog={catalog} onClose={() => setShowSymbols(false)} />}

      {openReader && (
        <ReaderCard
          reader={openReader}
          catalog={catalog}
          onClose={() => setOpenReader(null)}
        />
      )}
    </div>
  );
}

/**
 * بطاقة تعريف الراوي: تُفتح بالنقر على رمزه في طرف السطر.
 *
 * النبذة مادة تعريفية موجزة لا تحقيق علمي، ولذلك تُذيَّل بتنبيه صريح. أما
 * الاسم والإمام والرمز فمن الكتالوج، فتظهر صحيحة حتى لراوٍ أضافه المشرف.
 */
function ReaderCard({
  reader,
  catalog,
  onClose,
}: {
  reader: ClassicReaderChip;
  catalog: TransmissionCatalog;
  onClose: () => void;
}) {
  const narrator = catalog.narrators.find((item) => item.id === reader.narratorId);
  const imam = catalog.imams.find((item) => item.id === narrator?.imamId);
  const profile = getNarratorProfile(reader.narratorId);

  return (
    <div data-ui-id="A1433"
      role="dialog"
      aria-modal="true"
      aria-label={`تعريف الراوي ${reader.name}`}
      className="absolute inset-0 z-20 flex items-center justify-center bg-stone-900/30 p-4"
      onClick={onClose}
    >
      <div data-ui-id="A1434"
        className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-base font-bold text-white"
              style={{ fontFamily: "'Amiri Quran', serif" }}
            >
              {reader.symbol || '—'}
            </span>
            <div>
              <h4 className="text-sm font-bold text-stone-900">{reader.name}</h4>
              <p className="text-[11px] text-stone-500">
                {imam ? `راوٍ عن ${imam.name}` : 'راوٍ'}
                {narrator?.legacyOrderInTayyibah
                  ? ` · ترتيبه في الطيبة ${narrator.legacyOrderInTayyibah}`
                  : ''}
              </p>
            </div>
          </div>
          <button data-ui-id="A1435"
            type="button"
            onClick={onClose}
            className="rounded px-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            aria-label="إغلاق"
          >
            ×
          </button>
        </div>

        {profile ? (
          <dl className="mt-3 space-y-1.5 border-t border-stone-100 pt-3 text-[12px] leading-relaxed">
            {profile.fullName && (
              <div>
                <dt className="inline font-medium text-stone-800">الاسم: </dt>
                <dd className="inline text-stone-600">{profile.fullName}</dd>
              </div>
            )}
            {(profile.died || profile.place) && (
              <div>
                <dt className="inline font-medium text-stone-800">الوفاة: </dt>
                <dd className="inline text-stone-600">
                  {profile.died ?? '—'}
                  {profile.place ? ` · ${profile.place}` : ''}
                </dd>
              </div>
            )}
            {profile.summary && (
              <p className="pt-1 text-stone-700">{profile.summary}</p>
            )}
          </dl>
        ) : (
          <p className="mt-3 border-t border-stone-100 pt-3 text-[12px] text-stone-500">
            لا توجد نبذة مسجّلة لهذا الراوي بعد.
          </p>
        )}

        <p className="mt-3 border-t border-stone-100 pt-2 text-[10px] leading-relaxed text-stone-400">
          نبذة تعريفية موجزة للاستئناس، وليست تحقيقا علميا. المرجع: غاية النهاية والنشر وطبقات القراء.
        </p>
      </div>
    </div>
  );
}

// ==================== عناصر خاصة بالمحرر ====================

function CanvasLegend({ characterMarkingActive = false }: { characterMarkingActive?: boolean }) {
  const categories = Object.keys(CATEGORY_LABELS) as Array<VariantCategory>;
  return (
    <div data-ui-id="A1436" className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-stone-200 bg-white/90 px-3 py-2 text-xs text-stone-600 shadow-sm backdrop-blur">
      {characterMarkingActive && (
        <p className="mb-1.5 font-medium text-amber-800">وضع الحروف: انقر الحرف نفسه — كل خلية حرف واحد فقط.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {categories.map((category) => (
          <span key={category} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: getCategorySoftColor(category), border: `1px solid ${getCategoryColor(category)}` }}
            />
            {CATEGORY_LABELS[category]}
          </span>
        ))}
      </div>
    </div>
  );
}

function CanvasMessage({ text, tone = 'muted' }: { text: string; tone?: 'muted' | 'error' }) {
  return (
    <div className="flex h-full min-h-[400px] items-center justify-center bg-[#fdfaf2]">
      <p className={tone === 'error' ? 'text-red-700' : 'text-stone-500'}>{text}</p>
    </div>
  );
}

/**
 * دليل الرموز: رموز الأئمة ورموز الرواة، وبيان أن الطريق يُذكر باسمه.
 *
 * هذه هي القاعدة التي يعمل بها المحرك في طرف السطر: يرتفع إلى رمز الإمام
 * إذا اجتمع راوياه، وينزل إلى اسم الطريق إذا انفرد.
 */
function SymbolsLegend({
  catalog,
  onClose,
}: {
  catalog: TransmissionCatalog;
  onClose: () => void;
}) {
  return (
    <div data-ui-id="A1437" className="absolute bottom-14 right-3 z-10 max-h-[70vh] w-72 overflow-auto rounded-xl border border-stone-200 bg-white/95 p-3 shadow-lg backdrop-blur">
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-xs font-bold text-stone-800">دليل الرموز</h4>
        <button data-ui-id="A1438"
          type="button"
          onClick={onClose}
          className="rounded px-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          aria-label="إغلاق"
        >
          ×
        </button>
      </div>

      <h5 className="mb-1 text-[11px] font-semibold text-stone-700">رموز الأئمة</h5>
      <ul data-ui-id="A1439" className="grid grid-cols-2 gap-x-3 gap-y-1">
        {getImamsWithSymbols(catalog).map((imam) => (
          <li data-ui-instance={String(imam.id)} data-ui-id="A1440" key={imam.id} className="flex items-center gap-1.5 text-[11px] text-stone-700">
            <span
              className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded bg-stone-800 px-0.5 text-[10px] font-bold text-white"
              style={{ fontFamily: "'Amiri Quran', serif" }}
            >
              {imam.symbol || '—'}
            </span>
            <span className="truncate">{imam.name}</span>
          </li>
        ))}
      </ul>

      <h5 className="mb-1 mt-3 text-[11px] font-semibold text-stone-700">رموز الرواة</h5>
      <ul data-ui-id="A1441" className="grid grid-cols-2 gap-x-3 gap-y-1">
        {getNarratorsByTayyibah(catalog).map((narrator) => (
          <li data-ui-instance={String(narrator.id)} data-ui-id="A1442" key={narrator.id} className="flex items-center gap-1.5 text-[11px] text-stone-700">
            <span
              className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded bg-emerald-600 px-0.5 text-[10px] font-bold text-white"
              style={{ fontFamily: "'Amiri Quran', serif" }}
            >
              {narrator.symbol || '—'}
            </span>
            <span className="truncate">{narrator.name}</span>
          </li>
        ))}
      </ul>

      <p className="mt-2 border-t border-stone-100 pt-2 text-[10px] leading-relaxed text-stone-500">
        القاعدة في طرف السطر: اجتمع الراويان → <strong>رمز الإمام</strong>، انفرد راوٍ أو
        اجتمع طريقاه → <strong>رمز الراوي</strong>، انفرد طريق → <strong>اسم الطريق</strong>.
        يمكن وضع رمز للطريق من لوحة التحكم، ويبقى الاسم هو ما يُطبع على السطر.
      </p>
    </div>
  );
}
