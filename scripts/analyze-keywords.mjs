/**
 * 新アルゴリズムの検証スクリプト（v2 - 修正版）
 */

// --- parseLinks.ts のロジック（修正版） ---
const IGNORED_SECTIONS = new Set([
    '脚注', '注釈', '出典', '参考文献', '関連項目',
    '外部リンク', '参照', '参考資料', '書誌情報',
    'References', 'External links', 'See also', 'Notes',
]);

const EXCLUDED_NS = [
    'Wikipedia:', 'Template:', 'Help:', 'Special:',
    'Category:', 'File:', 'Portal:', 'Talk:',
    '%E3%83%95%E3%82%A1%E3%82%A4%E3%83%AB:',
    '%E3%82%AB%E3%83%86%E3%82%B4%E3%83%AA:',
    '%E7%89%B9%E5%88%A5:',
];

function extractLinks(html) {
    const links = [];
    const seen = new Set();

    // 見出しの検出: <h2 id="語義"><span id="..."></span>語義</h2>
    const headingRegex = /<h([2-6])\s+id="([^"]*)"[^>]*>(?:<span[^>]*><\/span>)?([^<]*)<\/h\1>/gi;
    const sectionBoundaries = [];
    let m;
    while ((m = headingRegex.exec(html)) !== null) {
        const name = m[3].trim();
        if (name) {
            sectionBoundaries.push({
                name,
                startPos: m.index,
                isIgnored: IGNORED_SECTIONS.has(name),
            });
        }
    }

    // リンクの検出
    const linkRegex = /<a\s+href="\/wiki\/([^"#]+)"[^>]*?title="([^"]*)"[^>]*>/gi;
    const secCounters = new Map();

    while ((m = linkRegex.exec(html)) !== null) {
        const hrefPath = m[1];
        const title = m[2];
        const pos = m.index;

        if (EXCLUDED_NS.some(p => hrefPath.startsWith(p))) continue;
        let decoded;
        try { decoded = decodeURIComponent(hrefPath); } catch { decoded = hrefPath; }
        if (decoded.includes(':') && /^[A-Za-zぁ-ん]+:/.test(decoded)) continue;
        if (!title || title.length <= 1) continue;

        let sectionName = 'リード文', sectionIndex = 0, isLead = true, isIgnored = false;
        for (let i = sectionBoundaries.length - 1; i >= 0; i--) {
            if (pos > sectionBoundaries[i].startPos) {
                sectionName = sectionBoundaries[i].name;
                sectionIndex = i + 1;
                isLead = false;
                isIgnored = sectionBoundaries[i].isIgnored;
                break;
            }
        }
        if (isIgnored) continue;

        const key = `${title}@${sectionIndex}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const cnt = secCounters.get(sectionIndex) || 0;
        secCounters.set(sectionIndex, cnt + 1);

        links.push({ title, sectionName, sectionIndex, positionInSection: cnt, isLead });
    }
    return { links, sectionBoundaries };
}

// --- filterKeywords.ts のロジック ---
const HARD_EXCLUDE = new Set([
    'Wikipedia', 'ウィキペディア', 'ISBN', 'ISSN', 'DOI', 'OCLC',
    '脚注', '参考文献', '関連項目', '外部リンク', '出典',
]);
const DATE_PATTERNS = [
    /^\d{4}年$/, /^\d{4}年代$/, /^\d+月\d+日$/, /^\d+月$/,
    /^\d+世紀$/, /^紀元前/, /^\d+年$/,
];
const GENERIC_WORDS = new Set([
    '日本', 'アメリカ合衆国', '中華人民共和国', 'イギリス',
    'フランス', 'ドイツ', 'ロシア', 'アメリカ', '中国',
    '東京都', '大阪府', '北海道', '東京', '大阪',
    '英語', 'フランス語', 'ドイツ語', '中国語', '日本語',
    '国際連合', '欧州連合', '地球', '太陽', '人類',
]);
const ID_PATTERN = /\(識別子\)$/;

function scoreLinks(links) {
    const occ = new Map();
    for (const l of links) occ.set(l.title, (occ.get(l.title) || 0) + 1);
    const totalSec = Math.max(...links.map(l => l.sectionIndex), 0);
    const best = new Map();

    for (const link of links) {
        const { title } = link;
        if (HARD_EXCLUDE.has(title) || title.length <= 1) continue;
        if (title.includes('(曖昧さ回避)') || ID_PATTERN.test(title)) continue;

        let score = 0;
        if (link.isLead) { score += 100; }
        else { score += Math.round(70 - (link.sectionIndex / Math.max(totalSec, 1)) * 50); }
        score += Math.max(0, 10 - link.positionInSection);
        const o = occ.get(title) || 1;
        if (o > 1) score += Math.min((o - 1) * 15, 30);
        if (title.length >= 5) score += 5;
        if (title.length >= 10) score += 5;
        if (DATE_PATTERNS.some(p => p.test(title))) score -= 50;
        if (GENERIC_WORDS.has(title)) score -= 20;

        const existing = best.get(title);
        if (!existing || score > existing.score) {
            best.set(title, { title, score, sectionName: link.sectionName, isLead: link.isLead });
        }
    }
    return Array.from(best.values()).sort((a, b) => b.score - a.score);
}

// --- 理想キーワード ---
const IDEAL = {
    '人工知能': ['機械学習', 'ディープラーニング', 'ニューラルネットワーク', '自然言語処理', 'コンピュータビジョン', 'エキスパートシステム'],
    'サッカー': ['FIFA', 'サッカーボール', 'フォワード', 'ゴールキーパー', 'FIFAワールドカップ', 'オフサイド'],
    '寿司': ['刺身', '醤油', '米', '海苔', '回転寿司', '酢飯'],
    '東京タワー': ['東京スカイツリー', '芝公園', '電波塔', '展望台', '日本電波塔', 'テレビ放送'],
    '量子力学': ['シュレーディンガー方程式', '波動関数', '量子もつれ', 'ハイゼンベルク', '不確定性原理', 'マックス・プランク'],
    'ビートルズ': ['ジョン・レノン', 'ポール・マッカートニー', 'リバプール', 'ジョージ・ハリスン', 'リンゴ・スター', 'アビイ・ロード'],
    'Python': ['オブジェクト指向', 'インタプリタ', 'Guido van Rossum', '動的型付け', 'スクリプト言語', 'ライブラリ'],
    '第二次世界大戦': ['連合国', '枢軸国', 'ナチス・ドイツ', '真珠湾攻撃', 'ホロコースト', 'ヤルタ会談'],
};

async function main() {
    console.log('🔬 新アルゴリズム（HTML本文解析 v2）の検証\n');

    for (const keyword of Object.keys(IDEAL)) {
        const url = `https://ja.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(keyword)}&prop=text|sections&format=json&redirects=1`;
        const res = await fetch(url);
        const data = await res.json();
        if (!data.parse) { console.log(`❌ ${keyword}: 取得失敗`); continue; }

        const html = data.parse.text?.['*'] || data.parse.text || '';
        const { links, sectionBoundaries } = extractLinks(html);
        const scored = scoreLinks(links);
        const selected = scored.slice(0, 6);
        const ideal = IDEAL[keyword];
        const selectedTitles = selected.map(k => k.title);

        console.log(`${'='.repeat(60)}`);
        console.log(`📌 "${keyword}"`);
        console.log(`   リンク数: ${links.length}  セクション数: ${sectionBoundaries.length}`);
        console.log(`   リード文リンク: ${links.filter(l => l.isLead).slice(0, 10).map(l => l.title).join(', ')}`);
        console.log(`\n   🎯 選択: ${selectedTitles.join(' | ')}`);
        console.log(`   💡 理想: ${ideal.join(' | ')}`);

        const matches = ideal.filter(k => selectedTitles.includes(k));
        const inTop20 = ideal.filter(k => scored.slice(0, 20).some(s => s.title === k));
        const missing = ideal.filter(k => !scored.some(s => s.title === k));

        console.log(`   ✅ 一致: ${matches.length}/6  Top20内: ${inTop20.length}/6`);
        if (missing.length > 0) console.log(`   ❌ 記事に無い: ${missing.join(', ')}`);
        console.log('');
    }
}

main().catch(console.error);
