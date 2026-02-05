/**
 * Wikipedia記事のHTMLからリンクを抽出するパーサー
 *
 * action=parse&prop=text で取得したHTMLを解析し、
 * 各リンクの出現位置・セクション情報を返す。
 */

export interface ExtractedLink {
    title: string;
    sectionName: string;
    sectionIndex: number;
    positionInSection: number;
    isLead: boolean;
}

// セクション構造を無視するセクション名
const IGNORED_SECTIONS = new Set([
    '脚注', '注釈', '出典', '参考文献', '関連項目',
    '外部リンク', '参照', '参考資料', '書誌情報',
    'References', 'External links', 'See also', 'Notes',
    'Bibliography', 'Further reading', 'Sources',
]);

// URLデコード済みで除外する名前空間プレフィックス
const EXCLUDED_NS_PREFIXES = [
    'Wikipedia:', 'Template:', 'Help:', 'Special:',
    'Category:', 'File:', 'Portal:', 'Talk:', 'User:', 'Project:',
    // 日本語版の名前空間
    '%E3%83%95%E3%82%A1%E3%82%A4%E3%83%AB:',  // ファイル:
    '%E3%82%AB%E3%83%86%E3%82%B4%E3%83%AA:',  // カテゴリ:
    '%E7%89%B9%E5%88%A5:',                      // 特別:
    '%E5%88%A9%E7%94%A8%E8%80%85:',             // 利用者:
    '%E3%83%8E%E3%83%BC%E3%83%88:',             // ノート:
    '%E3%83%97%E3%83%AD%E3%82%B8%E3%82%A7%E3%82%AF%E3%83%88:', // プロジェクト:
];

/**
 * Wikipedia HTMLからリンクを抽出する
 *
 * 正規表現ベースで軽量にHTMLを解析。
 * ブラウザ環境でもDOMParserなしで動作する。
 */
export function extractLinksFromHtml(
    html: string,
    _sections: { toclevel: number; line: string; index: string }[]
): ExtractedLink[] {
    const links: ExtractedLink[] = [];
    const seen = new Set<string>();

    // セクション境界を特定
    // Wikipedia APIのHTMLでは <h2 id="語義"> や <h3 id="歴史"> のような形式
    const headingRegex = /<h([2-6])\s+id="([^"]*)"[^>]*>(?:<span[^>]*><\/span>)?([^<]*)<\/h\1>/gi;

    interface SectionBoundary {
        name: string;
        startPos: number;
        isIgnored: boolean;
    }

    const sectionBoundaries: SectionBoundary[] = [];
    let match: RegExpExecArray | null;

    while ((match = headingRegex.exec(html)) !== null) {
        const sectionName = match[3].trim();
        if (sectionName) {
            sectionBoundaries.push({
                name: sectionName,
                startPos: match.index,
                isIgnored: IGNORED_SECTIONS.has(sectionName),
            });
        }
    }

    // リンクを抽出: <a href="/wiki/XXX" title="YYY">
    // title属性の有無でパターンを2つ用意
    // クラス属性も取得して、mw-disambig の判定に使う
    const linkRegex = /<a\s+href="\/wiki\/([^"#]+)"[^>]*?title="([^"]*)"([^>]*)>/gi;

    // セクション内の位置カウンタ
    const sectionPositionCounters = new Map<number, number>();

    while ((match = linkRegex.exec(html)) !== null) {
        const hrefPath = match[1];
        const title = match[2];
        const attrs = match[3];
        const pos = match.index;

        // 曖昧さ回避ページへのリンクを除外
        if (attrs.includes('mw-disambig')) continue;

        // テンプレート展開エラー ({{{official_name}}}等) を除外
        if (title.includes('{{{') || title.includes('}}}')) continue;

        // URL encoded paths with namespace colons
        // Decode and check for namespace
        let decodedPath: string;
        try {
            decodedPath = decodeURIComponent(hrefPath);
        } catch {
            decodedPath = hrefPath;
        }

        // --- 強力な名前空間フィルタリング ---
        // WikipediaのリンクURL (例: /wiki/Template‐ノート:XXX や /wiki/Wikipedia:XXX) の形式を弾く
        // 標準記事以外のメタページはすべてコロン(:)を含むか、接尾辞(`‐ノート`)が含まれる
        if (decodedPath.includes(':') || title.includes(':')) continue;
        if (decodedPath.includes('‐ノート') || title.includes('‐ノート')) continue;
        if (EXCLUDED_NS_PREFIXES.some((prefix) => decodedPath.startsWith(prefix))) continue;

        // 空タイトル、1文字のスキップ
        if (!title || title.length <= 1) continue;

        // 現在のセクションを特定
        let sectionName = 'リード文';
        let sectionIndex = 0;
        let isLead = true;
        let isIgnoredSection = false;

        for (let i = sectionBoundaries.length - 1; i >= 0; i--) {
            if (pos > sectionBoundaries[i].startPos) {
                sectionName = sectionBoundaries[i].name;
                sectionIndex = i + 1;
                isLead = false;
                isIgnoredSection = sectionBoundaries[i].isIgnored;
                break;
            }
        }

        // 無視セクションのリンクはスキップ
        if (isIgnoredSection) continue;

        // タイトル × セクション の組み合わせで重複排除
        const key = `${title}@${sectionIndex}`;
        if (seen.has(key)) continue;
        seen.add(key);

        // セクション内位置カウンタ
        const currentCount = sectionPositionCounters.get(sectionIndex) || 0;
        sectionPositionCounters.set(sectionIndex, currentCount + 1);

        links.push({
            title,
            sectionName,
            sectionIndex,
            positionInSection: currentCount,
            isLead,
        });
    }

    return links;
}
