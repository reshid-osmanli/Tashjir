import { describe, expect, it } from 'vitest';
import { buildEngineOrderTrace } from '@/lib/tashjeer/order-trace';
import { DEFAULT_ENGINE_SETTINGS } from '@/lib/tashjeer/engine-settings';
import { buildReadingPlan } from '@/lib/tashjeer/reading-plan';
import { createDefaultStrengthDegrees } from '@/lib/tashjeer/strength-degrees';
import type { ClassicLine } from '@/lib/tashjeer/classic-tashjeer';
import type { Variant } from '@/types/tashjeer';

function line(
  id: string,
  patch: Partial<ClassicLine> = {}
): ClassicLine {
  return {
    id,
    source: 'ALTERNATIVE',
    variantId: `variant-${id}`,
    alternativeId: `alternative-${id}`,
    category: 'FARSH',
    categoryLabel: 'الفرش',
    side: 'BOTTOM',
    narratorIds: ['narrator-qalun'],
    symbols: ['ب'],
    primarySymbol: 'ب',
    primaryNarratorName: 'قالون',
    readerNames: ['قالون'],
    readers: [],
    label: 'ب',
    symbolDisplay: 'SYMBOLS',
    readingText: '',
    readingLabel: '',
    ruleLabel: 'حكم',
    entries: [],
    startPosition: 1,
    endPosition: 1,
    lane: 0,
    groupIndex: 0,
    indexInGroup: 0,
    isGroupLeader: true,
    segmentIndex: 0,
    rowY: 100,
    spanStartX: 0,
    spanEndX: 100,
    guideStartX: 0,
    guideEndX: 100,
    marks: [],
    ...patch,
  } as ClassicLine;
}

function trace(
  lines: ClassicLine[],
  options: {
    composition?: 'COMBINED' | 'PER_VARIANT';
    savedLineOrder?: string[];
    variants?: Variant[];
  } = {}
) {
  return buildEngineOrderTrace({
    lines,
    variants: options.variants ?? [],
    engine: {
      ...DEFAULT_ENGINE_SETTINGS,
      lineComposition: options.composition ?? 'COMBINED',
    },
    readingPlan: buildReadingPlan(4),
    strengthDegrees: createDefaultStrengthDegrees(),
    savedLineOrder: options.savedLineOrder,
  });
}

describe('تفسير ترتيب الأسطر المتجاورة', () => {
  it('يشرح تقديم مجموعة القارئ في نمط السطر المركّب', () => {
    const first = line('first', {
      groupIndex: 0,
      indexInGroup: 0,
      narratorIds: ['narrator-qalun'],
      primaryNarratorName: 'قالون',
    });
    const second = line('second', {
      groupIndex: 1,
      indexInGroup: 0,
      narratorIds: ['narrator-warsh'],
      primaryNarratorName: 'ورش',
    });

    const pairs = trace([first, second]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].steps[0]).toMatchObject({
      id: 'reading-unit-order',
      tone: 'blue',
      decisive: true,
    });
    expect(pairs[0].steps[0].detail).toContain('المجموعة 1');
    expect(pairs[0].steps[1].detail).toContain('ترتيب الطيبة');
  });

  it('يشرح ترتيب المواضع وخطة المرور في نمط كل وجه مستقل', () => {
    const first = line('early', {
      groupIndex: 0,
      startPosition: 1,
      endPosition: 1,
    });
    const second = line('late', {
      groupIndex: 1,
      startPosition: 4,
      endPosition: 4,
    });

    const pairs = trace([first, second], { composition: 'PER_VARIANT' });
    expect(pairs[0].steps[0]).toMatchObject({
      id: 'locus-traversal',
      tone: 'blue',
      decisive: true,
    });
    expect(pairs[0].steps[0].detail).toContain('مرساة المرور');
  });

  it('يقدّم الترتيب اليدوي المحفوظ على تفسير قواعد المحرك', () => {
    const first = line('first');
    const second = line('second');
    const pairs = trace([first, second], { savedLineOrder: ['first', 'second'] });

    expect(pairs[0].steps[0]).toMatchObject({
      id: 'saved-order',
      tone: 'violet',
      decisive: true,
    });
  });

  it('يفصل ترتيب التراكيب داخل المجموعة نفسها', () => {
    const first = line('first', { groupIndex: 0, indexInGroup: 0 });
    const second = line('second', { groupIndex: 0, indexInGroup: 1 });
    const pairs = trace([first, second]);

    expect(pairs[0].steps[0]).toMatchObject({
      id: 'choice-rank',
      tone: 'emerald',
      decisive: true,
    });
  });

  it('يعيد مقارنة كل سطر مع السطر الذي يليه دون فقد الرتب', () => {
    const pairs = trace([line('a'), line('b'), line('c')]);
    expect(pairs.map((pair) => [pair.previousRank, pair.nextRank])).toEqual([[1, 2], [2, 3]]);
  });
});
