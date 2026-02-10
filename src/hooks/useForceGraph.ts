import { useRef, useCallback, useEffect } from 'react';
import * as d3 from 'd3';
import type { GraphNode, GraphLink } from '../types';

interface UseForceGraphOptions {
    width: number;
    height: number;
    onNodeClick?: (node: GraphNode) => void;
    onNodeRightClick?: (node: GraphNode) => void;
    onNodeDoubleClick?: (node: GraphNode) => void;
}

/**
 * D3.js force-simulationをReactと統合するフック
 */
export function useForceGraph({
    width,
    height,
    onNodeClick,
    onNodeRightClick,
    onNodeDoubleClick,
}: UseForceGraphOptions) {
    const svgRef = useRef<SVGSVGElement>(null);
    const simulationRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null);
    const nodesRef = useRef<GraphNode[]>([]);
    const linksRef = useRef<GraphLink[]>([]);
    const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

    // コールバックを常に最新に保つためのRef（クロージャの古い変数を参照させないため）
    const callbacksRef = useRef({
        onNodeClick,
        onNodeRightClick,
        onNodeDoubleClick,
    });

    useEffect(() => {
        callbacksRef.current = { onNodeClick, onNodeRightClick, onNodeDoubleClick };
    }, [onNodeClick, onNodeRightClick, onNodeDoubleClick]);

    // シミュレーション初期化
    useEffect(() => {
        if (!svgRef.current) return;

        const svg = d3.select(svgRef.current);
        svg.selectAll('*').remove();

        // ズーム用のコンテナ
        const container = svg.append('g').attr('class', 'graph-container');
        container.append('g').attr('class', 'links-layer');
        container.append('g').attr('class', 'nodes-layer');

        // ズーム設定
        const zoom = d3
            .zoom<SVGSVGElement, unknown>()
            .scaleExtent([0.1, 4])
            .on('zoom', (event) => {
                container.attr('transform', event.transform);
            });

        svg.call(zoom);
        // 初期位置を中央に
        svg.call(
            zoom.transform,
            d3.zoomIdentity.translate(width / 2, height / 2)
        );
        zoomRef.current = zoom;

        // シミュレーション作成
        const simulation = d3
            .forceSimulation<GraphNode>()
            .force(
                'link',
                d3
                    .forceLink<GraphNode, GraphLink>()
                    .id((d) => d.id)
                    .distance(120)
            )
            .force('charge', d3.forceManyBody().strength(-300))
            .force('center', d3.forceCenter(0, 0))
            .force('collision', d3.forceCollide().radius(40))
            .on('tick', () => {
                render(svg);
            });

        simulationRef.current = simulation;

        return () => {
            simulation.stop();
        };
    }, [width, height]);

    // 描画関数
    const render = useCallback(
        (svg: d3.Selection<SVGSVGElement, unknown, null, undefined>) => {
            const container = svg.select('.graph-container');

            // エッジ描画
            const linkSelection = container
                .select('.links-layer')
                .selectAll<SVGLineElement, GraphLink>('.graph-link')
                .data(linksRef.current, (d: GraphLink) => {
                    const sourceId =
                        typeof d.source === 'string' ? d.source : d.source.id;
                    const targetId =
                        typeof d.target === 'string' ? d.target : d.target.id;
                    return `${sourceId}-${targetId}`;
                });

            linkSelection.exit().remove();

            const linkEnter = linkSelection
                .enter()
                .append('line')
                .attr('class', 'graph-link')
                .style('opacity', 0);

            linkEnter.transition().duration(600).style('opacity', 1);

            const allLinks = linkEnter.merge(linkSelection);
            allLinks
                .attr('x1', (d) =>
                    typeof d.source === 'object' ? (d.source.x ?? 0) : 0
                )
                .attr('y1', (d) =>
                    typeof d.source === 'object' ? (d.source.y ?? 0) : 0
                )
                .attr('x2', (d) =>
                    typeof d.target === 'object' ? (d.target.x ?? 0) : 0
                )
                .attr('y2', (d) =>
                    typeof d.target === 'object' ? (d.target.y ?? 0) : 0
                );

            // ノード描画
            const nodeSelection = container
                .select('.nodes-layer')
                .selectAll<SVGGElement, GraphNode>('.graph-node')
                .data(nodesRef.current, (d: GraphNode) => d.id);

            nodeSelection.exit().remove();

            const nodeEnter = nodeSelection
                .enter()
                .append('g')
                .attr('class', 'graph-node')
                .style('cursor', 'pointer')
                .style('opacity', 0)
                .on('click', (_event, d) => {
                    if (!d.expanded) {
                        callbacksRef.current.onNodeClick?.(d);
                    }
                })
                .on('dblclick', (event, d) => {
                    event.stopPropagation();
                    callbacksRef.current.onNodeDoubleClick?.(d);
                })
                .on('contextmenu', (event, d) => {
                    event.preventDefault();
                    callbacksRef.current.onNodeRightClick?.(d);
                })
                .call(
                    d3
                        .drag<SVGGElement, GraphNode>()
                        .on('start', (event, d) => {
                            if (!event.active) simulationRef.current?.alphaTarget(0.3).restart();
                            d.fx = d.x;
                            d.fy = d.y;
                        })
                        .on('drag', (event, d) => {
                            d.fx = event.x;
                            d.fy = event.y;
                        })
                        .on('end', (event, d) => {
                            if (!event.active) simulationRef.current?.alphaTarget(0);
                            d.fx = null;
                            d.fy = null;
                        })
                );

            nodeEnter.transition().duration(600).style('opacity', 1);

            // リップル（波紋）アニメーション用の円
            nodeEnter
                .append('circle')
                .attr('class', 'node-ripple')
                .attr('r', (d) => getNodeRadius(d));

            // 本体円
            nodeEnter
                .append('circle')
                .attr('class', 'node-circle');

            // テキスト
            nodeEnter
                .append('text')
                .attr('class', 'node-label')
                .attr('dy', (d) => getNodeRadius(d) + 16)
                .attr('text-anchor', 'middle')
                .text((d) => truncateLabel(d.id));

            // ピン留めマーク
            nodeEnter
                .append('text')
                .attr('class', 'node-pin')
                .attr('dy', -4)
                .attr('dx', (d) => getNodeRadius(d) + 2)
                .attr('text-anchor', 'start')
                .style('font-size', '12px');

            // ノードの更新
            const allNodes = nodeEnter.merge(nodeSelection);
            allNodes.attr(
                'transform',
                (d) => `translate(${d.x ?? 0},${d.y ?? 0})`
            );

            allNodes
                .select('.node-circle')
                .attr('r', (d) => getNodeRadius(d))
                .attr('class', (d) => {
                    let cls = 'node-circle';
                    if (d.depth === 0) cls += ' node-root';
                    else if (d.expanded) cls += ' node-expanded';
                    else cls += ' node-leaf';
                    if (d.pinned) cls += ' node-pinned';
                    return cls;
                });

            allNodes
                .select('.node-pin')
                .text((d) => (d.pinned ? '⭐' : ''));
        },
        [onNodeClick, onNodeRightClick, onNodeDoubleClick]
    );

    // ノード・リンクの追加
    const addNodes = useCallback(
        (parentId: string | null, keywords: string[]) => {
            const existingIds = new Set(nodesRef.current.map((n) => n.id));
            const parentNode = parentId
                ? nodesRef.current.find((n) => n.id === parentId)
                : null;

            // 親を展開済みに
            if (parentNode) {
                parentNode.expanded = true;
            }

            const parentDepth = parentNode ? parentNode.depth : -1;
            const newNodes: GraphNode[] = [];
            const newLinks: GraphLink[] = [];

            for (const keyword of keywords) {
                if (existingIds.has(keyword)) {
                    // 既存ノードとの新しいリンクを追加
                    if (parentId) {
                        const linkExists = linksRef.current.some((l) => {
                            const sId = typeof l.source === 'string' ? l.source : l.source.id;
                            const tId = typeof l.target === 'string' ? l.target : l.target.id;
                            return (
                                (sId === parentId && tId === keyword) ||
                                (sId === keyword && tId === parentId)
                            );
                        });
                        if (!linkExists) {
                            newLinks.push({ source: parentId, target: keyword });
                        }
                    }
                    continue;
                }

                const node: GraphNode = {
                    id: keyword,
                    depth: parentDepth + 1,
                    expanded: false,
                    pinned: false,
                    x: parentNode ? (parentNode.x ?? 0) + (Math.random() - 0.5) * 60 : 0,
                    y: parentNode ? (parentNode.y ?? 0) + (Math.random() - 0.5) * 60 : 0,
                };
                newNodes.push(node);

                if (parentId) {
                    newLinks.push({ source: parentId, target: keyword });
                }
            }

            nodesRef.current = [...nodesRef.current, ...newNodes];
            linksRef.current = [...linksRef.current, ...newLinks];

            // シミュレーション更新
            if (simulationRef.current) {
                simulationRef.current.nodes(nodesRef.current);
                const linkForce = simulationRef.current.force('link') as d3.ForceLink<
                    GraphNode,
                    GraphLink
                >;
                if (linkForce) {
                    linkForce.links(linksRef.current);
                }
                simulationRef.current.alpha(0.5).restart();
            }
        },
        []
    );

    // グラフをリセット
    const resetGraph = useCallback(() => {
        nodesRef.current = [];
        linksRef.current = [];
        if (simulationRef.current) {
            simulationRef.current.nodes([]);
            const linkForce = simulationRef.current.force('link') as d3.ForceLink<
                GraphNode,
                GraphLink
            >;
            if (linkForce) {
                linkForce.links([]);
            }
            simulationRef.current.alpha(0.3).restart();
        }
        if (svgRef.current) {
            const svg = d3.select(svgRef.current);
            svg.select('.links-layer').selectAll('*').remove();
            svg.select('.nodes-layer').selectAll('*').remove();
        }
    }, []);

    // ノードのピン留めトグル
    const togglePin = useCallback((id: string) => {
        const node = nodesRef.current.find((n) => n.id === id);
        if (node) {
            node.pinned = !node.pinned;
            if (simulationRef.current) {
                // ピン留め状態変更時に少しだけ動かす
                simulationRef.current.alpha(0.1).restart();
            }
            return node.pinned;
        }
        return false;
    }, []);

    // 特定のノードのプロパティを更新
    const updateNode = useCallback((id: string, updates: Partial<GraphNode>) => {
        const node = nodesRef.current.find((n) => n.id === id);
        if (node) {
            Object.assign(node, updates);
            if (simulationRef.current && svgRef.current) {
                // DOMの中身だけ部分更新して再描画処理を走らせる
                const svg = d3.select(svgRef.current);
                svg.selectAll<SVGGElement, GraphNode>('.graph-node')
                    .filter((d) => d.id === id)
                    .classed('node-loading', (d) => !!d.isLoading);
            }
            return true;
        }
        return false;
    }, []);

    // グラフを指定座標へセンタリング（ズーム・パン）
    const centerAt = useCallback((x: number, y: number) => {
        if (!svgRef.current || !zoomRef.current) return;
        const svg = d3.select(svgRef.current);
        const cw = width / 2;
        const ch = height / 2;

        // 中心へ移動させるためのトランスフォームを計算
        // 倍率は現在のズームスケールを維持するか、1.2程度でズームする
        const currentTransform = d3.zoomTransform(svgRef.current);
        const scale = Math.max(1, currentTransform.k);
        const tx = cw - x * scale;
        const ty = ch - y * scale;

        svg.transition()
            .duration(750)
            .ease(d3.easeCubicOut)
            .call(
                zoomRef.current.transform,
                d3.zoomIdentity.translate(tx, ty).scale(scale)
            );
    }, [width, height]);

    const getNodes = useCallback(() => nodesRef.current, []);

    return {
        svgRef,
        addNodes,
        resetGraph,
        togglePin,
        updateNode,
        centerAt,
        getNodes,
    };
}

function getNodeRadius(node: GraphNode): number {
    if (node.depth === 0) return 28;
    if (node.expanded) return 20;
    return 14;
}

function truncateLabel(label: string): string {
    return label.length > 10 ? label.slice(0, 9) + '…' : label;
}
