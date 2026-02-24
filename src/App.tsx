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
    'nodemap-pins',
    []
  );
  const [maxCount, setMaxCount] = useLocalStorage<number>(
    'nodemap-maxcount',
    6
  );
  const [theme, setTheme] = useLocalStorage<'dark' | 'light'>(
    'nodemap-theme',
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  );
  const [nodeCount, setNodeCount] = useState(0);
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [isAutoExpanding, setIsAutoExpanding] = useState(false);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const autoExpandTarget = useRef<number>(100);

  // テーマをDOMに反映し、システムテーマの変更を監視
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      // ローカルストレージに値が保存されていない場合のみシステムテーマに追従
      if (!localStorage.getItem('nodemap-theme')) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme, setTheme]);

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

        // 現在ノードをセット
        setCurrentNodeId(keyword);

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

        // 現在ノードを更新
        setCurrentNodeId(node.id);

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

  // 自動展開ロジック
  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval>;

    if (isAutoExpanding) {
      intervalId = setInterval(() => {
        // 現在ロード中またはグラフがなければスキップ
        if (!graphRef.current || loading) return;

        const nodes = graphRef.current.getNodes();

        // リミッター: 目標ノード数を超えたら自動で停止（負荷・クラッシュ防止）
        if (nodes.length >= autoExpandTarget.current) {
          setIsAutoExpanding(false);
          return;
        }

        // 展開可能でローディング中でない末端ノードを探す
        const expandable = nodes.filter((n) => !n.expanded && !n.isLoading);
        if (expandable.length > 0) {
          // 最も深い（最新の）世代のノードを優先的に探索する
          const maxDepth = Math.max(...expandable.map(n => n.depth));
          const deepestNodes = expandable.filter(n => n.depth === maxDepth);

          // 最新世代の中からランダムに1つ選択して展開
          const target = deepestNodes[Math.floor(Math.random() * deepestNodes.length)];
          handleNodeClick(target).catch(console.error);
        } else {
          // 展開できるノードがなければ停止
          setIsAutoExpanding(false);
        }
      }, 1500); // 1.5秒に1回 (API負荷と描画速度のバランスを考慮して高速化)
    }

    return () => clearInterval(intervalId);
  }, [isAutoExpanding, loading, handleNodeClick]);

  // 現在ノード/ローディングノードをビューポート内に保つための追尾
  // （オート展開中 or API通信中のみ有効。手動操作中は邪魔しない）
  useEffect(() => {
    if (!isAutoExpanding && !loading) return;

    const trackInterval = setInterval(() => {
      if (!graphRef.current) return;

      // ローディング中のノードまたは現在のノードを追跡対象にする
      const nodes = graphRef.current.getNodes();
      const trackTarget = nodes.find((n) => n.isLoading) ||
        nodes.find((n) => n.id === currentNodeId);

      if (trackTarget && trackTarget.x !== undefined && trackTarget.y !== undefined) {
        graphRef.current.centerAt(trackTarget.x, trackTarget.y);
      }
    }, 800); // シミュレーション移動に追随するため0.8秒ごとに位置を補正

    return () => clearInterval(trackInterval);
  }, [currentNodeId, isAutoExpanding, loading]);

  // オート展開のトグル
  const handleToggleAutoExpand = useCallback(() => {
    setIsAutoExpanding((prev) => {
      const next = !prev;
      if (next) {
        // スタート時に目標ノード数を「現在＋100」にセットし、途中からでも100個分再開できるようにする
        const currentNodes = graphRef.current?.getNodes().length || 0;
        autoExpandTarget.current = currentNodes + 100;
      }
      return next;
    });
  }, []);

  // 現在ノードにカメラを戻す (Google Mapの現在地ボタン的な詳細)
  const handleLocateCurrentNode = useCallback(() => {
    if (!currentNodeId || !graphRef.current) return;
    const node = graphRef.current.getNodes().find((n) => n.id === currentNodeId);
    if (node && node.x !== undefined && node.y !== undefined) {
      graphRef.current.centerAt(node.x, node.y);
    }
  }, [currentNodeId]);

  // リセット
  const handleReset = useCallback(() => {
    graphRef.current?.resetGraph();
    setNodeCount(0);
    setCurrentNodeId(null);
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
          currentNodeId={currentNodeId}
          onLocateCurrentNode={handleLocateCurrentNode}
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
        isAutoExpanding={isAutoExpanding}
        onToggleAutoExpand={handleToggleAutoExpand}
      />
    </div>
  );
}

export default App;
