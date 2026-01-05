import './ControlBar.css';

interface ControlBarProps {
    maxCount: number;
    onMaxCountChange: (value: number) => void;
    nodeCount: number;
    onReset: () => void;
}

export function ControlBar({
    maxCount,
    onMaxCountChange,
    nodeCount,
    onReset,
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
                    ノード: <strong>{nodeCount}</strong>
                </span>
            </div>

            <button className="reset-button" onClick={onReset}>
                🔄 リセット
            </button>
        </div>
    );
}
