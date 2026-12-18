// عناصر رسم لوحة التشجير - Tashjeer Figure
//
// كل الرسم البصري للشجرة مجموع هنا في مكوّنات نقية بلا حالة ولا مخزن، حتى
// يكون ناتج المحرر في المتصفح هو نفسه الناتج الذي تفحصه الاختبارات وأدوات
// التصدير. لو بقي الرسم داخل مكوّن المحرر لتعذّر التحقق منه إلا بمتصفح.

import type { PointerEvent as ReactPointerEvent } from 'react';
import { getCategoryColor } from '@/lib/tashjeer/color-system';
import { interactionStateOf } from '@/lib/editor/interaction-state';
import type { EditorSelection } from '@/types/tashjeer';
import type {
  ClassicAgreementLine,
  ClassicLine,
  ClassicLineEntry,
  ClassicReaderChip,
  ClassicTashjeer,
} from '@/lib/tashjeer/classic-tashjeer';
import type { TashjeerEngineSettings } from '@/lib/tashjeer/engine-settings';
import type {
  AyahLayout,
  CharacterAnchor,
  CharacterRange,
  RecitationBoundary,
  WordBox,
} from '@/types/tashjeer';
import {
  characterHitBoxes,
  isCharacterInRange,
} from '@/lib/quran-logic/characters';
import { toArabicDigits } from '@/lib/utils/arabic-numbers';

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** هل هذا السطر هو (أو يحمل) العنصر النشط في التحديد الموحّد؟ نقيّة. */
function lineMatchesSelection(line: ClassicLine, selection: EditorSelection | null): boolean {
  if (!selection) return false;
  const id = selection.differenceId ?? selection.id;
  if (selection.kind === 'LINE') return (selection.lineId ?? selection.id) === line.id;
  if (selection.kind === 'DIFFERENCE') return line.variantId === id || line.entries.some((entry) => entry.variantId === id);
  if (selection.kind === 'FACE') {
    const faceId = selection.faceId ?? selection.id;
    return line.entries.some((entry) => entry.variantId === id && entry.alternativeId === faceId);
  }
  return false;
}

/**
 * الشجرة كاملة: إطار النص، وعلامات الوقف، وأسطر الأوجه، ثم كلمات الآية فوقها.
 * ترتيب الطبقات مقصود: النص آخرا ليبقى مقروءا وقابلا للنقر فوق الأسطر.
 */
export function TashjeerFigure({
  layout,
  classic,
  viewBox,
  fontSize,
  showLabels,
  boundaries,
  baseNarratorName,
  engine,
  showAnchors = false,
  showRulers = false,
  markedPositions = [],
  markedCharacters = [],
  ayahMarkers = [],
  focusSegment = null,
  coveredPositions = [],
  coveredCharacterRanges = [],
  characterMarkingActive = false,
  selectedWordId = null,
  selectedVariantId = null,
  pulseLineId = null,
  hoveredLineId = null,
  unifiedSelection = null,
  pressedLineId = null,
  focusedLineId = null,
  interactive = true,
  lineOrderDrag = null,
  canReorderLines = false,
  onLineReorderPointerDown,
  onLineReorderPointerMove,
  onLineReorderPointerUp,
  onLineReorderPointerCancel,
  onEntryPointerDown,
  onEntryPointerMove,
  onEntryPointerUp,
  onEntryPointerCancel,
  entryDropTargetLineId = null,
  onExplainOrder,
  onLinePressed,
  onLinePressEnd,
  onLineFocus,
  onLineBlur,
  onLineActivate,
  /** الأداة النشطة (اختلاف أو وجه) داخل سطر: تُميَّز هي لا سطرها كله. */
  activeEntry = null,
  /** أداة (اختلاف داخل سطر) تُنبض لحظيا بعد إحضارها إلى مجال الرؤية. */
  pulseEntryKey = null,
  onWordClick,
  onCharacterClick,
  onLineClick,
  onEntryClick,
  onLineHoverStart,
  onLineHoverEnd,
  onReaderClick,
}: {
  layout: AyahLayout;
  classic: ClassicTashjeer;
  viewBox: ViewBox;
  fontSize: number;
  showLabels: boolean;
  boundaries: RecitationBoundary[];
  baseNarratorName: string;
  engine: TashjeerEngineSettings;
  showAnchors?: boolean;
  showRulers?: boolean;
  markedPositions?: number[];
  /** الحروف التي نقرها المحرر في جلسة التعليم الحالية. */
  markedCharacters?: CharacterAnchor[];
  /** نهايات الآيات داخل نافذة العمل، لطبع رقم الآية بين الآيتين الموصولتين. */
  ayahMarkers?: Array<{ position: number; ayahNumber: number }>;
  /** المقطع المشجَّر وحده؛ ما خرج عنه يُخفَّت في العرض. */
  focusSegment?: { startPosition: number; endPosition: number } | null;
  coveredPositions?: number[];
  /** نطاقات حرفية محفوظة داخل اختلافات الآية. */
  coveredCharacterRanges?: CharacterRange[];
  /** يرسم خلايا الحروف القابلة للنقر من دون تفكيك تشكيل الكلمة. */
  characterMarkingActive?: boolean;
  selectedWordId?: number | null;
  selectedVariantId?: string | null;
  /** سطر يُنبض لحظيا بعد إحضاره إلى مجال الرؤية (FR-ED-02.4). */
  pulseLineId?: string | null;
  /** الأداة النشطة في التحديد الموحّد: اختلاف كله أو وجه بعينه. */
  activeEntry?: { variantId: string; alternativeId?: string } | null;
  /** مفتاح أداة تُنبض لحظيا: «variantId::alternativeId». */
  pulseEntryKey?: string | null;
  hoveredLineId?: string | null;
  /** التحديد الموحّد (مصدر الحقيقة الواحد) — يميّز السطر حتى لو حُدد من لوحة أخرى. */
  unifiedSelection?: EditorSelection | null;
  /** حالات الضغط/التركيز تُدار في الحاوية التفاعلية، فيبقى الرسم نقيًا. */
  pressedLineId?: string | null;
  focusedLineId?: string | null;
  /** عرض فقط (/quran): يعطّل كل تفاعل تحريري على السطر. */
  interactive?: boolean;
  lineOrderDrag?: { lineId: string; offsetY: number; gapIndex: number; guideY: number } | null;
  canReorderLines?: boolean;
  onLineReorderPointerDown?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  onLineReorderPointerMove?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  onLineReorderPointerUp?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  onLineReorderPointerCancel?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  /** سحب حكم واحد بـ Ctrl: النسخ، ومع Ctrl+Shift النقل. */
  onEntryPointerDown?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  onEntryPointerMove?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  onEntryPointerUp?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  onEntryPointerCancel?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  entryDropTargetLineId?: string | null;
  onExplainOrder?: (line: ClassicLine, nextLine: ClassicLine | null, index: number, total: number) => void;
  onLinePressed?: (line: ClassicLine) => void;
  onLinePressEnd?: () => void;
  onLineFocus?: (line: ClassicLine) => void;
  onLineBlur?: () => void;
  onLineActivate?: (line: ClassicLine) => void;
  onWordClick?: (box: WordBox, event?: React.MouseEvent) => void;
  onCharacterClick?: (box: WordBox, characterIndex: number) => void;
  onLineClick?: (line: ClassicLine) => void;
  /** النقر على حكم بعينه داخل سطر مركّب: يفتح موضعه لا موضع أول أحكامه. */
  onEntryClick?: (line: ClassicLine, entry: ClassicLineEntry) => void;
  onLineHoverStart?: (line: ClassicLine) => void;
  onLineHoverEnd?: () => void;
  /** النقر على رمز راوٍ: تفتح اللوحة بطاقة تعريفه. */
  onReaderClick?: (reader: ClassicReaderChip) => void;
}) {
  return (
    <>
      {showRulers && <Rulers viewBox={viewBox} />}

      <BaselineBand layout={layout} viewBox={viewBox} baseNarratorName={baseNarratorName} />

      <FocusSegmentShade layout={layout} focusSegment={focusSegment} />

      <AyahMarkers layout={layout} markers={ayahMarkers} fontSize={fontSize} />

      <BoundaryMarkers boundaries={boundaries} layout={layout} />

      <g data-ui-id="A1443">
        {classic.lines.map((line, lineOrderIndex) => (
          <ClassicLineShape data-ui-instance={String(line.id)}
            key={line.id}
            line={line}
            lineOrderIndex={lineOrderIndex}
            canReorder={canReorderLines}
            dragOffsetY={lineOrderDrag?.lineId === line.id ? lineOrderDrag.offsetY : 0}
            isReordering={lineOrderDrag?.lineId === line.id}
            onReorderPointerDown={onLineReorderPointerDown}
            onReorderPointerMove={onLineReorderPointerMove}
            onReorderPointerUp={onLineReorderPointerUp}
            onReorderPointerCancel={onLineReorderPointerCancel}
            onEntryPointerDown={onEntryPointerDown}
            onEntryPointerMove={onEntryPointerMove}
            onEntryPointerUp={onEntryPointerUp}
            onEntryPointerCancel={onEntryPointerCancel}
            entryDropTargetLineId={entryDropTargetLineId === line.id}
            onExplainOrder={onExplainOrder}
            nextLine={classic.lines[lineOrderIndex + 1] ?? null}
            totalLines={classic.lines.length}
            fontSize={fontSize}
            showLabels={showLabels}
            showMadd={engine.showMaddColumn}
            showRule={engine.showRuleUnderWord && showLabels}
            textBottom={classic.textBottom}
            isSelected={
              selectedVariantId !== null &&
              (line.variantId === selectedVariantId || line.entries.some((entry) => entry.variantId === selectedVariantId))
            }
            isPulsing={line.id === pulseLineId}
            activeEntry={activeEntry}
            pulseEntryKey={pulseEntryKey}
            isHovered={line.id === hoveredLineId}
            isActiveSelection={lineMatchesSelection(line, unifiedSelection)}
            isPressed={pressedLineId === line.id}
            isFocused={focusedLineId === line.id}
            isDisabled={!interactive}
            onClick={() => onLineClick?.(line)}
            onEntryClick={(entry) => onEntryClick?.(line, entry)}
            onHoverStart={() => onLineHoverStart?.(line)}
            onHoverEnd={() => onLineHoverEnd?.()}
            onPointerStart={() => onLinePressed?.(line)}
            onPointerEnd={() => onLinePressEnd?.()}
            onFocusStart={() => onLineFocus?.(line)}
            onFocusEnd={() => onLineBlur?.()}
            onActivate={() => onLineActivate?.(line)}
            onReaderClick={onReaderClick}
          />
        ))}
        {lineOrderDrag && (
          <line data-line-order-drop-indicator="true"
            x1={viewBox.x + 12} x2={viewBox.x + viewBox.width - 12}
            y1={lineOrderDrag.guideY} y2={lineOrderDrag.guideY}
            stroke="#16a34a" strokeWidth={3} strokeLinecap="round"
            strokeDasharray="12 5" pointerEvents="none" />
        )}

        {classic.agreement && (
          <AgreementLine
            agreement={classic.agreement}
            showLabels={showLabels}
            isHovered={classic.agreement.id === hoveredLineId}
            onHoverStart={() => onLineHoverStart?.({ id: classic.agreement!.id } as ClassicLine)}
            onHoverEnd={() => onLineHoverEnd?.()}
            onReaderClick={onReaderClick}
          />
        )}
      </g>

      <g>
        {layout.boxes
          .filter(
            (box) =>
              focusSegment === null ||
              (box.position >= focusSegment.startPosition && box.position <= focusSegment.endPosition)
          )
          .map((box) => (
          <WordShape data-ui-instance={String(box.position)}
            key={box.wordId}
            box={box}
            fontSize={fontSize}
            isOutsideFocus={false}
            isMarked={markedPositions.includes(box.position)}
            markedCharacters={markedCharacters.filter((anchor) => anchor.position === box.position)}
            isSelected={box.wordId === selectedWordId}
            isCovered={coveredPositions.includes(box.position)}
            coveredCharacterRanges={coveredCharacterRanges}
            characterMarkingActive={characterMarkingActive}
            showAnchors={showAnchors}
            onClick={(event) => onWordClick?.(box, event)}
            onCharacterClick={(characterIndex) => onCharacterClick?.(box, characterIndex)}
          />
        ))}
      </g>
    </>
  );
}

// ==================== الكلمة ====================

function WordShape({
  box,
  fontSize,
  isOutsideFocus = false,
  isMarked,
  markedCharacters,
  isSelected,
  isCovered,
  coveredCharacterRanges,
  characterMarkingActive,
  showAnchors,
  onClick,
  onCharacterClick,
}: {
  box: WordBox;
  fontSize: number;
  /** خارج المقطع المشجَّر: يُعرض مخفَّتا فيبقى مقروءا ولا يشتّت. */
  isOutsideFocus?: boolean;
  isMarked: boolean;
  markedCharacters: CharacterAnchor[];
  isSelected: boolean;
  isCovered: boolean;
  coveredCharacterRanges: CharacterRange[];
  characterMarkingActive: boolean;
  showAnchors: boolean;
  onClick: (event: React.MouseEvent) => void;
  onCharacterClick: (characterIndex: number) => void;
}) {
  const cells = characterHitBoxes(box);
  const markedIndexes = new Set(markedCharacters.map((anchor) => anchor.characterIndex));
  const hasCharacterCoverage = coveredCharacterRanges.some((range) =>
    range.start.position <= box.position && range.end.position >= box.position
  );
  const highlight = characterMarkingActive
    ? 'transparent'
    : isMarked
      ? '#fde68a'
      : isSelected
        ? '#bbf7d0'
        : isCovered && !hasCharacterCoverage
          ? '#f1f5f9'
          : 'transparent';
  const hitPadX = 2.2;
  const hitPadY = 10;

  return (
    <g data-ui-id="A1446"
      onClick={characterMarkingActive ? undefined : onClick}
      style={{ cursor: 'pointer' }}
      data-word-id={box.wordId}
      opacity={isOutsideFocus ? 0.32 : 1}
    >
      <rect
        x={box.x - 4}
        y={box.topY - 4}
        width={box.width + 8}
        height={box.height + 8}
        rx={6}
        fill={highlight}
        stroke={!characterMarkingActive && (isMarked || isSelected) ? '#0f766e' : 'transparent'}
        strokeWidth={1.2}
        pointerEvents={characterMarkingActive ? 'none' : 'auto'}
      />

      {(characterMarkingActive || hasCharacterCoverage || markedIndexes.size > 0) &&
        cells.map((cell) => {
          const isMarkedCharacter = markedIndexes.has(cell.index);
          const isCoveredCharacter = coveredCharacterRanges.some((range) =>
            isCharacterInRange({ position: box.position, characterIndex: cell.index }, range)
          );

          return (
            <g key={`${box.wordId}-char-${cell.index}`} data-character-index={cell.index}>
              <rect data-ui-id="A1447"
                className={characterMarkingActive ? 'char-hit' : undefined}
                x={cell.x - hitPadX}
                y={box.topY - hitPadY}
                width={cell.width + hitPadX * 2}
                height={box.height + hitPadY * 2}
                rx={4}
                fill={isMarkedCharacter ? '#f59e0b' : isCoveredCharacter ? '#94a3b8' : '#f8fafc'}
                fillOpacity={isMarkedCharacter ? 0.42 : isCoveredCharacter ? 0.28 : characterMarkingActive ? 0.55 : 0}
                stroke={
                  characterMarkingActive ? (isMarkedCharacter ? '#b45309' : '#64748b') : 'transparent'
                }
                strokeWidth={characterMarkingActive ? (isMarkedCharacter ? 1.4 : 0.85) : 0}
                style={{ cursor: characterMarkingActive ? 'pointer' : 'inherit' }}
                onClick={(event) => {
                  if (!characterMarkingActive) return;
                  event.stopPropagation();
                  onCharacterClick(cell.index);
                }}
              >
                <title>{`الحرف ${toArabicDigits(cell.index)}: ${cell.text}`}</title>
              </rect>
              {characterMarkingActive && (
                <text
                  x={cell.centerX}
                  y={box.bottomY + 13}
                  textAnchor="middle"
                  fontSize={9}
                  fill={isMarkedCharacter ? '#92400e' : '#57534e'}
                  fontFamily="system-ui, sans-serif"
                  pointerEvents="none"
                  style={{ userSelect: 'none', fontWeight: 700 }}
                >
                  {toArabicDigits(cell.index)}
                </text>
              )}
            </g>
          );
        })}

      <text
        x={box.centerX}
        y={box.baselineY}
        textAnchor="middle"
        fontSize={fontSize}
        fontFamily="'Amiri Quran', 'Amiri', serif"
        fill="#1c1917"
        pointerEvents="none"
        style={{ direction: 'rtl', userSelect: 'none' }}
      >
        {box.text}
      </text>

      {showAnchors && (
        <>
          <circle cx={box.centerX} cy={box.topY - 3} r={2} fill="#94a3b8" opacity={0.55} />
          <circle cx={box.centerX} cy={box.bottomY + 3} r={2} fill="#94a3b8" opacity={0.55} />
        </>
      )}

      <title>{`الكلمة ${box.position}: ${box.text}`}</title>
    </g>
  );
}

// ==================== سطر التشجير الكلاسيكي ====================
//
// شكل السطر الواحد، مطابقا للمصحف المشجّر:
//
//                          كلمة الاختلاف          (نص الآية أعلاه)
//                                │
//                             إمالة              ← اسم الحكم عند الكلمة
//   ج ع  ┈┈┈┈┈┈┈┈┈┈┈┈┈┈├────────┴────────┤┈┈┈┈┈┈┈┈┈┈  ٤
//    ↑                       ↑                          ↑
//  رموز القراء يسارا     خط الوجه              حركات المد يمينا
//   (الترتيب من آخر الآية)
//
// الخط التوضيحي الرفيع يمتد بطول الآية كلها دائما، منفصلا عن خط الوجه، حتى
// تصل العين من الكلمة إلى بطاقة القارئ ولو كان الاختلاف كلمة واحدة.
//
// رموز القراء في **الطرف الأيسر**: ترتيب قراءة الاختلاف يبدأ من آخر كلمة في
// الآية، وآخر الآية في الرسم العربي هو الطرف الأيسر، فتقع البطاقة حيث تنتهي
// عين القارئ لا حيث تبدأ.

function ClassicLineShape({
  line,
  lineOrderIndex = 0,
  canReorder = false,
  dragOffsetY = 0,
  isReordering = false,
  onReorderPointerDown,
  onReorderPointerMove,
  onReorderPointerUp,
  onReorderPointerCancel,
  onEntryPointerDown,
  onEntryPointerMove,
  onEntryPointerUp,
  onEntryPointerCancel,
  entryDropTargetLineId = false,
  onExplainOrder,
  nextLine = null,
  totalLines = 0,
  fontSize,
  showLabels,
  showMadd,
  showRule,
  textBottom,
  isSelected,
  isPulsing = false,
  activeEntry = null,
  pulseEntryKey = null,
  isHovered,
  isActiveSelection = false,
  isPressed = false,
  isFocused = false,
  isDisabled = false,
  onClick,
  onEntryClick,
  onHoverStart,
  onHoverEnd,
  onPointerStart,
  onPointerEnd,
  onFocusStart,
  onFocusEnd,
  onActivate,
  onReaderClick,
}: {
  line: ClassicLine;
  lineOrderIndex?: number;
  canReorder?: boolean;
  dragOffsetY?: number;
  isReordering?: boolean;
  onReorderPointerDown?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  onReorderPointerMove?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  onReorderPointerUp?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  onReorderPointerCancel?: (line: ClassicLine, event: ReactPointerEvent<SVGGElement>) => void;
  onEntryPointerDown?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  onEntryPointerMove?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  onEntryPointerUp?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  onEntryPointerCancel?: (line: ClassicLine, entry: ClassicLineEntry, event: ReactPointerEvent<SVGGElement>) => void;
  entryDropTargetLineId?: boolean;
  onExplainOrder?: (line: ClassicLine, nextLine: ClassicLine | null, index: number, total: number) => void;
  nextLine?: ClassicLine | null;
  totalLines?: number;
  fontSize: number;
  showLabels: boolean;
  showMadd: boolean;
  showRule: boolean;
  /** أسفل كتلة النص: تبدأ منه الوصلة حتى لا تخترق أسطر الآية الملتفة. */
  textBottom: number;
  isSelected: boolean;
  isPulsing?: boolean;
  /** الأداة النشطة: تُقارن بأدوات السطر فيُميَّز المطابق وحده. */
  activeEntry?: { variantId: string; alternativeId?: string } | null;
  /** مفتاح أداة تُنبض داخل هذا السطر: «variantId::alternativeId». */
  pulseEntryKey?: string | null;
  isHovered: boolean;
  /** التحديد الموحّد من أي لوحة (لا `selectedVariantId` المحلي وحده). */
  isActiveSelection?: boolean;
  isPressed?: boolean;
  isFocused?: boolean;
  isDisabled?: boolean;
  onClick: () => void;
  onEntryClick?: (entry: ClassicLineEntry) => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onPointerStart?: () => void;
  onPointerEnd?: () => void;
  onFocusStart?: () => void;
  onFocusEnd?: () => void;
  onActivate?: () => void;
  onReaderClick?: (reader: ClassicReaderChip) => void;
}) {
  const color = getCategoryColor(line.category);
  const selected = isSelected || isActiveSelection;
  // الحالة الواحدة تُحسب في مكان واحد وتُقرأ من DOM للفحص والاختبار.
  const state = interactionStateOf({
    disabled: isDisabled, hovered: isHovered, focused: isFocused,
    selected, pressed: isPressed,
  });
  const strokeWidth = isDisabled ? 1 : isPressed ? 3.2 : selected ? 2.6 : isFocused || isHovered ? 2 : 1.4;
  const opacity = isDisabled ? 0.45 : selected || isHovered || isPressed || isFocused ? 1 : 0.92;

  if (line.marks.length === 0) return null;

  const startX = line.spanStartX;
  const endX = line.spanEndX;
  const ruleFontSize = Math.max(11, Math.round(fontSize * 0.42));

  // أحكام السطر: في التشجير المعتمد يجتمع في السطر الواحد مدٌّ وفرشٌ وإدغام،
  // كلٌّ فوق كلمته. لذلك نرسم لكل حكم تغليظه ووصلاته واسمه على حدة.
  const entries = line.entries.length > 0 ? line.entries : [];

  return (
    <g data-ui-id="A1448"
      role="button"
      tabIndex={isDisabled ? -1 : 0}
      aria-label={`سطر التشجير: ${line.label} — ${line.ruleLabel}`}
      aria-pressed={selected}
      aria-disabled={isDisabled}
      data-interaction-state={state}
      data-line-selected={selected ? '1' : '0'}
      data-line-order-index={lineOrderIndex}
      data-line-order-dragging={isReordering ? 'true' : 'false'}
      transform={isReordering ? `translate(0 ${dragOffsetY})` : undefined}
      onClick={isDisabled ? undefined : onClick}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onPointerDown={isDisabled ? undefined : (event) => { onPointerStart?.(); onReorderPointerDown?.(line, event); }}
      onPointerMove={isDisabled ? undefined : (event) => onReorderPointerMove?.(line, event)}
      onPointerUp={(event) => { onPointerEnd?.(); onReorderPointerUp?.(line, event); }}
      onPointerCancel={(event) => { onPointerEnd?.(); onReorderPointerCancel?.(line, event); }}
      onLostPointerCapture={(event) => onReorderPointerCancel?.(line, event)}
      onFocus={onFocusStart}
      onBlur={onFocusEnd}
      onKeyDown={(event) => {
        if (isDisabled) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          (onActivate ?? onClick)();
        }
      }}
      style={{ cursor: isDisabled ? 'not-allowed' : canReorder ? (isReordering ? 'grabbing' : 'grab') : 'pointer', outline: 'none', touchAction: canReorder ? 'pan-y' : undefined, opacity: isReordering ? 0.72 : undefined }}
      data-line-id={line.id}
      data-row-y={line.rowY}
      data-lane={line.lane}
      data-entries={entries.length}
      data-variant-ids={[...new Set([line.variantId, ...entries.map((entry) => entry.variantId)])].join(' ')}
    >
      {/* ممر شفاف عريض لتسهيل النقر على السطر */}
      <rect
        x={Math.min(startX, line.guideStartX)}
        y={line.rowY - 9}
        width={Math.max(Math.max(endX, line.guideEndX) - Math.min(startX, line.guideStartX), 1)}
        height={18}
        fill="transparent"
      />
      {/* حلقة تركيز مرئية للوحة المفاتيح: لا تدخل في التخطيط ولا تحجب النص. */}
      {isFocused && !isDisabled && (
        <rect
          x={Math.min(startX, line.guideStartX) - 8}
          y={line.rowY - 16}
          width={Math.max(Math.max(endX, line.guideEndX) - Math.min(startX, line.guideStartX), 1) + 16}
          height={32}
          rx={6}
          fill="none"
          stroke="#9c6f24"
          strokeWidth={1.2}
          strokeDasharray="4 3"
          opacity={0.9}
          pointerEvents="none"
        />
      )}
      {entryDropTargetLineId && (
        <rect
          data-entry-drop-target="true"
          x={Math.min(startX, line.guideStartX) - 10}
          y={line.rowY - 20}
          width={Math.max(Math.max(endX, line.guideEndX) - Math.min(startX, line.guideStartX), 1) + 20}
          height={40}
          rx={8}
          fill="rgba(16,185,129,0.08)"
          stroke="#059669"
          strokeWidth={2.2}
          strokeDasharray="6 3"
          pointerEvents="none"
        />
      )}
      {isPulsing && (
        <rect
          x={Math.min(startX, line.guideStartX) - 6}
          y={line.rowY - 14}
          width={Math.max(Math.max(endX, line.guideEndX) - Math.min(startX, line.guideStartX), 1) + 12}
          height={28}
          rx={6}
          fill={color}
          className="tashjeer-pulse"
          pointerEvents="none"
        />
      )}

      {/* الخط التوضيحي بطول الآية كلها. لا نرسمه إلا حين يقصر خط الوجه عن
          الآية (وضع VARIANT_SPAN)، إذ يكون خط الوجه نفسه هو خط الآية في
          الوضع الافتراضي، فرسم خط ثانٍ فوقه تكرار لا يراه أحد. */}
      {(line.guideStartX < startX - 0.5 || line.guideEndX > endX + 0.5) && (
        <line
          x1={line.guideStartX}
          y1={line.rowY}
          x2={line.guideEndX}
          y2={line.rowY}
          stroke={color}
          strokeWidth={0.8}
          strokeDasharray="1 4"
          opacity={selected || isHovered ? 0.6 : 0.38}
        />
      )}

      {/* السطر الأفقي: يبدأ من الطرف الأيسر وينتهي عند الطرف الأيمن */}
      <line
        x1={startX}
        y1={line.rowY}
        x2={endX}
        y2={line.rowY}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        opacity={opacity}
        filter={selected ? 'url(#branch-glow)' : undefined}
      />

      {entries.map((entry, index) => (
        <ClassicEntryShape
          key={`${entry.variantId}-${entry.alternativeId}-${index}`}
          entry={entry}
          rowY={line.rowY}
          textBottom={textBottom}
          strokeWidth={strokeWidth}
          opacity={opacity}
          isSelected={selected}
          isActive={
            activeEntry != null &&
            entry.variantId === activeEntry.variantId &&
            (activeEntry.alternativeId === undefined || entry.alternativeId === activeEntry.alternativeId)
          }
          isPulsing={pulseEntryKey === `${entry.variantId}::${entry.alternativeId ?? ''}`}
          showRule={showRule}
          showMadd={showMadd}
          ruleFontSize={ruleFontSize}
          onClick={onEntryClick ? () => onEntryClick(entry) : undefined}
          onPointerDown={onEntryPointerDown ? (event) => onEntryPointerDown(line, entry, event) : undefined}
          onPointerMove={onEntryPointerMove ? (event) => onEntryPointerMove(line, entry, event) : undefined}
          onPointerUp={onEntryPointerUp ? (event) => onEntryPointerUp(line, entry, event) : undefined}
          onPointerCancel={onEntryPointerCancel ? (event) => onEntryPointerCancel(line, entry, event) : undefined}
          entryDragEnabled={!isDisabled && Boolean(onEntryPointerDown)}
        />
      ))}

      {/* رموز القراء في الطرف الأيسر من السطر: أين يقرأ القارئ */}
      {showLabels && (
        <ReaderSymbols
          readers={line.readers}
          fallbackName={line.primaryNarratorName}
          symbolDisplay={line.symbolDisplay}
          color={color}
          rightX={line.guideStartX - 12}
          y={line.rowY}
          onReaderClick={onReaderClick}
        />
      )}

      {/* فتح أثر ترتيب السطر: يشرح المحرك سبب تقديم هذا السطر على التالي. */}
      {onExplainOrder && line.orderTrace && !isDisabled && (
        <g
          data-ui-id="A2213"
          data-ui-instance={line.id}
          role="button"
          tabIndex={0}
          aria-label={'لماذا قُدّم هذا السطر على السطر التالي؟ الرتبة ' + toArabicDigits(lineOrderIndex + 1)}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onExplainOrder(line, nextLine, lineOrderIndex, totalLines);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              event.stopPropagation();
              onExplainOrder(line, nextLine, lineOrderIndex, totalLines);
            }
          }}
          style={{ cursor: 'pointer', outline: 'none' }}
        >
          <circle
            cx={Math.max(endX, line.guideEndX) + 34}
            cy={line.rowY - 1}
            r={10}
            fill={line.orderTrace.overrideSource ? '#f5f3ff' : '#eff6ff'}
            stroke={line.orderTrace.overrideSource ? '#8b5cf6' : '#2563eb'}
            strokeWidth={1.4}
          />
          <text
            x={Math.max(endX, line.guideEndX) + 34}
            y={line.rowY + 3}
            textAnchor="middle"
            fontSize={12}
            fontWeight={800}
            fill={line.orderTrace.overrideSource ? '#6d28d9' : '#1d4ed8'}
            pointerEvents="none"
          >
            ?
          </text>
          <title>افتح أثر قرار المحرك: لماذا قُدّم هذا السطر؟</title>
        </g>
      )}

      {/* حركات المد في الهامش الأيمن قبالة السطر، بالأرقام العربية */}
      {showMadd && typeof line.maddHarakat === 'number' && (
        <text
          x={endX + 18}
          y={line.rowY + 4}
          textAnchor="middle"
          fontSize={15}
          fontFamily="'Amiri Quran', 'Amiri', serif"
          fill="#78716c"
          style={{ userSelect: 'none', fontWeight: 700 }}
        >
          {toArabicDigits(line.maddHarakat)}
        </text>
      )}

      {/* وسم الأسطر المصحَّحة يدويا: دمج أوجه أو ربط أجزاء أنشأها المحرر.
          علامة بنفسجية صغيرة في الطرف الأيسر فوق رموز القراء. */}
      {(line.linkIds?.length ?? 0) > 0 && (
        <g>
          <circle
            cx={line.guideStartX - 12}
            cy={line.rowY - 13}
            r={7.5}
            fill="#f5f3ff"
            stroke="#8b5cf6"
            strokeWidth={0.9}
          />
          <text
            x={line.guideStartX - 12}
            y={line.rowY - 9.5}
            textAnchor="middle"
            fontSize={10}
            fill="#6d28d9"
            style={{ userSelect: 'none', fontWeight: 700 }}
          >
            ↔
          </text>
        </g>
      )}

      <title>{lineTitle(line)}</title>
    </g>
  );
}

/**
 * حكم واحد على السطر: تغليظ مداه، ووصلاته إلى كلماته، واسمه فوقه.
 *
 * هذا هو موضع التصحيح الجوهري في العرض: كان السطر يحمل حكما واحدا، فصار
 * يحمل أحكام قراءة الراوي كلها في هذه الآية، كل حكم مثبَّت على كلمته
 * ومكتوب فوقها بمقدار مدّه إن كان مدّا.
 */
function ClassicEntryShape({
  entry,
  rowY: lineRowY,
  textBottom,
  strokeWidth,
  opacity,
  isSelected,
  isActive = false,
  isPulsing = false,
  showRule,
  showMadd,
  ruleFontSize,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  entryDragEnabled = false,
}: {
  entry: ClassicLineEntry;
  rowY: number;
  textBottom: number;
  strokeWidth: number;
  opacity: number;
  isSelected: boolean;
  /** هل هذا الحكم (الاختلاف/الوجه) هو العنصر النشط في التحديد الموحّد؟ */
  isActive?: boolean;
  /** نبضة إحضار لحظية بعد التمرير إليه من لوحة أخرى. */
  isPulsing?: boolean;
  showRule: boolean;
  showMadd: boolean;
  ruleFontSize: number;
  onClick?: () => void;
  onPointerDown?: (event: ReactPointerEvent<SVGGElement>) => void;
  onPointerMove?: (event: ReactPointerEvent<SVGGElement>) => void;
  onPointerUp?: (event: ReactPointerEvent<SVGGElement>) => void;
  onPointerCancel?: (event: ReactPointerEvent<SVGGElement>) => void;
  entryDragEnabled?: boolean;
}) {
  if (entry.marks.length === 0) return null;

  const rowY = lineRowY + (entry.rowOffset ?? 0);
  const sourceLabel = entry.source === 'GLOBAL_RULE' ? 'قاعدة عامة' : entry.source === 'EDITOR' ? 'يدوي' : 'محرك';
  const color = entry.color;
  const madd = typeof entry.maddHarakat === 'number' ? toArabicDigits(entry.maddHarakat) : '';
  const ruleText = madd ? `${entry.ruleLabel} ${madd}` : entry.ruleLabel;
  const emphases =
    entry.emphases && entry.emphases.length > 0
      ? entry.emphases
      : [
          {
            startX: entry.emphasisStartX,
            endX: entry.emphasisEndX,
            labelX: entry.labelX,
            marks: entry.marks,
          },
        ];

  return (
    <g data-ui-id="A1450"
      data-entry-variant={entry.variantId}
      data-entry-alternative={entry.alternativeId}
      data-entry-source={entry.source ?? 'ENGINE'}
      data-local-override={entry.hasLocalOverride || undefined}
      data-entry-rank={entry.orderRank}
      data-emphases={emphases.length}
      onPointerDown={(event) => {
        if (!entryDragEnabled || !(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        event.stopPropagation();
        onPointerDown?.(event);
      }}
      onPointerMove={(event) => {
        if (entryDragEnabled) onPointerMove?.(event);
      }}
      onPointerUp={(event) => {
        if (entryDragEnabled) onPointerUp?.(event);
      }}
      onPointerCancel={(event) => {
        if (entryDragEnabled) onPointerCancel?.(event);
      }}
      onLostPointerCapture={(event) => onPointerCancel?.(event)}
      style={{ cursor: entryDragEnabled ? 'copy' : 'pointer' }}
      onClick={
        onClick
          ? (event) => {
              event.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      {/* نبضة الإحضار: إطار يومض حول مدى الأداة نفسها لا حول سطرها كله */}
      {isPulsing &&
        emphases.map((emphasis, emphasisIndex) => (
          <rect
            key={`pulse-${entry.alternativeId}-${emphasisIndex}`}
            x={Math.min(emphasis.startX, emphasis.labelX) - 8}
            y={rowY - 16}
            width={Math.max(emphasis.endX - emphasis.startX, 24) + 16}
            height={32}
            rx={7}
            fill={color}
            className="tashjeer-pulse"
            pointerEvents="none"
          />
        ))}

      {/* الحكم النشط: إطار بلون التحديد الموحّد + توهج، هو بالذات */}
      {isActive &&
        emphases.map((emphasis, emphasisIndex) => (
          <rect
            key={`active-${entry.alternativeId}-${emphasisIndex}`}
            x={Math.min(emphasis.startX, emphasis.labelX) - 7}
            y={rowY - 15}
            width={Math.max(emphasis.endX - emphasis.startX, 24) + 14}
            height={30}
            rx={6}
            fill="none"
            stroke="#059669"
            strokeWidth={2}
            strokeDasharray="4 2"
            filter="url(#branch-glow)"
            pointerEvents="none"
          />
        ))}

      {emphases.map((emphasis, emphasisIndex) => (
        <g key={`emphasis-${entry.alternativeId}-${emphasisIndex}`}>
          <line
            x1={emphasis.startX}
            y1={rowY}
            x2={emphasis.endX}
            y2={rowY}
            stroke={color}
            strokeWidth={isActive ? strokeWidth + 3.2 : strokeWidth + 2.2}
            strokeLinecap="round"
            opacity={opacity}
            filter={isActive ? 'url(#branch-glow)' : undefined}
          />

          {emphasis.marks.map((mark) => (
            <g key={`c-${entry.alternativeId}-${mark.wordId}-${mark.position}`}>
              <line
                x1={mark.x}
                y1={mark.bottomY + 2}
                x2={mark.x}
                y2={mark.bottomY + 10}
                stroke={color}
                strokeWidth={1.2}
                opacity={0.75}
              />
              <line
                x1={mark.x}
                y1={textBottom + 6}
                x2={mark.x}
                y2={rowY}
                stroke={color}
                strokeWidth={1}
                strokeDasharray="2 2"
                opacity={0.5}
              />
              <circle
                cx={mark.x}
                cy={rowY}
                r={isSelected ? 3.4 : 2.6}
                fill={color}
                stroke="#ffffff"
                strokeWidth={1}
              />
            </g>
          ))}

          {showRule && (
            <text
              x={emphasis.labelX}
              y={rowY - 6}
              textAnchor="middle"
              fontSize={ruleFontSize}
              fontFamily="'Amiri Quran', 'Amiri', serif"
              fill={color}
              style={{ direction: 'rtl', userSelect: 'none', fontWeight: 700 }}
            >
              {showMadd ? ruleText : entry.ruleLabel}
            </text>
          )}
        </g>
      ))}

      <text x={entry.labelX} y={rowY + 13} textAnchor="middle" fontSize={9}
        fill={entry.hasLocalOverride ? '#92400e' : '#57534e'}
        style={{ direction: 'rtl', userSelect: 'none' }}>
        {sourceLabel}{entry.hasLocalOverride ? ' · متجاوز محليًا' : ''}
      </text>
      <title>{`${sourceLabel}${entry.hasLocalOverride ? ' — متجاوز محليًا' : ''} — ${entry.ruleLabel} — ${entry.categoryLabel}${
        typeof entry.maddHarakat === 'number' ? ` — ${toArabicDigits(entry.maddHarakat)} حركات` : ''
      }`}</title>
    </g>
  );
}

/**
 * رموز القراء في طرف السطر الأيسر. الرمز هو مفتاح القراءة في المصحف
 * المشجّر: يعرف القارئ من نظرة واحدة أن هذا السطر يخصه.
 *
 * كل رمز عنصر مستقل بإحداثي محسوب، لا نص واحد مجمّع. سببان:
 *
 *   1. **الجهة**. النص الواحد كان يُرسم بـ `text-anchor="end"` مع
 *      `direction: rtl`، وفي هذه الحال يعني «end» طرفَ النص في اتجاه
 *      الكتابة، أي حافته اليسرى، فينسكب النص يمينا من نقطة الإرساء ويظهر
 *      في الجهة اليمنى — عكس المطلوب. الإحداثي الصريح مع `middle` لا
 *      يتأثر باتجاه الكتابة أصلا، فالنتيجة واحدة في كل محرك رسم.
 *   2. **التفاعل**. الرمز المستقل يمكن النقر عليه لمعرفة صاحبه.
 *
 * الترتيب من اليمين إلى اليسار: أول الرواة في الطيبة أقربهم إلى السطر.
 */
function ReaderSymbols({
  readers,
  fallbackName,
  symbolDisplay,
  color,
  rightX,
  y,
  onReaderClick,
}: {
  readers: ClassicReaderChip[];
  fallbackName: string;
  symbolDisplay: ClassicLine['symbolDisplay'];
  color: string;
  /** الحافة اليمنى لكتلة الرموز: تنمو الكتلة يسارا انطلاقا منها. */
  rightX: number;
  y: number;
  onReaderClick?: (reader: ClassicReaderChip) => void;
}) {
  const chips = layoutReaderChips(readers, fallbackName, symbolDisplay, rightX, y);

  if (chips.length === 0) return null;

  return (
    <g data-ui-id="A1451">
      {chips.map((chip) => (
        <g data-ui-instance={String(chip.key)} data-ui-id="A1452"
          key={chip.key}
          onClick={
            chip.reader && onReaderClick
              ? (event) => {
                  // لا نفتح تحرير الوجه عند النقر على الرمز؛ المقصود صاحبه.
                  event.stopPropagation();
                  onReaderClick(chip.reader!);
                }
              : undefined
          }
          style={{ cursor: chip.reader && onReaderClick ? 'pointer' : 'inherit' }}
          data-narrator-id={chip.reader?.narratorId}
        >
          <rect
            x={chip.x - chip.width / 2}
            y={y - 9}
            width={chip.width}
            height={18}
            rx={4}
            fill="transparent"
          />
          <text
            x={chip.x}
            y={y + 5}
            textAnchor="middle"
            fontSize={15}
            fontFamily="'Amiri Quran', 'Amiri', serif"
            fill={color}
            style={{ userSelect: 'none', fontWeight: 700 }}
          >
            {chip.text}
          </text>
          {chip.reader && <title>{chip.reader.name}</title>}
        </g>
      ))}
    </g>
  );
}

interface PlacedChip {
  key: string;
  text: string;
  x: number;
  width: number;
  reader?: ClassicReaderChip;
}

/**
 * يوزّع بطاقات القراء أفقيا انطلاقا من الحافة اليمنى نحو اليسار.
 *
 * القياس تقريبي مقصود: الغرض تباعد ثابت لا يعتمد على قياس المتصفح، حتى
 * يكون ناتج الخادم والاختبارات هو ناتج الشاشة نفسه.
 */
function layoutReaderChips(
  readers: ClassicReaderChip[],
  fallbackName: string,
  symbolDisplay: ClassicLine['symbolDisplay'],
  rightX: number,
  _y: number
): PlacedChip[] {
  const gap = 4;

  // عرض الاسم يتناسب مع حروفه، والرمز حرف أو حرفان فله عرض ثابت مريح.
  const measure = (text: string) => Math.max(13, text.length * 8.5 + 6);

  if (symbolDisplay === 'NAMES') {
    const text = readers[0]?.name ?? fallbackName;
    if (!text) return [];
    const width = measure(text);
    return [{ key: 'name', text, x: rightX - width / 2, width, reader: readers[0] }];
  }

  const chips: PlacedChip[] = [];
  let cursor = rightX;

  for (const reader of readers) {
    const text = chipDisplayText(reader, symbolDisplay);
    if (!text) continue;
    const width = measure(text);
    chips.push({
      key: `${reader.kind}-${reader.id}`,
      text,
      x: cursor - width / 2,
      width,
      reader,
    });
    cursor -= width + gap;
  }

  if (chips.length === 0) {
    const text = fallbackName;
    if (!text) return [];
    const width = measure(text);
    return [{ key: 'name', text, x: rightX - width / 2, width, reader: readers[0] }];
  }

  return chips;
}

/**
 * نص البطاقة حسب القاعدة:
 *   إمام اجتمع راوياه → رمز الإمام.
 *   راوٍ انفرد → اسم الراوي (لا رمزه وحده).
 *   اجتمع طريقاه → رمز الراوي.
 *   طريق انفرد → اسم الطريق دائما.
 */
function chipDisplayText(
  reader: ClassicReaderChip,
  symbolDisplay: ClassicLine['symbolDisplay']
): string {
  if (reader.kind === 'PATH') return reader.name;

  if (reader.kind === 'NARRATOR') {
    if (symbolDisplay === 'SYMBOLS') return reader.symbol.trim() || reader.name;
    if (symbolDisplay === 'BOTH' && reader.symbol.trim()) {
      return `${reader.symbol} ${reader.name}`.trim();
    }
    return reader.name;
  }

  if (symbolDisplay === 'NAMES') return reader.name;
  if (symbolDisplay === 'BOTH') {
    return reader.symbol.trim() ? `${reader.symbol} ${reader.name}`.trim() : reader.name;
  }

  return reader.symbol.trim() || reader.name;
}

function lineTitle(line: ClassicLine): string {
  const readers = line.readerNames.join('، ');
  const rules = line.entries
    .map((entry) => {
      const madd =
        typeof entry.maddHarakat === 'number' ? ` (${toArabicDigits(entry.maddHarakat)} حركات)` : '';
      return `• ${entry.ruleLabel}${madd} — ${entry.categoryLabel}`;
    })
    .join('\n');

  const linkNote =
    (line.linkIds?.length ?? 0) > 0
      ? `\n⟵ سطر مصحَّح يدويا: ${toArabicDigits(line.linkIds?.length ?? 0)} علاقة من المحرر`
      : '';

  return `القراء: ${readers}\nأحكام هذا السطر:\n${rules}${linkNote}`;
}

// ==================== عناصر مساعدة ====================

/**
 * إطار نص الآية. لا نرسم تحته خطا فاصلا: أول سطر تشجير هو الذي يلي النص
 * مباشرة، وأي خط إضافي هنا كان يُقرأ خطأ على أنه سطر وجه.
 */
function BaselineBand({
  layout,
  viewBox,
  baseNarratorName,
}: {
  layout: { boxes: WordBox[] };
  viewBox: { x: number; y: number; width: number; height: number };
  baseNarratorName: string;
}) {
  if (layout.boxes.length === 0) return null;

  const top = Math.min(...layout.boxes.map((box) => box.topY));
  const bottom = Math.max(...layout.boxes.map((box) => box.bottomY));
  const rightX = Math.max(...layout.boxes.map((box) => box.x + box.width));
  const leftX = Math.min(...layout.boxes.map((box) => box.x));

  return (
    <g pointerEvents="none">
      <rect
        x={leftX - 10}
        y={top - 8}
        width={rightX - leftX + 20}
        height={bottom - top + 16}
        rx={10}
        fill="#fffdf7"
        stroke="#e7e5e4"
        strokeWidth={1}
      />
      <text
        x={viewBox.x + 12}
        y={top - 16}
        fontSize={11}
        fill="#0f766e"
        fontFamily="system-ui, sans-serif"
        style={{ direction: 'rtl', userSelect: 'none' }}
      >
        نص المصحف · {baseNarratorName}
      </text>
    </g>
  );
}

/**
 * علامات الوقف والابتداء التي أدخلها المحقق. ترسم كدليل بصري فقط؛ لا تفترض
 * صحة وقف من غير بيانات علمية ولا تمنع المحرر من تغيير اختياره.
 */
function BoundaryMarkers({
  boundaries,
  layout,
}: {
  boundaries: RecitationBoundary[];
  layout: { boxByPosition: Map<number, WordBox> };
}) {
  const labels: Record<RecitationBoundary['kind'], string> = {
    WAQF: 'وقف',
    IBTIDA: 'ابتداء',
    WASL: 'وصل',
    NO_WASL: 'ممنوع الوصل',
  };
  const colors: Record<RecitationBoundary['kind'], string> = {
    WAQF: '#7c3aed',
    IBTIDA: '#0f766e',
    WASL: '#0369a1',
    NO_WASL: '#b91c1c',
  };

  return (
    <g pointerEvents="none">
      {boundaries.map((boundary) => {
        const box = layout.boxByPosition.get(boundary.position);
        if (!box) return null;
        // بعد الكلمة في RTL يكون عند طرفها الأيسر، وقبلها عند طرفها الأيمن.
        const x = boundary.kind === 'IBTIDA' ? box.x + box.width + 4 : box.x - 4;
        const y = boundary.kind === 'IBTIDA' ? box.topY - 13 : box.bottomY + 16;
        const color = colors[boundary.kind];
        const text = `${boundary.label || labels[boundary.kind]}${
          boundary.connectsToNextAyah ? ' ↔ التالية' : ''
        }`;

        return (
          <g key={boundary.id} opacity={0.94}>
            <line
              x1={x}
              y1={boundary.kind === 'IBTIDA' ? box.topY - 2 : box.bottomY + 2}
              x2={x}
              y2={y + (boundary.kind === 'IBTIDA' ? 4 : -4)}
              stroke={color}
              strokeWidth={1.1}
              strokeDasharray="2 2"
            />
            <rect
              x={x - 17}
              y={y - 10}
              width={Math.max(34, text.length * 6.5 + 10)}
              height={17}
              rx={5}
              fill="#ffffff"
              stroke={color}
              strokeWidth={0.8}
            />
            <text
              x={x}
              y={y + 2}
              textAnchor="middle"
              fontSize={9.5}
              fill={color}
              fontFamily="system-ui, sans-serif"
              style={{ direction: 'rtl', userSelect: 'none', fontWeight: 700 }}
            >
              {text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * سطر «جمهور»: يُرسم وحده حين تخلو الآية من أي اختلاف.
 *
 * لا يُنسب إلى راوٍ. كان يُطبع «الجمهور · حفص» وهو خطأ منهجي: نص المصحف
 * مكتوب برواية حفص، لكن الوجه عند اتفاق القراء وجه الجمهور كلهم لا وجه حفص.
 *
 * وهو تفاعلي: عند التمرير عليه تنكشف رموز القراء، وبالنقر على أي رمز تُفتح
 * بطاقة صاحبه.
 */
function AgreementLine({
  agreement,
  showLabels,
  isHovered,
  onHoverStart,
  onHoverEnd,
  onReaderClick,
}: {
  agreement: ClassicAgreementLine;
  showLabels: boolean;
  isHovered: boolean;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onReaderClick?: (reader: ClassicReaderChip) => void;
}) {
  const color = '#0f766e';
  const y = agreement.rowY;
  // الكلمة في الطرف الأيسر كبقية بطاقات الأسطر، وترتيبها من آخر الآية.
  const labelRightX = agreement.guideStartX - 12;
  const labelWidth = Math.max(40, agreement.label.length * 9 + 10);
  const labelCenterX = labelRightX - labelWidth / 2;

  return (
    <g data-ui-id="A1455"
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      data-line-id={agreement.id}
      data-agreement="true"
    >
      <rect
        x={labelCenterX - labelWidth / 2}
        y={y - 10}
        width={agreement.guideEndX - (labelCenterX - labelWidth / 2)}
        height={20}
        fill="transparent"
      />

      {/* الخط التوضيحي بطول الآية: مع الاتفاق خط كما مع الاختلاف. */}
      <line
        x1={agreement.guideStartX}
        y1={y}
        x2={agreement.guideEndX}
        y2={y}
        stroke={color}
        strokeWidth={isHovered ? 1.1 : 0.8}
        strokeDasharray="1 4"
        opacity={isHovered ? 0.6 : 0.4}
      />

      {/* خط الاتفاق نفسه: ممتد مع الآية كلها، فالقراء كلهم على وجه واحد. */}
      <line
        x1={agreement.guideStartX}
        y1={y}
        x2={agreement.guideEndX}
        y2={y}
        stroke={color}
        strokeWidth={isHovered ? 2 : 1.4}
        strokeLinecap="round"
        opacity={0.92}
      />

      {showLabels && (
        <text
          x={labelCenterX}
          y={y + 5}
          textAnchor="middle"
          fontSize={15}
          fontFamily="'Amiri Quran', 'Amiri', serif"
          fill={color}
          style={{ userSelect: 'none', fontWeight: 700 }}
        >
          {agreement.label}
        </text>
      )}

      {/* عند التمرير تنكشف رموز القراء فوق السطر: من قرأ بهذا الوجه. */}
      {showLabels && isHovered && (
        <ReaderSymbols
          readers={agreement.readers}
          fallbackName={agreement.label}
          symbolDisplay="SYMBOLS"
          color={color}
          rightX={agreement.guideEndX}
          y={y - 18}
          onReaderClick={onReaderClick}
        />
      )}

      <title>{`اتفق القراء العشرة على وجه واحد في هذه الآية — ${agreement.label}`}</title>
    </g>
  );
}

/**
 * ظل المقطع المشجَّر: حين يحدّد المحقق وقفا ويطلب تشجير ما قبله وحده، يجب
 * أن يرى حدود ما يعمل عليه، لا أن يخمّنها من غياب الأسطر.
 */
function FocusSegmentShade({
  layout,
  focusSegment,
}: {
  layout: AyahLayout;
  focusSegment: { startPosition: number; endPosition: number } | null;
}) {
  if (!focusSegment) return null;

  const boxes = layout.boxes.filter(
    (box) =>
      box.position >= focusSegment.startPosition && box.position <= focusSegment.endPosition
  );
  if (boxes.length === 0) return null;

  const left = Math.min(...boxes.map((box) => box.x));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const top = Math.min(...boxes.map((box) => box.topY));
  const bottom = Math.max(...boxes.map((box) => box.bottomY));

  return (
    <g pointerEvents="none">
      <rect
        x={left - 8}
        y={top - 10}
        width={right - left + 16}
        height={bottom - top + 20}
        rx={8}
        fill="#ecfeff"
        stroke="#0e7490"
        strokeWidth={1}
        strokeDasharray="6 4"
        opacity={0.75}
      />
      <text
        x={right + 6}
        y={top - 14}
        fontSize={10}
        fill="#0e7490"
        fontFamily="system-ui, sans-serif"
        style={{ direction: 'rtl', userSelect: 'none' }}
      >
        المقطع المشجَّر
      </text>
    </g>
  );
}

/**
 * رقم الآية بين الآيتين الموصولتين.
 *
 * حين يصل المحقق آخر آية بأول التي بعدها لا يجوز أن يختفي حد الآية: علامة
 * رأس الآية جزء من الرسم، وبها يعرف الناظر أن الحكم واقع بين آيتين.
 */
function AyahMarkers({
  layout,
  markers,
  fontSize,
}: {
  layout: AyahLayout;
  markers: Array<{ position: number; ayahNumber: number }>;
  fontSize: number;
}) {
  if (markers.length === 0) return null;

  return (
    <g pointerEvents="none">
      {markers.map((marker) => {
        const box = layout.boxByPosition.get(marker.position);
        if (!box) return null;
        const radius = Math.max(11, fontSize * 0.36);
        const cx = box.x - radius - 4;
        const cy = box.baselineY - fontSize * 0.28;

        return (
          <g key={`ayah-marker-${marker.position}`}>
            <circle cx={cx} cy={cy} r={radius} fill="#fffdf7" stroke="#a8a29e" strokeWidth={1} />
            <text
              x={cx}
              y={cy + radius * 0.38}
              textAnchor="middle"
              fontSize={radius * 1.05}
              fontFamily="'Amiri Quran', 'Amiri', serif"
              fill="#57534e"
              style={{ userSelect: 'none' }}
            >
              {toArabicDigits(marker.ayahNumber)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Rulers({ viewBox }: { viewBox: { x: number; y: number; width: number; height: number } }) {
  const step = 100;
  const marks: number[] = [];
  for (let x = Math.ceil(viewBox.x / step) * step; x < viewBox.x + viewBox.width; x += step) {
    marks.push(x);
  }

  return (
    <g opacity={0.6} pointerEvents="none">
      {marks.map((x) => (
        <g key={x}>
          <line
            x1={x}
            y1={viewBox.y}
            x2={x}
            y2={viewBox.y + viewBox.height}
            stroke="#cbd5e1"
            strokeWidth={0.5}
            strokeDasharray="4 6"
          />
          <text x={x + 3} y={viewBox.y + 12} fontSize={9} fill="#94a3b8">
            {x}
          </text>
        </g>
      ))}
    </g>
  );
}
