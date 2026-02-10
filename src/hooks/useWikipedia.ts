import { useState, useCallback, useRef } from 'react';
import { fetchKeywords, searchKeywords } from '../utils/wikipedia';

/**
 * Wikipedia APIとのやり取りを管理するフック
 */
export function useWikipedia() {
    const [loading, setLoading] = useState(false);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const expandKeyword = useCallback(
        async (keyword: string, maxCount: number = 6) => {
            setLoading(true);
            setError(null);

            try {
                const result = await fetchKeywords(keyword, maxCount);
                if (!result) {
                    setError(`「${keyword}」の記事が見つかりませんでした`);
                    return null;
                }
                return result;
            } catch {
                setError('Wikipedia APIとの通信に失敗しました');
                return null;
            } finally {
                setLoading(false);
            }
        },
        []
    );

    const searchSuggestions = useCallback((query: string) => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        if (!query.trim()) {
            setSuggestions([]);
            return;
        }
        debounceTimer.current = setTimeout(async () => {
            const results = await searchKeywords(query);
            setSuggestions(results);
        }, 300);
    }, []);

    const clearSuggestions = useCallback(() => setSuggestions([]), []);
    const clearError = useCallback(() => setError(null), []);

    return {
        loading,
        suggestions,
        error,
        expandKeyword,
        searchSuggestions,
        clearSuggestions,
        clearError,
    };
}
