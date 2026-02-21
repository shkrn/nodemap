import { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import { select as d3Select } from 'd3';
import { useForceGraph } from '../../hooks/useForceGraph';
import { fetchSummary } from '../../utils/wikipedia';
import type { GraphNode, WikipediaSummaryResponse } from '../../types';
import './ForceGraph.css';

interface ForceGraphProps {
    onNodeClick: (node: GraphNode) => void;
    onPinToggle: (nodeId: string) => boolean;
    maxCount: number;
    currentNodeId: string | null;
    onLocateCurrentNode: () => void;
}

// 外部からグラフ操作するためのref型
export interface ForceGraphHandle {
    addNodes: (parentId: string | null, keywords: string[]) => void;
    resetGraph: () => void;
    togglePin: (id: string) => boolean;
    getNodes: () => GraphNode[];
    updateNode: (id: string, updates: Partial<GraphNode>) => boolean;
    centerAt: (x: number, y: number) => void;
}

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
                const isPinned = props.onPinToggle(node.id);
                if (isPinned !== undefined) {
                    node.pinned = isPinned;
                }
            },
            [props.onPinToggle]
        );

        const handleNodeDoubleClick = useCallback((node: GraphNode) => {
            window.open(
                `https://ja.wikipedia.org/wiki/${encodeURIComponent(node.id)}`,
                '_blank',
                'noopener,noreferrer'
            );
        }, []);

        const { svgRef, addNodes, resetGraph, togglePin, getNodes, updateNode, centerAt } = useForceGraph({
            width: dimensions.width,
            height: dimensions.height,
            onNodeClick: props.onNodeClick,
            onNodeRightClick: handleNodeRightClick,
            onNodeDoubleClick: handleNodeDoubleClick,
        });

        useImperativeHandle(ref, () => ({
            addNodes,
            resetGraph,
            togglePin,
            getNodes,
            updateNode,
            centerAt,
        }));

        // currentNodeId が変わったら .node-active クラスを更新
        useEffect(() => {
            if (!svgRef.current) return;
            const svg = d3Select(svgRef.current);
            // 全ノードから .node-active を外す
            svg.selectAll('.graph-node').classed('node-active', false);
            // 該当ノードに .node-active を付与
            if (props.currentNodeId) {
                svg.selectAll<SVGGElement, GraphNode>('.graph-node')
                    .filter((d) => d.id === props.currentNodeId)
                    .classed('node-active', true);
            }
        }, [props.currentNodeId, svgRef]);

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
                            <div className="tooltip-content">
                                {tooltip.summary.thumbnail && (
                                    <img
                                        src={tooltip.summary.thumbnail.source}
                                        alt={tooltip.title}
                                        className="tooltip-image"
                                    />
                                )}
                                <div className="tooltip-text-wrapper">
                                    <p className="tooltip-extract">
                                        {tooltip.summary.extract.slice(0, 100)}
                                        {tooltip.summary.extract.length > 100 ? '...' : ''}
                                    </p>
                                    <span className="tooltip-action">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line>
                                        </svg>
                                        ダブルクリックで開く
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <p className="tooltip-extract">概要を取得できませんでした</p>
                        )}
                    </div>
                )}
                {/* 現在地に戻るFABボタン */}
                {props.currentNodeId && (
                    <button
                        className="locate-current-fab"
                        onClick={props.onLocateCurrentNode}
                        title={`${props.currentNodeId} に戻る`}
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="M12 2v4"></path>
                            <path d="M12 18v4"></path>
                            <path d="M2 12h4"></path>
                            <path d="M18 12h4"></path>
                        </svg>
                    </button>
                )}
            </div>
        );
    }
);
