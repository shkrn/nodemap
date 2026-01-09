const STOP_WORDS = new Set([
    // 国名・地域
    '日本', '日本語', 'アメリカ合衆国', '中華人民共和国', 'イギリス',
    '東京都', '大阪府', '北海道', 'アメリカ', '中国',
    // 時間関連
    '年', '世紀',
    '1月', '2月', '3月', '4月', '5月', '6月',
    '7月', '8月', '9月', '10月', '11月', '12月',
    // 言語
    '英語', 'フランス語', 'ドイツ語', '中国語', '日本語',
    // Wikipedia関連
    'Wikipedia', 'ウィキペディア',
    // 組織・大きすぎる概念
    '国際連合', '欧州連合', '地球', '太陽', '人類',
    // 識別子
    'ISBN', 'ISSN', 'DOI',
    // 記事構造
    '脚注', '参考文献', '関連項目', '外部リンク', '出典',
]);

// 汎用的すぎるパターン
const STOP_PATTERNS = [
    /^\d{4}年$/,           // "2024年"
    /^\d{4}年代$/,         // "2020年代"
    /^\d+月\d+日$/,        // "1月1日"
    /^\d+月$/,             // "1月"
    /^\d+世紀$/,           // "21世紀"
    /^紀元前/,             // "紀元前..."
    /\(曖昧さ回避\)/,      // 曖昧さ回避ページ
];

/**
 * Wikipedia記事から抽出したリンクからキーワードを選別する
 * - 通常の記事（ns === 0）のみ
 * - ストップワード除外
 * - 先頭から指定数を取得（記事冒頭ほど関連性が高い）
 */
export function filterKeywords(
    links: { ns: number; '*': string }[],
    maxCount: number = 6
): string[] {
    return links
        .filter((link) => {
            if (link.ns !== 0) return false;
            const title = link['*'];
            if (STOP_WORDS.has(title)) return false;
            if (STOP_PATTERNS.some((pattern) => pattern.test(title))) return false;
            if (title.length <= 1) return false;               // single char
            return true;
        })
        .slice(0, maxCount)
        .map((link) => link['*']);
}
