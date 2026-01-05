import { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import { useForceGraph } from '../../hooks/useForceGraph';
import { fetchSummary } from '../../utils/wikipedia';
import type { GraphNode, WikipediaSummaryResponse } from '../../types';
import './ForceGraph.css';

interface ForceGraphProps {
    onNodeClick: (node: GraphNode) => void;
    onPinToggle: (nodeId: string) => boolean;
    maxCount: number;
}

// 外部からグラフ操作するためのref型
export type ForceGraphHandle = {
    addNodes: (parentId: string | null, keywords: string[]) => void;
    resetGraph: () => void;
    togglePin: (nodeId: string) => boolean;
    getNodes: () => GraphNode[];
};

export const ForceGraphWithRef = forwardRef<ForceGraphHandle, ForceGraphProps>(
    function ForceGraphWithRef(props, ref) {
        const containerRef = useRef<HTMLDivElement>(null);
        const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
        const [tooltip, setTooltip] = useState<{
            x: number;
            y: number;
            title: string;
            summary: WikipediaSummaryResponse | null;
            loading: boolean;
        } | null>(null);

        useEffect(() => {
            if (!containerRef.current) return;
            const observer = new ResizeObserver((entries) => {
                const { width, height } = entries[0].contentRect;
                setDimensions({ width, height });
            });
            observer.observe(containerRef.current);
            return () => observer.disconnect();
        }, []);

        const handleNodeRightClick = useCallback(
            (node: GraphNode) => {
                props.onPinToggle(node.id);
            },
            [props.onPinToggle]
        );

        const { svgRef, addNodes, resetGraph, togglePin, getNodes } = useForceGraph({
            width: dimensions.width,
            height: dimensions.height,
            onNodeClick: props.onNodeClick,
            onNodeRightClick: handleNodeRightClick,
        });

        useImperativeHandle(ref, () => ({
            addNodes,
            resetGraph,
            togglePin,
            getNodes,
        }));

        // ツールチップのホバー処理
        useEffect(() => {
            if (!svgRef.current) return;
            const svg = svgRef.current;

            const handleMouseOver = async (event: MouseEvent) => {
                const target = event.target as SVGElement;
                const nodeGroup = target.closest('.graph-node') as SVGGElement | null;
                if (!nodeGroup) return;

                const nodeData = (nodeGroup as unknown as { __data__: GraphNode }).__data__;
                if (!nodeData) return;

                setTooltip({
                    x: event.clientX,
                    y: event.clientY,
                    title: nodeData.id,
                    summary: null,
                    loading: true,
                });

                const summary = await fetchSummary(nodeData.id);
                setTooltip((prev) =>
                    prev && prev.title === nodeData.id
                        ? { ...prev, summary, loading: false }
                        : prev
                );
            };

            const handleMouseOut = (event: MouseEvent) => {
                const target = event.target as SVGElement;
                if (target.closest('.graph-node')) {
                    setTooltip(null);
                }
            };

            const handleMouseMove = (event: MouseEvent) => {
                setTooltip((prev) =>
                    prev ? { ...prev, x: event.clientX, y: event.clientY } : null
                );
            };

            svg.addEventListener('mouseover', handleMouseOver);
            svg.addEventListener('mouseout', handleMouseOut);
            svg.addEventListener('mousemove', handleMouseMove);

            return () => {
                svg.removeEventListener('mouseover', handleMouseOver);
                svg.removeEventListener('mouseout', handleMouseOut);
                svg.removeEventListener('mousemove', handleMouseMove);
            };
        }, [svgRef]);

        return (
            <div className="force-graph" ref={containerRef}>
                <svg
                    ref={svgRef}
                    width={dimensions.width}
                    height={dimensions.height}
                />
                {tooltip && (
                    <div
                        className="node-tooltip"
                        style={{
                            left: tooltip.x + 16,
                            top: tooltip.y + 16,
                        }}
                    >
                        <h4 className="tooltip-title">{tooltip.title}</h4>
                        {tooltip.loading ? (
                            <p className="tooltip-loading">読み込み中...</p>
                        ) : tooltip.summary ? (
                            <p className="tooltip-extract">
                                {tooltip.summary.extract.slice(0, 120)}
                                {tooltip.summary.extract.length > 120 ? '...' : ''}
                            </p>
                        ) : (
                            <p className="tooltip-extract">概要を取得できませんでした</p>
                        )}
                    </div>
                )}
            </div>
        );
    }
);
