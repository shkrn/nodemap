import './SidePanel.css';

interface SidePanelProps {
    pinnedKeywords: string[];
    isOpen: boolean;
    onToggle: () => void;
    onRemove: (keyword: string) => void;
    onClear: () => void;
    onKeywordClick: (keyword: string) => void;
}

export function SidePanel({
    pinnedKeywords,
    isOpen,
    onToggle,
    onRemove,
    onClear,
    onKeywordClick,
}: SidePanelProps) {
    return (
        <>
            <button
                className={`side-panel-toggle ${isOpen ? 'open' : ''}`}
                onClick={onToggle}
                title="ピン留めリスト"
            >
                ⭐ <span className="toggle-count">{pinnedKeywords.length}</span>
            </button>

            <aside className={`side-panel ${isOpen ? 'open' : ''}`}>
                <div className="side-panel-header">
                    <h2 className="side-panel-title">📌 ピン留め</h2>
                    {pinnedKeywords.length > 0 && (
                        <button className="clear-button" onClick={onClear}>
                            全て削除
                        </button>
                    )}
                </div>

                {pinnedKeywords.length === 0 ? (
                    <div className="empty-state">
                        <p>ノードを右クリックして<br />ピン留めしましょう</p>
                    </div>
                ) : (
                    <ul className="pinned-list">
                        {pinnedKeywords.map((keyword) => (
                            <li key={keyword} className="pinned-item">
                                <span
                                    className="pinned-keyword"
                                    onClick={() => onKeywordClick(keyword)}
                                    title={`「${keyword}」を展開`}
                                >
                                    {keyword}
                                </span>
                                <button
                                    className="remove-button"
                                    onClick={() => onRemove(keyword)}
                                    title="削除"
                                >
                                    ✕
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </aside>
        </>
    );
}
