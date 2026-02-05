import type { SimulationNodeDatum, SimulationLinkDatum } from 'd3';

export interface GraphNode extends SimulationNodeDatum {
    id: string;
    depth: number;
    expanded: boolean;
    pinned: boolean;
    isLoading?: boolean;
}

export interface GraphLink extends SimulationLinkDatum<GraphNode> {
    source: string | GraphNode;
    target: string | GraphNode;
}

export interface GraphData {
    nodes: GraphNode[];
    links: GraphLink[];
}

export interface WikipediaLink {
    ns: number;
    "*": string;
}

export interface WikipediaParseResponse {
    parse: {
        title: string;
        pageid: number;
        links: WikipediaLink[];
    };
}

export interface WikipediaSearchResponse {
    0: string;
    1: string[];
    2: string[];
    3: string[];
}

export interface WikipediaSummaryResponse {
    title: string;
    extract: string;
    thumbnail?: {
        source: string;
        width: number;
        height: number;
    };
}
