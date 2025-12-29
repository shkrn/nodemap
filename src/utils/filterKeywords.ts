const STOP_WORDS = new Set([
    '日本', '日本語', 'アメリカ合衆国', '中華人民共和国', 'イギリス',
    '東京都', '大阪府', '北海道',
    '年', '世紀', '月', '日',
    '英語', 'フランス語', 'ドイツ語', '中国語',
    'Wikipedia', 'ウィキペディア',
    '国際連合', '欧州連合',
    '地球', '太陽', '人類',
    '数学', '物理学', '化学',  // too generic for most contexts
    'ISBN', 'ISSN', 'DOI',
    '脚注', '参考文献', '関連項目', '外部リンク',
]);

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
            if (title.includes('(曖昧さ回避)')) return false;
            if (title.match(/^\d{4}年$/)) return false;       // "2024年" etc
            if (title.match(/^\d+月\d+日$/)) return false;    // "1月1日" etc
            if (title.length <= 1) return false;               // single char
            return true;
        })
        .slice(0, maxCount)
        .map((link) => link['*']);
}
