/**
 * キーワードのスコアリングと選定
 *
 * 完全排除ではなく、スコアリングによる優先順位付けで
 * 各キーワードの関連性を判定する。
 *
 * スコア = 位置スコア - ペナルティ + ボーナス
 */

// --- 完全排除（記事構造・メタ情報のみ） ---
const HARD_EXCLUDE = new Set([
    'Wikipedia', 'ウィキペディア',
    'ISBN', 'ISSN', 'DOI',
    '脚注', '参考文献', '関連項目', '外部リンク', '出典',
    '特別', 'Help', 'Template',
]);

// --- 日付・数値パターン（大ペナルティ: -80） ---
const DATE_PATTERNS = [
    /^\d{4}年$/,           // "2024年"
    /^\d{4}年代$/,         // "2020年代"
    /^\d+月\d+日$/,        // "1月1日"
    /^\d+月$/,             // "3月"
    /^\d+世紀$/,           // "21世紀"
    /^紀元前/,             // "紀元前..."
    /^\d+年$/,             // "100年"
];

// --- 汎用ワード（軽ペナルティ: -30） ---
const GENERIC_WORDS = new Set([
    // 国名
    '日本', 'アメリカ合衆国', '中華人民共和国', 'イギリス',
    'フランス', 'ドイツ', 'ロシア', 'アメリカ', '中国',
    // 地域
    '東京都', '大阪府', '北海道', '東京', '大阪',
    // 言語
    '英語', 'フランス語', 'ドイツ語', '中国語', '日本語',
    // 大きすぎる概念
    '国際連合', '欧州連合', '地球', '太陽', '人類',
]);

interface ScoredKeyword {
    title: string;
    score: number;
}

/**
 * Wikipedia記事のリンク一覧からスコアリングしてキーワードを選定する
 */
export function filterKeywords(
    links: { ns: number; '*': string }[],
    maxCount: number = 6
): string[] {
    const scored: ScoredKeyword[] = [];
    const totalLinks = links.length;

    for (let i = 0; i < totalLinks; i++) {
        const link = links[i];

        // 名前空間フィルタ（通常の記事のみ）
        if (link.ns !== 0) continue;

        const title = link['*'];

        // ハード除外（記事構造・メタ情報のみ）
        if (HARD_EXCLUDE.has(title)) continue;
        if (title.length <= 1) continue;
        if (title.includes('(曖昧さ回避)')) continue;

        // --- スコア計算 ---
        // 位置スコア: 先頭100点 → 末尾1点（線形）
        const positionScore = Math.max(1, 100 - Math.floor((i / totalLinks) * 100));

        // ペナルティ
        let penalty = 0;

        // 日付パターン: -80
        if (DATE_PATTERNS.some((p) => p.test(title))) {
            penalty += 80;
        }

        // 汎用ワード: -30
        if (GENERIC_WORDS.has(title)) {
            penalty += 30;
        }

        // ボーナス
        let bonus = 0;

        // 長いキーワード（具体的な概念）は軽いボーナス
        if (title.length >= 5) {
            bonus += 5;
        }
        if (title.length >= 10) {
            bonus += 5;
        }

        const finalScore = positionScore - penalty + bonus;
        scored.push({ title, score: finalScore });
    }

    // スコア順にソートして上位N個を返す
    return scored
        .sort((a, b) => b.score - a.score)
        .slice(0, maxCount)
        .map((k) => k.title);
}
