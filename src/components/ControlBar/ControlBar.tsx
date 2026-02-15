import './ControlBar.css';

interface ControlBarProps {
    maxCount: number;
    onMaxCountChange: (value: number) => void;
    nodeCount: number;
    onReset: () => void;
    isAutoExpanding: boolean;
    onToggleAutoExpand: () => void;
}

export function ControlBar({
    maxCount,
    onMaxCountChange,
    nodeCount,
    onReset,
    isAutoExpanding,
    onToggleAutoExpand,
}: ControlBarProps) {
    return (
        <div className="control-bar">
            <div className="control-group">
                <label className="control-label">
                    展開数: <span className="control-value">{maxCount}</span>
                </label>
                <input
                    type="range"
                    className="control-slider"
                    min={3}
                    max={10}
                    value={maxCount}
                    onChange={(e) => onMaxCountChange(Number(e.target.value))}
                />
            </div>

            <div className="control-info">
                <span className="node-count">
                    ノード数: <strong>{nodeCount}</strong>
                </span>
            </div>

            <button
                className={`auto-expand-button ${isAutoExpanding ? 'active' : ''}`}
                onClick={onToggleAutoExpand}
                title="自動で未探索ノードを開き続けます（開始時点から+100ノードで一時停止）"
            >
                {isAutoExpanding ? '⏸️ オート停止' : '▶️ オート展開'}
            </button>

            <button className="reset-button" onClick={onReset}>
                🔄 リセット
            </button>
        </div>
    );
}
