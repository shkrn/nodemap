import type { WikipediaSearchResponse, WikipediaSummaryResponse } from '../types';
import { extractLinksFromHtml } from './parseLinks';
import { filterKeywords } from './filterKeywords';

const BASE_URL = 'https://ja.wikipedia.org/w/api.php';
const REST_BASE_URL = 'https://ja.wikipedia.org/api/rest_v1';

const HEADERS = {
    'Api-User-Agent': 'nodemap/1.0 (https://github.com/nodemap)',
};

/**
 * Wikipedia記事のHTML本文からキーワードを抽出する
 *
 * action=parse&prop=text,sections でHTML本文とセクション情報を取得し、
 * リンクの実際の出現位置・セクションに基づいてスコアリングする。
 */
export async function fetchKeywords(
    keyword: string,
    maxCount: number = 6
): Promise<{ keywords: string[]; title: string } | null> {
    const params = new URLSearchParams({
        action: 'parse',
        page: keyword,
        prop: 'text|sections',
        format: 'json',
        origin: '*',
        redirects: '1',
    });

    try {
        const res = await fetch(`${BASE_URL}?${params}`, { headers: HEADERS });
        const data = await res.json();

        if (!data.parse) return null;

        const html: string = data.parse.text?.['*'] || '';
        const sections = data.parse.sections || [];

        // HTMLからリンクをセクション情報付きで抽出
        const extractedLinks = extractLinksFromHtml(html, sections);

        // スコアリングで上位キーワードを選定
        const keywords = filterKeywords(extractedLinks, maxCount);
        return { keywords, title: data.parse.title };
    } catch (error) {
        console.error('Wikipedia API error:', error);
        return null;
    }
}

/**
 * キーワードで検索候補を取得する（オートコンプリート用）
 */
export async function searchKeywords(query: string): Promise<string[]> {
    if (!query.trim()) return [];

    const params = new URLSearchParams({
        action: 'opensearch',
        search: query,
        limit: '8',
        format: 'json',
        origin: '*',
    });

    try {
        const res = await fetch(`${BASE_URL}?${params}`, { headers: HEADERS });
        const data: WikipediaSearchResponse = await res.json();
        return data[1] || [];
    } catch (error) {
        console.error('Wikipedia search error:', error);
        return [];
    }
}

/**
 * Wikipedia記事の概要を取得する（ツールチップ用）
 */
export async function fetchSummary(
    title: string
): Promise<WikipediaSummaryResponse | null> {
    try {
        const res = await fetch(
            `${REST_BASE_URL}/page/summary/${encodeURIComponent(title)}`,
            { headers: HEADERS }
        );
        if (!res.ok) return null;
        return await res.json();
    } catch (error) {
        console.error('Wikipedia summary error:', error);
        return null;
    }
}
