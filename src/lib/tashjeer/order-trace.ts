import type { ClassicLine, ClassicLineEntry } from './classic-tashjeer';
import type { TashjeerEngineSettings } from './engine-settings';
import type { ReadingPlan } from './reading-plan';
import type { Variant } from '@/types/tashjeer';
import type { TransmissionCatalog } from '@/lib/transmissions/catalog';
import type { StrengthDegreeCatalog } from './strength-degrees';
import { manualLineOrderKey } from './manual-links';
import { variantTraversalAnchor } from './reading-plan';
import { strengthRankForNarrator, leadNarratorOrder } from './ordering';
import { narratorTayyibahOrder } from './symbols';

export type OrderTraceTone = 'violet' | 'blue' | 'emerald' | 'amber' | 'slate';

export interface OrderTraceStep {
  id: string;
  title: string;
  detail: string;
  tone: OrderTraceTone;
  decisive: boolean;
}

export interface EngineOrderPair {
  previous: ClassicLine;
  next: ClassicLine;
  previousRank: number;
  nextRank: number;
  steps: OrderTraceStep[];
}

export interface EngineOrderTraceInput {
  lines: ClassicLine[];
  variants: Variant[];
  engine: TashjeerEngineSettings;
  readingPlan: ReadingPlan;
  catalog?: TransmissionCatalog;
  strengthDegrees: StrengthDegreeCatalog;
  savedLineOrder?: string[];
}

/**
 * يشرح مفتاح الترتيب الفعلي الذي سبق به المحرك السطر الأول على الثاني.
 * يبدأ بالترتيب اليدوي المحفوظ، ثم القاعدة اليدوية العامة، ثم مفاتيح
 * groupIndex/indexInGroup التي خرجت من مولّد الأسطر نفسه.
 */
export function buildEngineOrderTrace(input: EngineOrderTraceInput): EngineOrderPair[] {
  const pairs: EngineOrderPair[] = [];
  for (let index = 0; index < input.lines.length - 1; index += 1) {
    const previous = input.lines[index];
    const next = input.lines[index + 1];
    pairs.push({
      previous,
      next,
      previousRank: index + 1,
      nextRank: index + 2,
      steps: explainPair(previous, next, input),
    });
  }
  return pairs;
}

function explainPair(
  previous: ClassicLine,
  next: ClassicLine,
  input: EngineOrderTraceInput
): OrderTraceStep[] {
  const localPrevious = savedRank(previous, input.savedLineOrder ?? []);
  const localNext = savedRank(next, input.savedLineOrder ?? []);
  if (localPrevious !== localNext && (input.savedLineOrder?.length ?? 0) > 0) {
    return [{
      id: 'saved-order',
      title: 'ترتيب يدوي محفوظ في الآية',
      detail: `المحرر ثبّت رتبة «${lineName(previous)}» في الموضع ${localPrevious + 1}، ورتبة «${lineName(next)}» في الموضع ${localNext + 1}. هذا الترتيب يتقدم على اقتراح المحرك.`,
      tone: 'violet',
      decisive: true,
    }];
  }

  const globalKeys = input.engine.manualLineOrderEnabled ? input.engine.manualLineOrder ?? [] : [];
  const previousKey = manualLineOrderKey(previous);
  const nextKey = manualLineOrderKey(next);
  const globalPrevious = previousKey ? rankIn(globalKeys, previousKey) : globalKeys.length;
  const globalNext = nextKey ? rankIn(globalKeys, nextKey) : globalKeys.length;
  if (globalPrevious !== globalNext && globalKeys.length > 0) {
    return [{
      id: 'global-manual-order',
      title: 'قاعدة ترتيب عامة مفعّلة',
      detail: `مفتاح «${lineName(previous)}» ترتيبه ${globalPrevious + 1}، ومفتاح «${lineName(next)}» ترتيبه ${globalNext + 1} في إعداد المحرك العام.`,
      tone: 'violet',
      decisive: true,
    }];
  }

  if (input.engine.lineComposition === 'COMBINED' && previous.groupIndex !== next.groupIndex) {
    const previousLead = leadReader(previous, input.catalog);
    const nextLead = leadReader(next, input.catalog);
    return [{
      id: 'reading-unit-order',
      title: 'ترتيب وحدة القراءة الرائدة',
      detail: `المحرك وضع «${previousLead.name}» في المجموعة ${previous.groupIndex + 1}، و«${nextLead.name}» في المجموعة ${next.groupIndex + 1}. مجموعة القراءة الأسبق في ترتيب الطيبة تُعرض قبل المجموعة التالية.`,
      tone: 'blue',
      decisive: true,
    }, {
      id: 'reading-unit-order-values',
      title: 'القيم التي اعتمدها المحرك',
      detail: `ترتيب الطيبة للرائد: ${previousLead.order} مقابل ${nextLead.order}. عدد الرواة في السطرين: ${previous.narratorIds.length} مقابل ${next.narratorIds.length}.`,
      tone: 'slate',
      decisive: false,
    }];
  }

  if (input.engine.lineComposition === 'PER_VARIANT' && previous.groupIndex !== next.groupIndex) {
    const previousAnchor = traversalAnchor(previous, input);
    const nextAnchor = traversalAnchor(next, input);
    const previousRank = readingPositionRank(previousAnchor, input.readingPlan.positions);
    const nextRank = readingPositionRank(nextAnchor, input.readingPlan.positions);
    const previousExplicit = firstExplicitRank(previous);
    const nextExplicit = firstExplicitRank(next);
    const details = previousExplicit !== null || nextExplicit !== null
      ? `الرتبة الصريحة: ${previousExplicit ?? 'غير مثبتة'} مقابل ${nextExplicit ?? 'غير مثبتة'}.`
      : `مرساة المرور: الكلمة ${previousAnchor} (رتبتها ${previousRank ?? 'غير موجودة في الخطة'}) مقابل الكلمة ${nextAnchor} (رتبتها ${nextRank ?? 'غير موجودة في الخطة'}) في خطة القراءة من ${input.readingPlan.traversal === 'END_TO_START' ? 'آخر الآية إلى أولها' : 'أول الآية إلى آخرها'}.`;
    return [{
      id: 'locus-traversal',
      title: 'ترتيب مواضع الاختلاف',
      detail: `مجموعة الموضع للسطر الأول ${previous.groupIndex + 1}، وللثاني ${next.groupIndex + 1}. ${details}`,
      tone: 'blue',
      decisive: true,
    }];
  }

  if (previous.groupIndex === next.groupIndex && previous.indexInGroup !== next.indexInGroup) {
    const modeLabel = input.engine.lineComposition === 'COMBINED'
      ? 'ترتيب تراكيب القراءة داخل وحدة القارئ'
      : 'ترتيب الأوجه داخل موضع الاختلاف';
    const differing = firstDifferingEntry(previous.entries, next.entries);
    const details = differing
      ? describeDifferingChoices(differing[0], differing[1], previous, input)
      : 'لم يظهر اختلاف في قائمة الأوجه؛ احتُفظ بالرتبة الداخلية التي أنتجها المحرك.';
    return [{
      id: 'choice-rank',
      title: modeLabel,
      detail: `رتبة السطر الأول داخل المجموعة ${previous.indexInGroup + 1}، ورتبة السطر الثاني ${next.indexInGroup + 1}. ${details}`,
      tone: 'emerald',
      decisive: true,
    }];
  }

  if (previous.side !== next.side) {
    return [{
      id: 'drawing-side',
      title: 'جهة رسم السطر',
      detail: `السطر الأول من جهة ${previous.side === 'TOP' ? 'الأعلى' : 'الأسفل'}، والثاني من جهة ${next.side === 'TOP' ? 'الأعلى' : 'الأسفل'}. جهة الرسم تحدد موضعه حول نص الآية، ولا تغيّر بيانات الوجه.`,
      tone: 'amber',
      decisive: true,
    }];
  }

  return [{
    id: 'stable-tie-break',
    title: 'فاصل حتمي عند التعادل',
    detail: `تعادلت المجموعة والرتبة الداخلية (${previous.groupIndex + 1}/${previous.indexInGroup + 1}). حافظ المحرك على ترتيب ثابت بالمعرّف: «${previous.id}» قبل «${next.id}».`,
    tone: 'slate',
    decisive: true,
  }];
}

function savedRank(line: ClassicLine, order: string[]): number {
  const own = order.indexOf(line.id);
  if (own >= 0) return own;
  for (const id of line.mergedFrom ?? []) {
    const index = order.indexOf(id);
    if (index >= 0) return index;
  }
  return order.length;
}

function rankIn(order: string[], key: string): number {
  const index = order.indexOf(key);
  return index >= 0 ? index : order.length;
}

function lineName(line: ClassicLine): string {
  return line.primaryNarratorName || line.label || line.id;
}

function leadReader(line: ClassicLine, catalog?: TransmissionCatalog): { name: string; order: number } {
  const chip = line.readers[0];
  const id = chip?.narratorIds[0] ?? [...line.narratorIds].sort(
    (first, second) => narratorTayyibahOrder(first, catalog) - narratorTayyibahOrder(second, catalog)
  )[0];
  let order = id ? narratorTayyibahOrder(id, catalog) : 999;

  // إذا كان الرائد طريقا بعينه، يحاكي هذا الكسر ترتيب الطرق الذي يستعمله
  // Combination Engine داخل الراوي نفسه، لا ترتيب الراوي المجرد فقط.
  if (id && chip?.kind === 'PATH' && catalog) {
    const paths = catalog.paths
      .filter((path) => path.narratorId === id)
      .sort((first, second) => first.order - second.order);
    const index = paths.findIndex((path) => path.id === chip.id);
    order += (index < 0 ? 0.5 : (index + 1) / (paths.length + 1)) * 0.9;
  }

  return {
    name: chip?.name ?? line.primaryNarratorName ?? line.label,
    order: Number(order.toFixed(2)),
  };
}

function traversalAnchor(line: ClassicLine, input: EngineOrderTraceInput): number {
  const entry = line.entries[0];
  if (!entry) return line.endPosition;
  const variant = input.variants.find((item) => item.id === entry.variantId);
  if (!variant) return input.readingPlan.traversal === 'END_TO_START' ? entry.endPosition : entry.startPosition;
  return variantTraversalAnchor(variant.startPosition, variant.endPosition, input.readingPlan.traversal);
}

function readingPositionRank(anchor: number, positions: number[]): number | null {
  const rank = positions.indexOf(anchor);
  return rank >= 0 ? rank + 1 : null;
}

function firstExplicitRank(line: ClassicLine): number | null {
  const ranks = line.entries
    .map((entry) => entry.orderRank)
    .filter((rank): rank is number => typeof rank === 'number');
  return ranks.length ? Math.min(...ranks) : null;
}

function firstDifferingEntry(
  first: ClassicLineEntry[],
  second: ClassicLineEntry[]
): [ClassicLineEntry, ClassicLineEntry] | null {
  const length = Math.min(first.length, second.length);
  for (let index = 0; index < length; index += 1) {
    const a = first[index];
    const b = second[index];
    if (a.variantId !== b.variantId || a.alternativeId !== b.alternativeId) return [a, b];
  }
  return null;
}

function describeDifferingChoices(
  first: ClassicLineEntry,
  second: ClassicLineEntry,
  firstLine: ClassicLine,
  input: EngineOrderTraceInput
): string {
  const firstVariant = input.variants.find((item) => item.id === first.variantId);
  const secondVariant = input.variants.find((item) => item.id === second.variantId);
  const firstAlternative = firstVariant?.alternatives.find((item) => item.id === first.alternativeId);
  const secondAlternative = secondVariant?.alternatives.find((item) => item.id === second.alternativeId);
  const firstName = choiceName(first, firstVariant, firstAlternative);
  const secondName = choiceName(second, secondVariant, secondAlternative);
  const sameVariant = first.variantId === second.variantId;

  if (sameVariant && firstAlternative && secondAlternative && firstVariant) {
    const explicitOrder = firstVariant.alternativeOrder ?? [];
    const firstIndex = explicitOrder.indexOf(firstAlternative.id);
    const secondIndex = explicitOrder.indexOf(secondAlternative.id);
    if (firstIndex >= 0 || secondIndex >= 0) {
      return `الاختلاف الحاسم: «${firstName}» مقابل «${secondName}». ترتيب الأوجه الصريح في هذا الموضع: ${firstIndex >= 0 ? firstIndex + 1 : 'غير مثبت'} مقابل ${secondIndex >= 0 ? secondIndex + 1 : 'غير مثبت'}.`;
    }
    if (input.engine.alternativeOrder === 'STRENGTH') {
      const narratorId = firstLine.narratorIds[0];
      const firstRank = strengthRankForNarrator(firstAlternative, narratorId, input.strengthDegrees, input.catalog);
      const secondRank = strengthRankForNarrator(secondAlternative, narratorId, input.strengthDegrees, input.catalog);
      return `الاختلاف الحاسم: «${firstName}» (درجة ${firstRank}) مقابل «${secondName}» (درجة ${secondRank}) عند وحدة القراءة الرائدة؛ الأصغر رتبةً يُقدَّم.`;
    }
    const firstOrder = leadNarratorOrder(firstAlternative, input.catalog);
    const secondOrder = leadNarratorOrder(secondAlternative, input.catalog);
    return `الاختلاف الحاسم: «${firstName}» (ترتيب الطيبة ${firstOrder}) مقابل «${secondName}» (ترتيب الطيبة ${secondOrder}).`;
  }

  return `أول اختلاف في اختيارات السطرين: «${firstName}» مقابل «${secondName}». تُعرض بقية أحكام كل تركيب معه في السطر نفسه.`;
}

function choiceName(
  entry: ClassicLineEntry,
  variant?: Variant,
  alternative?: Variant['alternatives'][number]
): string {
  if (variant && alternative) {
    return `${variant.title} — ${alternative.ruleLabel?.trim() || alternative.label || alternative.text}`;
  }
  return entry.ruleLabel || entry.categoryLabel || entry.variantId;
}
