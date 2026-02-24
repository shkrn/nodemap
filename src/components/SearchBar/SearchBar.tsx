import { useState, useRef, useEffect } from 'react';
import './SearchBar.css';

interface SearchBarProps {
    onSearch: (keyword: string) => void;
    suggestions: string[];
    onSuggestionSearch: (query: string) => void;
    onClearSuggestions: () => void;
    loading: boolean;
    theme: 'light' | 'dark';
    onToggleTheme: () => void;
}

export function SearchBar({
    onSearch,
    suggestions,
    onSuggestionSearch,
    onClearSuggestions,
    loading,
    theme,
    onToggleTheme,
}: SearchBarProps) {
    const [query, setQuery] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);

    // 外側クリックでサジェスト閉じる
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (query.trim()) {
            onSearch(query.trim());
            setQuery('');
            setShowSuggestions(false);
            onClearSuggestions();
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setQuery(value);
        onSuggestionSearch(value);
        setShowSuggestions(true);
    };

    const handleSuggestionClick = (suggestion: string) => {
        onSearch(suggestion);
        setQuery('');
        setShowSuggestions(false);
        onClearSuggestions();
    };

    return (
        <header className="search-bar">
            <h1 className="app-title">
                <span className="title-icon">🗺️</span>
                nodemap
            </h1>
            <div className="search-wrapper" ref={wrapperRef}>
                <form onSubmit={handleSubmit} className="search-form">
                    <input
                        ref={inputRef}
                        type="text"
                        className="search-input"
                        placeholder="キーワードを入力してEnter..."
                        value={query}
                        onChange={handleChange}
                        onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                    />
                    <button type="submit" className="search-button" disabled={loading}>
                        {loading ? (
                            <span className="spinner" />
                        ) : (
                            '探索'
                        )}
                    </button>
                    <button
                        type="button"
                        className="theme-button"
                        onClick={onToggleTheme}
                        title="テーマ切り替え"
                    >
                        {theme === 'dark' ? '☀️' : '🌙'}
                    </button>
                </form>
                {showSuggestions && suggestions.length > 0 && (
                    <ul className="suggestions-list">
                        {suggestions.map((s) => (
                            <li
                                key={s}
                                className="suggestion-item"
                                onClick={() => handleSuggestionClick(s)}
                            >
                                {s}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </header>
    );
}
