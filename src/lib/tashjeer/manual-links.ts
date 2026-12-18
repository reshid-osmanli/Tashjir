// الروابط اليدوية والأجزاء - Manual Links & Segments Engine
//
// هذه الوحدة هي جسر «المحرر يصحّح المحرك»:
//
//   المحرك يقترح الأسطر والترتيب تلقائيا، ثم يأتي المحقق فيصحّح النتيجة
//   يدويا من المحرر. كل تصحيح يُخزَّن في المستند بوصفه علاقة صريحة (رابط):
//
//     FACE_TO_FACE    هذا الوجه مركّب/متفق مع وجه آخر — أيا كان قارئه.
//     LINE_TO_LINE    هذا السطر يُدمج بسطر آخر في تركيب واحد.
//     SEGMENT_TO_LINE جزء محدد من السطر يتبع سطرا آخر (Line→Segment→Line).
//     SEGMENT_TO_RULE جزء محدد من السطر يرتبط بقاعدة في سطر آخر
//                     (Line→Segment→Rule) دون إنشاء سطر جديد كامل.
//     DIFFERENCE_TO_LINE اختلاف محدد يُلحق بسطر هدف (بناءة آلية الحافظة
//                     FR-ED-06): تنقل أحكام الاختلاف وحدها من أسطرها
//                     الطبيعية إلى سطر المرساة الوجهي، ويُسقط ما فرغ منها.
//                     تختلف عن LINE_TO_LINE بأنها لا تسحب معها بقية أحكام
//                     السطر الطبيعي — «العنصران فقط لا السطر كله».
//
//   والعلاقة إما MERGE (تغيّر شكل العرض: سطر واحد يحمل الطرفين) أو
//   REFERENCE (تسجَّل وتُعرض في التتبع والخصائص دون تغيير الأسطر).
//
// ولا تفترض الدوال هنا شيئا عن القارئ ولا عن افتراضات المحرك: العلاقة
// بين وجهين من راوٍ واحد صحيحة، وبين وجهين من قارئين مختلفين صحيحة كذلك،
// لأن قرار المحقق هو المصدر.
//
// الترتيب اليدوي:
//   sortLinesByManualOrder يرتب أسطر العرض وفق document.lineOrder بعد أن
//   يبنيها المحرك، فتصحيح ترتيب صف واحد لا يستلزم إعادة تشغيل المحرك،
//   والصفوف المتأثرة تُزاح إزاحة إدراج آمنة لا تكسر روابطها.

import type {
  LineSegment,
  LinkEndpoint,
  TashjeerLink,
} from '@/types/tashjeer';
import type { AyahLayout } from '@/types/tashjeer';
import { getCategoryColor } from './color-system';
import { marksForWordRange } from './line-marks';
import { narratorTayyibahOrder } from './symbols';
import type { ClassicLine, ClassicLineEntry, ClassicReaderChip } from './classic-tashjeer';

// ==================== مطابقة الأطراف بالأسطر ====================

/** هل يحمل السطر وجها بعينه (معرّف الاختلاف والوجه)؟ */
function lineHasFace(line: ClassicLine, endpoint: LinkEndpoint): boolean {
  if (endpoint.type !== 'FACE') return false;
  const [variantId, alternativeId] = splitFaceKey(endpoint.id);
  return line.entries.some(
    (entry) => entry.variantId === variantId && entry.alternativeId === alternativeId
  );
}

/** هل السطر هو الطرف المطلوب (بمعرّفه أو ضمن ما دُمج فيه)؟ */
function lineMatchesEndpoint(line: ClassicLine, endpoint: LinkEndpoint): boolean {
  if (endpoint.type === 'FACE') return lineHasFace(line, endpoint);
  if (endpoint.type === 'LINE') {
    return line.id === endpoint.id || (line.mergedFrom ?? []).includes(endpoint.id);
  }
  return false;
}

/** أسطر يحمل الطرف المطلوب، مرتبة كما في قائمة الأسطر. */
function linesForEndpoint(lines: ClassicLine[], endpoint: LinkEndpoint): ClassicLine[] {
  return lines.filter((line) => lineMatchesEndpoint(line, endpoint));
}

/**
 * أسطر تستهدفها قاعدة: معرّف اختلاف صريح، أو معرّف قاعدة عامة فيطابق
 * مواضعها المشتقة (global:<ruleId>:...).
 */
function linesForRuleTarget(lines: ClassicLine[], ruleId: string): ClassicLine[] {
  return lines.filter((line) =>
    line.entries.some(
      (entry) => entry.variantId === ruleId || entry.variantId.startsWith(`global:${ruleId}:`)
    )
  );
}

function splitFaceKey(key: string): [string, string] {
  const separator = key.indexOf('::');
  if (separator === -1) return [key, ''];
  return [key.slice(0, separator), key.slice(separator + 2)];
}

// ==================== تطبيق الروابط ====================

export interface AppliedLinkResult {
  lines: ClassicLine[];
  /** الروابط التي وجدت طرفيها وطُبّقت فعلا (MERGE غيّر العرض). */
  appliedMergeIds: string[];
  /** الروابط المرجعية التي ارتبطت بأسطر ظاهرة. */
  appliedReferenceIds: string[];
}

/**
 * يطبّق روابط المحرر على أسطر المحرك: دمج الطرفين في سطر واحد للعلاقات
 * MERGE، ووسم الأسطر بالروابط المرجعية دون تغيير شكلها.
 *
 * الدالة نقية: تعدّل نسخة جديدة من القائمة وترجعها، ولا تلمس المدخلات.
 */
export function applyManualLinks(
  lines: ClassicLine[],
  layout: AyahLayout,
  links: TashjeerLink[],
  segments: LineSegment[]
): AppliedLinkResult {
  let current = lines.map((line) => ({ ...line }));
  const appliedMergeIds: string[] = [];
  const appliedReferenceIds: string[] = [];

  const mergeLinks = links.filter((link) => link.relation === 'MERGE');
  const referenceLinks = links.filter((link) => link.relation === 'REFERENCE');

  for (const link of mergeLinks) {
    if (link.kind === 'FACE_TO_FACE' || link.kind === 'LINE_TO_LINE') {
      const result = mergeEndpointLines(current, link);
      if (result) {
        current = result;
        appliedMergeIds.push(link.id);
      }
      continue;
    }

    if (link.kind === 'ENTRY_TO_LINE') {
      const result = moveEntryIntoLine(current, link);
      if (result) {
        current = result;
        appliedMergeIds.push(link.id);
      }
      continue;
    }

    if (link.kind === 'DIFFERENCE_TO_LINE') {
      const result = moveDifferenceIntoLine(current, link);
      if (result) {
        current = result;
        appliedMergeIds.push(link.id);
      }
      continue;
    }

    if (link.kind === 'SEGMENT_TO_LINE' || link.kind === 'SEGMENT_TO_RULE') {
      const segment = segments.find((item) => item.id === link.from.id);
      if (!segment) continue;
      const targets =
        link.kind === 'SEGMENT_TO_LINE'
          ? linesForEndpoint(current, link.to)
          : linesForRuleTarget(current, link.to.id);
      const target = targets[0];
      if (!target) continue;

      const entry = segmentEntry(segment, target, layout);
      if (!entry) continue;

      target.entries = [...target.entries, entry];
      target.marks = [...target.marks, ...entry.marks].sort(
        (first, second) => first.position - second.position
      );
      target.startPosition = Math.min(target.startPosition, segment.startPosition);
      target.endPosition = Math.max(target.endPosition, segment.endPosition);
      target.linkIds = [...(target.linkIds ?? []), link.id];
      if (target.orderTrace) {
        target.orderTrace = { ...target.orderTrace, adjustedByEditor: true };
      }
      appliedMergeIds.push(link.id);
    }
  }

  for (const link of referenceLinks) {
    // علاقة اختلافين اليدوية (حزمة 05/T2): أثرها الحاسم في محرك التراكيب
    // (تنافٍ/ارتباط قبل توليد الأسطر) لا في دمجها هنا؛ لذا تُوسم أسطر الطرفين
    // فتُعدّ مفعّلة متى ظهر أحد الاختلافين في العرض.
    if (link.kind === 'DIFFERENCE_TO_DIFFERENCE') {
      const owners = [
        ...linesForRuleTarget(current, link.from.id),
        ...linesForRuleTarget(current, link.to.id),
      ];
      if (owners.length === 0) continue;
      for (const owner of owners) {
        owner.linkIds = [...(owner.linkIds ?? []), link.id];
      }
      appliedReferenceIds.push(link.id);
      continue;
    }
    const owners = linesForEndpoint(current, link.from).concat(linesForEndpoint(current, link.to));
    if (owners.length === 0) continue;
    for (const owner of owners) {
      owner.linkIds = [...(owner.linkIds ?? []), link.id];
    }
    appliedReferenceIds.push(link.id);
  }

  return { lines: current, appliedMergeIds, appliedReferenceIds };
}

/** يدمج سطري الطرفين في سطر واحد يحمل أحكامهما معا. */
function mergeEndpointLines(
  lines: ClassicLine[],
  link: TashjeerLink
): ClassicLine[] | null {
  const fromLines = linesForEndpoint(lines, link.from);
  const toLines = linesForEndpoint(lines, link.to);
  const from = fromLines[0];
  const to = toLines.find((candidate) => candidate !== from);
  if (!from || !to) return null;

  const merged = mergeTwoLines(from, to);
  merged.linkIds = [...(from.linkIds ?? []), ...(to.linkIds ?? []), link.id];
  merged.mergedFrom = [...(from.mergedFrom ?? []), ...(to.mergedFrom ?? []), to.id];

  const fromIndex = lines.indexOf(from);
  return [
    ...lines.slice(0, fromIndex),
    merged,
    ...lines.slice(fromIndex + 1).filter((line) => line !== to),
  ];
}

/** دمج سطرين في تركيب واحد: الأحكام والقراء والرموز كلها مجتمعة. */
export function mergeTwoLines(from: ClassicLine, to: ClassicLine): ClassicLine {
  const existingEntries = new Set(
    from.entries.map((entry) => `${entry.variantId}::${entry.alternativeId}`)
  );
  const entries = [
    ...from.entries,
    ...to.entries.filter(
      (entry) => !existingEntries.has(`${entry.variantId}::${entry.alternativeId}`)
    ),
  ];

  const readers = combineChips(from.readers, to.readers);
  const narratorIds = [...new Set([...from.narratorIds, ...to.narratorIds])].sort(
    (first, second) => narratorTayyibahOrder(first) - narratorTayyibahOrder(second)
  );
  const marks = [...from.marks, ...to.marks].sort(
    (first, second) => first.position - second.position
  );

  return {
    ...from,
    entries,
    ...(from.orderTrace ? { orderTrace: { ...from.orderTrace, adjustedByEditor: true } } : {}),
    readers,
    narratorIds,
    symbols: readers.map((chip) => chip.symbol).filter(Boolean),
    primarySymbol: readers[0]?.symbol ?? from.primarySymbol,
    primaryNarratorName: readers[0]?.name ?? from.primaryNarratorName,
    readerNames: readers.map((chip) => chip.name),
    label: readers.map((chip) => chip.symbol || chip.name).join(' ') || from.label,
    readingText: [from.readingText, to.readingText].filter(Boolean).join(' … '),
    readingLabel: [from.readingLabel, to.readingLabel].filter(Boolean).join(' + '),
    ruleLabel: [from.ruleLabel, to.ruleLabel].filter(Boolean).join(' + '),
    marks,
    startPosition: Math.min(from.startPosition, to.startPosition),
    endPosition: Math.max(from.endPosition, to.endPosition),
    linkIds: [],
    mergedFrom: [],
  };
}

// ==================== إلحاق اختلاف بسطر (DIFFERENCE_TO_LINE) ====================

/**
 * يعيد بناء الحقول المشتقة من الأحكام بعد تغيّر قائمة entries: العلامات
 * والمدى ونصوص الوصف. حقول هوية السطر (معرّفه، وحدات قراءته، رموز قرائه)
 * لا تُمسّ — الوحدات خاصية التركيب لا الأحكام المعروضة، فإخلاء حكم من سطر
 * لا يغيّر من يقرأ بذلك التركيب.
 *
 * تُستعمل لسطر المصدر بعد نزع أحكامه، ولسطر الهدف بعد إلحاقها في آخره
 * (أدنى رتبة متاحة — القرار المحسوم في FR-ED-06).
 */
export function rebuildLineFromEntries(
  line: ClassicLine,
  entries: ClassicLineEntry[],
  linkId?: string
): ClassicLine {
  const marks = entries
    .flatMap((entry) => entry.marks)
    .sort((first, second) => first.position - second.position);
  const join = (values: Array<string | undefined>, separator: string) =>
    [...new Set(values.filter((value): value is string => Boolean(value)))].join(separator);
  return {
    ...line,
    entries,
    marks,
    ...(linkId && line.orderTrace ? {
      orderTrace: { ...line.orderTrace, adjustedByEditor: true },
    } : {}),
    startPosition: Math.min(...entries.map((entry) => entry.startPosition)),
    endPosition: Math.max(...entries.map((entry) => entry.endPosition)),
    ruleLabel: join(entries.map((entry) => entry.ruleLabel), ' + '),
    readingLabel: join(entries.map((entry) => entry.readingLabel), ' + '),
    readingText: join(entries.map((entry) => entry.readingText), ' … '),
    linkIds: linkId ? [...(line.linkIds ?? []), linkId] : line.linkIds,
  };
}

/**
 * ينقل أحكام اختلاف محدد من أسطرها الطبيعية إلى السطر الذي يحمل وجه
 * المرساة (طرف to من نوع FACE)، ويسقط السطر الذي يفرغ من أحكامه.
 *
 * يرجع null عند عدم التطبيق: المرساة غير موجودة، أو الاختلاف بلا أحكام
 * ظاهرة (وجهه المصحفي لا يُرسم)، أو كل أحكامه في سطر الهدف أصلًا —
 * فيبقى الرابط مسجلا في لوحة العلاقات بلا أثر مرئي مضلل.
 */
export function moveDifferenceIntoLine(
  lines: ClassicLine[],
  link: TashjeerLink
): ClassicLine[] | null {
  const target = linesForEndpoint(lines, link.to)[0];
  if (!target) return null;

  const moved: ClassicLineEntry[] = [];
  let removedAny = false;
  const seen = new Set<string>(target.entries.map((entry) => `${entry.variantId}::${entry.alternativeId}`));
  const survivors: ClassicLine[] = [];
  for (const line of lines) {
    if (line === target) {
      survivors.push(line);
      continue;
    }
    const own = line.entries.filter((entry) =>
      link.from.type === 'FACE'
        ? `${entry.variantId}::${entry.alternativeId}` === link.from.id
        : entry.variantId === link.from.id
    );
    if (own.length === 0) {
      survivors.push(line);
      continue;
    }
    removedAny = true;
    for (const entry of own) {
      // الوجه نفسه قد يظهر في تراكيب عدة بما فيها الهدف أصلًا؛ الإضافة تُزال
      // ازدواجًا بمفتاح الوجه، لكن الإزالة من الأسطر الأخرى أثر قائم بذاته —
      // فالاختلاف يصير معروضًا في سطر الهدف وحده.
      const key = `${entry.variantId}::${entry.alternativeId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      moved.push(entry);
    }
    const remaining = line.entries.filter((entry) =>
      link.from.type === 'FACE'
        ? `${entry.variantId}::${entry.alternativeId}` !== link.from.id
        : entry.variantId !== link.from.id
    );
    // بلا بقايا يُسقط السطر الصوري كله؛ اختلافه الوحيد انتقل بلا نسخ.
    if (remaining.length === 0) continue;
    survivors.push(rebuildLineFromEntries(line, remaining));
  }
  // لا تطبيق بلا إزالة: الاختلاف إما بلا أحكام ظاهرة، أو هو في الهدف وحده أصلًا.
  if (!removedAny) return null;

  const targetIndex = survivors.indexOf(target);
  survivors[targetIndex] = moved.length
    ? rebuildLineFromEntries(target, [...target.entries, ...moved], link.id)
    : { ...target, linkIds: [...(target.linkIds ?? []), link.id] };
  return survivors;
}

/** نقل/نسخ حكم مرئي واحد فقط من سطر بعينه إلى سطر المرساة. */
function moveEntryIntoLine(lines: ClassicLine[], link: TashjeerLink): ClassicLine[] | null {
  const faceKey = link.entryFaceKey;
  if (!faceKey) return null;

  const [variantId, alternativeId] = splitFaceKey(faceKey);
  if (!variantId || !alternativeId) return null;

  // RULE يعني نسخة حكم جديدة أنشأها أمر النسخ؛ تظهر مؤقتا في ناتج المحرك
  // وربما في أكثر من تركيب. ننزع نسخها المولدة كلها ونثبت واحدة في الهدف.
  // LINE يعني عملية نقل؛ ننزع الحكم من السطر المرئي الذي ضغطه المستخدم فقط.
  const copyMode = link.from.type === 'RULE';
  const sourceLineId = link.from.type === 'LINE' ? link.from.id : undefined;
  // الوجه الواحد قد يظهر على أكثر من تركيب؛ entryTargetLineId يحفظ السطر
  // الذي قصده المستخدم، فلا يذهب الحكم إلى أول سطر يصادف الوجه نفسه.
  const target =
    (link.entryTargetLineId
      ? lines.find((line) => line.id === link.entryTargetLineId && lineMatchesEndpoint(line, link.to))
      : undefined) ?? linesForEndpoint(lines, link.to)[0];
  if (!target || (!copyMode && target.id === sourceLineId)) return null;
  const sourceLines = lines.filter((line) =>
    (!sourceLineId || line.id === sourceLineId) &&
    line.entries.some((entry) => entry.variantId === variantId && entry.alternativeId === alternativeId)
  );
  const sourceEntry = sourceLines
    .flatMap((line) => line.entries)
    .find((entry) => entry.variantId === variantId && entry.alternativeId === alternativeId);
  if (!sourceEntry) return null;

  const targetAlreadyHasEntry = target.entries.some(
    (entry) => entry.variantId === variantId && entry.alternativeId === alternativeId
  );
  const removeFrom = new Set(sourceLines.filter((line) =>
    copyMode ? line !== target : line.id === sourceLineId && line !== target
  ));
  const survivors: ClassicLine[] = [];

  for (const line of lines) {
    if (!removeFrom.has(line)) {
      survivors.push(line);
      continue;
    }
    const remaining = line.entries.filter(
      (entry) => !(entry.variantId === variantId && entry.alternativeId === alternativeId)
    );
    // لا نُسقط السطر إلا إذا كان الحكم المنقول هو محتواه الوحيد.
    if (remaining.length === 0) continue;
    survivors.push(rebuildLineFromEntries(line, remaining, link.id));
  }

  const targetIndex = survivors.findIndex((line) => line.id === target.id);
  if (targetIndex < 0) return null;
  const targetAfterRemoval = survivors[targetIndex]!;
  survivors[targetIndex] = targetAlreadyHasEntry
    ? { ...targetAfterRemoval, linkIds: [...(targetAfterRemoval.linkIds ?? []), link.id] }
    : rebuildLineFromEntries(
        targetAfterRemoval,
        [...targetAfterRemoval.entries, sourceEntry],
        link.id
      );
  return survivors;
}

/** بناء حكم «جزء مرتبط» يلحق بالسطر الهدف. */
function segmentEntry(
  segment: LineSegment,
  target: ClassicLine,
  layout: AyahLayout
): ClassicLineEntry | null {
  const marks = marksForWordRange(
    segment.startPosition,
    segment.endPosition,
    layout,
    segment.characterRange
  );
  if (marks.length === 0) return null;

  return {
    variantId: `segment:${segment.id}`,
    alternativeId: '',
    category: target.category,
    categoryLabel: target.categoryLabel,
    ruleLabel: segment.title,
    readingText: segment.title,
    readingLabel: 'جزء مرتبط',
    color: getCategoryColor(target.category),
    marks,
    startPosition: segment.startPosition,
    endPosition: segment.endPosition,
    emphasisStartX: 0,
    emphasisEndX: 0,
    labelX: 0,
    emphases: [],
  };
}

function combineChips(first: ClassicReaderChip[], second: ClassicReaderChip[]): ClassicReaderChip[] {
  const byId = new Map(first.map((chip) => [`${chip.kind}:${chip.id}`, chip]));
  for (const chip of second) {
    const key = `${chip.kind}:${chip.id}`;
    if (!byId.has(key)) byId.set(key, chip);
  }
  return [...byId.values()];
}

// ==================== الترتيب اليدوي ====================

/**
 * يرتب الأسطر وفق الترتيب اليدوي المحفوظ.
 *
 * الأسطر المذكورة في الترتيب تأتي أولا بترتيبه، وما لم يذكر يبقى بعدها
 * بترتيب المحرك. الترتيب ينطبق على كل جهة (فوق/تحت) على حدة.
 */
export function manualLineOrderKey(line: Pick<ClassicLine, 'side' | 'narratorIds'>): string {
  const narratorIds = [...new Set(line.narratorIds)].filter(Boolean).sort();
  return narratorIds.length ? `${line.side}:${narratorIds.join('|')}` : '';
}

export function sortLinesByManualOrder(
  lines: ClassicLine[],
  lineOrder?: string[],
  engineLineOrder?: string[],
  engineLineOrderEnabled = false
): ClassicLine[] {
  const localIds = lineOrder ?? [];
  const engineKeys = engineLineOrderEnabled ? (engineLineOrder ?? []) : [];
  if (localIds.length === 0 && engineKeys.length === 0) return lines;

  const localRank = new Map(localIds.map((id, index) => [id, index]));
  const localListed = new Set(localIds);
  const engineRank = new Map(engineKeys.map((key, index) => [key, index]));
  const withIndex = lines.map((line, index) => ({ line, index }));

  withIndex.sort((first, second) => {
    const firstLocal = localIds.length ? rankOf(localRank, localListed, first.line) : undefined;
    const secondLocal = localIds.length ? rankOf(localRank, localListed, second.line) : undefined;
    if (firstLocal !== undefined && secondLocal !== undefined && firstLocal !== secondLocal) {
      return firstLocal - secondLocal;
    }

    const firstKey = manualLineOrderKey(first.line);
    const secondKey = manualLineOrderKey(second.line);
    const firstGlobal = firstKey && engineRank.has(firstKey) ? engineRank.get(firstKey)! : engineKeys.length;
    const secondGlobal = secondKey && engineRank.has(secondKey) ? engineRank.get(secondKey)! : engineKeys.length;
    if (firstGlobal !== secondGlobal) return firstGlobal - secondGlobal;
    return first.index - second.index;
  });

  return withIndex.map((item) => item.line);
}

function rankOf(
  rank: Map<string, number>,
  listed: Set<string>,
  line: ClassicLine
): number {
  if (rank.has(line.id)) return rank.get(line.id) as number;
  for (const merged of line.mergedFrom ?? []) {
    if (rank.has(merged)) return rank.get(merged) as number;
  }
  // غير المذكور يأتي بعد كل المذكورين، بترتيب المحرك بينهم.
  return listed.size;
}

/**
 * ينقل سطرا إلى موضع جديد في قائمة الترتيب بإزاحة المتأثرين.
 *
 * @param lineIds قائمة معرّفات الأسطر الحالية بترتيبها
 * @param lineId السطر المنقول
 * @param targetIndex الموضع الجديد (1-based كما يراه المحرر)
 */
export function moveLineToIndex(lineIds: string[], lineId: string, targetIndex: number): string[] {
  const without = lineIds.filter((id) => id !== lineId);
  if (!lineIds.includes(lineId)) return [...lineIds];

  const clamped = Math.max(1, Math.min(Math.round(targetIndex), without.length + 1));
  return [...without.slice(0, clamped - 1), lineId, ...without.slice(clamped - 1)];
}

/** ينقل سطرا خطوة واحدة في الترتيب (delta = ١ لأسفل، -١ لأعلى). */
export function shiftLineInOrder(lineIds: string[], lineId: string, delta: number): string[] {
  const index = lineIds.indexOf(lineId);
  if (index === -1) return [...lineIds];
  return moveLineToIndex(lineIds, lineId, index + 1 + delta);
}

/** يبني قائمة ترتيب كاملة من أسطر المحرك، أساس الترتيب اليدوي الأول. */
export function orderSnapshotOf(lines: ClassicLine[]): string[] {
  return lines.map((line) => line.id);
}

/**
 * يدمج ترتيبا يدويا محفوظا بأسطر المحرك الحالية.
 *
 * الأسطر المذكورة تبقى بترتيبها، وما استجد من المحرك يُلحق في آخرها، وما
 * حُذف من العرض يُسقط. بهذا لا يضيع ترتيب صف عند تغيّر معرّفات الأسطر.
 */
export function coalesceLineOrder(saved: string[] | undefined, engine: string[]): string[] {
  if (!saved || saved.length === 0) return [...engine];
  const engineSet = new Set(engine);
  const listed = saved.filter((id) => engineSet.has(id));
  const listedSet = new Set(listed);
  return [...listed, ...engine.filter((id) => !listedSet.has(id))];
}
