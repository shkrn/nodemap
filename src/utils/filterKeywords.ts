/**
 * キーワードのスコアリングと選定（v2: セクション位置ベース）
 *
 * Wikipedia記事のHTML本文から抽出したリンク情報を使い、
 * 記事内での実際の出現位置・セクション重要度に基づいてスコアリングする。
 */

import type { ExtractedLink } from './parseLinks';

// --- 完全排除（記事構造・メタ情報のみ） ---
const HARD_EXCLUDE = new Set([
    'Wikipedia', 'ウィキペディア',
    'ISBN', 'ISSN', 'DOI', 'OCLC',
    '脚注', '参考文献', '関連項目', '外部リンク', '出典',
    '特別', 'Help', 'Template',
]);

// --- 日付・数値パターン（ペナルティ: -50） ---
const DATE_PATTERNS = [
    /^\d{4}年$/,           // "2024年"
    /^\d{4}年代$/,         // "2020年代"
    /^\d+月\d+日$/,        // "1月1日"
    /^\d+月$/,             // "3月"
    /^\d+世紀$/,           // "21世紀"
    /^紀元前/,             // "紀元前..."
    /^\d+年$/,             // "100年"
];

// --- 汎用ワード（ペナルティ: -20） ---
const GENERIC_WORDS = new Set([
    '日本', 'アメリカ合衆国', '中華人民共和国', 'イギリス',
    'フランス', 'ドイツ', 'ロシア', 'アメリカ', '中国',
    '東京都', '大阪府', '北海道', '東京', '大阪',
    '英語', 'フランス語', 'ドイツ語', '中国語', '日本語',
    '国際連合', '欧州連合', '地球', '太陽', '人類',
]);

// --- 識別子パターン（排除） ---
const IDENTIFIER_PATTERN = /\(識別子\)$/;

interface ScoredKeyword {
    title: string;
    score: number;
    sectionName: string;
    isLead: boolean;
}

/**
 * セクション位置からベーススコアを計算
 */
function sectionScore(link: ExtractedLink, totalSections: number): number {
    if (link.isLead) return 100;

    // セクション位置に応じてスコアを線形減衰
    const maxBodyScore = 70;
    const minBodyScore = 20;
    const ratio = link.sectionIndex / Math.max(totalSections, 1);
    return Math.round(maxBodyScore - ratio * (maxBodyScore - minBodyScore));
}

/**
 * セクション内での位置ボーナス
 * セクション内で先頭に近いリンクほど高スコア
 */
function positionBonus(positionInSection: number): number {
    const maxBonus = 10;
    return Math.max(0, maxBonus - positionInSection);
}

/**
 * HTML本文から抽出したリンク情報を使ってキーワードを選定する
 */
export function filterKeywords(
    links: ExtractedLink[],
    maxCount: number = 6
): string[] {
    // 重複リンクの出現カウント
    const occurrenceMap = new Map<string, number>();
    for (const link of links) {
        occurrenceMap.set(link.title, (occurrenceMap.get(link.title) || 0) + 1);
    }

    // 各リンクのうち、タイトルごとに最高スコアのものだけ残す
    const bestPerTitle = new Map<string, ScoredKeyword>();
    const totalSections = Math.max(
        ...links.map((l) => l.sectionIndex),
        0
    );

    for (const link of links) {
        const { title } = link;

        // ハード除外
        if (HARD_EXCLUDE.has(title)) continue;
        if (title.length <= 1) continue;
        if (title.includes('(曖昧さ回避)')) continue;
        if (IDENTIFIER_PATTERN.test(title)) continue;

        // --- スコア計算 ---
        let score = 0;

        // ① セクション位置スコア (100〜20)
        score += sectionScore(link, totalSections);

        // ② セクション内位置ボーナス (0〜10)
        score += positionBonus(link.positionInSection);

        // ③ 重複出現ボーナス (+15 per extra occurrence)
        const occurrences = occurrenceMap.get(title) || 1;
        if (occurrences > 1) {
            score += Math.min((occurrences - 1) * 15, 30);
        }

        // ④ キーワード長ボーナス
        if (title.length >= 5) score += 5;
        if (title.length >= 10) score += 5;

        // ⑤ ペナルティ
        if (DATE_PATTERNS.some((p) => p.test(title))) {
            score -= 50;
        }
        if (GENERIC_WORDS.has(title)) {
            score -= 20;
        }

        const existing = bestPerTitle.get(title);
        if (!existing || score > existing.score) {
            bestPerTitle.set(title, {
                title,
                score,
                sectionName: link.sectionName,
                isLead: link.isLead,
            });
        }
    }

    // スコア順にソートして上位N個を返す
    return Array.from(bestPerTitle.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, maxCount)
        .map((k) => k.title);
}

// === 旧API互換: リンク配列からのフォールバック ===
export function filterKeywordsLegacy(
    links: { ns: number; '*': string }[],
    maxCount: number = 6
): string[] {
    const extracted: ExtractedLink[] = links
        .filter((l) => l.ns === 0)
        .map((l, i) => ({
            title: l['*'],
            sectionName: 'unknown',
            sectionIndex: 0,
            positionInSection: i,
            isLead: i < 20,
        }));
    return filterKeywords(extracted, maxCount);
}
