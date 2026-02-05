import { useState, useRef, useCallback, useEffect } from 'react';
import { SearchBar } from './components/SearchBar/SearchBar';
import { ForceGraphWithRef } from './components/ForceGraph/ForceGraph';
import type { ForceGraphHandle } from './components/ForceGraph/ForceGraph';
import { SidePanel } from './components/SidePanel/SidePanel';
import { ControlBar } from './components/ControlBar/ControlBar';
import { useWikipedia } from './hooks/useWikipedia';
import { useLocalStorage } from './hooks/useLocalStorage';
import type { GraphNode } from './types';
import './App.css';

function App() {
  const graphRef = useRef<ForceGraphHandle>(null);
  const { loading, suggestions, error, expandKeyword, searchSuggestions, clearSuggestions, clearError } =
    useWikipedia();

  const [pinnedKeywords, setPinnedKeywords] = useLocalStorage<string[]>(
    'ideamap-pins',
    []
  );
  const [maxCount, setMaxCount] = useLocalStorage<number>(
    'ideamap-maxcount',
    6
  );
  const [theme, setTheme] = useLocalStorage<'dark' | 'light'>(
    'ideamap-theme',
    'dark'
  );
  const [nodeCount, setNodeCount] = useState(0);
  const [sidePanelOpen, setSidePanelOpen] = useState(false);

  // テーマをDOMに反映
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const updateNodeCount = useCallback(() => {
    if (graphRef.current) {
      setNodeCount(graphRef.current.getNodes().length);
    }
  }, []);

  // 検索実行（シードキーワード）
  const handleSearch = useCallback(
    async (keyword: string) => {
      clearError();
      // ルートノードとして追加し、ローディング状態にしておく
      graphRef.current?.addNodes(null, [keyword]);
      graphRef.current?.updateNode(keyword, { isLoading: true });
      updateNodeCount();

      // Wikipedia APIで展開
      const result = await expandKeyword(keyword, maxCount);

      // ローディング解除
      graphRef.current?.updateNode(keyword, { isLoading: false });

      if (result) {
        graphRef.current?.addNodes(keyword, result.keywords);
        updateNodeCount();

        // 追加後にノードの最新座様を取得してカメラを移動
        const node = graphRef.current?.getNodes().find((n) => n.id === keyword);
        if (node && node.x !== undefined && node.y !== undefined) {
          graphRef.current?.centerAt(node.x, node.y);
        }
      }
    },
    [expandKeyword, maxCount, clearError, updateNodeCount]
  );

  // ノードクリックで展開
  const handleNodeClick = useCallback(
    async (node: GraphNode) => {
      // 展開中はローディングアニメーションを開始
      graphRef.current?.updateNode(node.id, { isLoading: true });

      const result = await expandKeyword(node.id, maxCount);

      // ローディング解除
      graphRef.current?.updateNode(node.id, { isLoading: false });

      if (result) {
        graphRef.current?.addNodes(node.id, result.keywords);
        updateNodeCount();

        // 展開後にそのノードへカメラを移動
        const updatedNode = graphRef.current?.getNodes().find((n) => n.id === node.id);
        if (updatedNode && updatedNode.x !== undefined && updatedNode.y !== undefined) {
          graphRef.current?.centerAt(updatedNode.x, updatedNode.y);
        }
      }
    },
    [expandKeyword, maxCount, updateNodeCount]
  );

  // ピン留めトグル
  const handlePinToggle = useCallback(
    (nodeId: string): boolean => {
      const isPinned = graphRef.current?.togglePin(nodeId) ?? false;
      if (isPinned) {
        setPinnedKeywords((prev) =>
          prev.includes(nodeId) ? prev : [...prev, nodeId]
        );
      } else {
        setPinnedKeywords((prev) => prev.filter((k) => k !== nodeId));
      }
      return isPinned;
    },
    [setPinnedKeywords]
  );

  // リセット
  const handleReset = useCallback(() => {
    graphRef.current?.resetGraph();
    setNodeCount(0);
    clearError();
  }, [clearError]);

  // ピン留め削除
  const handleRemovePin = useCallback(
    (keyword: string) => {
      graphRef.current?.togglePin(keyword);
      setPinnedKeywords((prev) => prev.filter((k) => k !== keyword));
    },
    [setPinnedKeywords]
  );

  // ピン留め全削除
  const handleClearPins = useCallback(() => {
    const nodes = graphRef.current?.getNodes() ?? [];
    nodes.forEach((n) => {
      if (n.pinned) graphRef.current?.togglePin(n.id);
    });
    setPinnedKeywords([]);
  }, [setPinnedKeywords]);

  // サイドパネルからキーワードクリック（展開）
  const handlePinnedKeywordClick = useCallback(
    async (keyword: string) => {
      const result = await expandKeyword(keyword, maxCount);
      if (result) {
        graphRef.current?.addNodes(keyword, result.keywords);
        updateNodeCount();
      }
    },
    [expandKeyword, maxCount, updateNodeCount]
  );

  return (
    <div className="app">
      <SearchBar
        onSearch={handleSearch}
        suggestions={suggestions}
        onSuggestionSearch={searchSuggestions}
        onClearSuggestions={clearSuggestions}
        loading={loading}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      <main className="graph-area">
        {nodeCount === 0 && !loading && (
          <div className="welcome-message">
            <h2>キーワードを入力して探索を始めよう</h2>
            <p>
              Wikipediaの記事リンク構造を辿って、
              <br />
              思いもよらないキーワードとの出会いを。
            </p>
            <div className="welcome-hints">
              <span className="hint">🖱️ ノードクリックで展開</span>
              <span className="hint">🖱️ 右クリックでピン留め</span>
              <span className="hint">🖱️ ドラッグで移動</span>
              <span className="hint">🖱️ スクロールで拡大縮小</span>
            </div>
          </div>
        )}

        <ForceGraphWithRef
          ref={graphRef}
          onNodeClick={handleNodeClick}
          onPinToggle={handlePinToggle}
          maxCount={maxCount}
        />

        {error && (
          <div className="error-toast" onClick={clearError}>
            <span className="error-icon">⚠️</span>
            {error}
          </div>
        )}
      </main>

      <SidePanel
        pinnedKeywords={pinnedKeywords}
        isOpen={sidePanelOpen}
        onToggle={() => setSidePanelOpen(!sidePanelOpen)}
        onRemove={handleRemovePin}
        onClear={handleClearPins}
        onKeywordClick={handlePinnedKeywordClick}
      />

      <ControlBar
        maxCount={maxCount}
        onMaxCountChange={setMaxCount}
        nodeCount={nodeCount}
        onReset={handleReset}
      />
    </div>
  );
}

export default App;
