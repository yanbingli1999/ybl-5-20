import React, { useState } from 'react';
import { FileText, Star, Trash2, Download, Clock, Check, Square, CheckSquare, X } from 'lucide-react';
import useSimulationStore from '../store/useSimulationStore';
import api from '../services/api';
import type { ExperimentConfig, ExperimentResult } from '@shared/types';

export const ExperimentPanel: React.FC = () => {
  const {
    experiments,
    favorites,
    setExperiments,
    setFavorites,
    setGrid,
    setBoundaryConditions,
    setMaterialId,
    setInitialHeatSources,
    setTotalSteps,
    reset,
    setCurrentExperimentId,
    materials,
  } = useSimulationStore();

  const [activeTab, setActiveTab] = useState<'experiments' | 'favorites'>('experiments');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadExperiment = (config: ExperimentConfig) => {
    reset();
    setGrid(config.grid);
    setBoundaryConditions(config.boundaryConditions);
    setMaterialId(config.materialId);
    setInitialHeatSources(config.initialHeatSources);
    setTotalSteps(config.totalSteps);
    setCurrentExperimentId(config.id);
  };

  const deleteExperiment = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.experiments.delete(id);
      setExperiments(experiments.filter(exp => exp.id !== id));
      setSelectedIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      showToast('删除成功', 'success');
    } catch (error) {
      console.error('删除实验失败:', error);
      showToast('删除实验失败', 'error');
    }
  };

  const deleteFavorite = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.favorites.delete(id);
      setFavorites(favorites.filter(fav => fav.id !== id));
      setSelectedIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      showToast('删除收藏成功', 'success');
    } catch (error) {
      console.error('删除收藏失败:', error);
      showToast('删除收藏失败', 'error');
    }
  };

  const addToFavorites = async (config: ExperimentConfig, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    
    const existingFavorite = favorites.find(fav => fav.config.id === config.id);
    if (existingFavorite) {
      showToast('该实验已收藏', 'info');
      return;
    }
    
    const result: ExperimentResult = {
      id: `fav_${config.id}`,
      config,
      snapshots: [],
      isFavorite: true,
      completedAt: Date.now(),
    };
    try {
      await api.favorites.create(result);
      setFavorites([...favorites, result]);
      showToast('收藏成功', 'success');
    } catch (error: any) {
      if (error?.message === 'Favorite already exists') {
        showToast('该实验已收藏', 'info');
      } else {
        console.error('添加收藏失败:', error);
        showToast('添加收藏失败', 'error');
      }
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    const currentList = activeTab === 'experiments' ? experiments : favorites;
    if (selectedIds.size === currentList.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(currentList.map(item => item.id)));
    }
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;

    try {
      if (activeTab === 'experiments') {
        const ids = Array.from(selectedIds);
        await api.experiments.batchDelete(ids);
        setExperiments(experiments.filter(exp => !selectedIds.has(exp.id)));
      } else {
        const ids = Array.from(selectedIds);
        for (const id of ids) {
          await api.favorites.delete(id);
        }
        setFavorites(favorites.filter(fav => !selectedIds.has(fav.id)));
      }
      showToast(`成功删除 ${selectedIds.size} 项`, 'success');
      setSelectedIds(new Set());
      setShowDeleteDialog(false);
    } catch (error) {
      console.error('批量删除失败:', error);
      showToast('批量删除失败', 'error');
    }
  };

  const handleBatchFavorite = async () => {
    if (selectedIds.size === 0 || activeTab !== 'experiments') return;

    const selectedExperiments = experiments.filter(exp => selectedIds.has(exp.id));
    const alreadyFavorited = selectedExperiments.filter(exp =>
      favorites.some(fav => fav.config.id === exp.id)
    );
    const toFavorite = selectedExperiments.filter(exp =>
      !favorites.some(fav => fav.config.id === exp.id)
    );

    if (toFavorite.length === 0) {
      showToast('选中的实验均已收藏', 'info');
      return;
    }

    const results: ExperimentResult[] = toFavorite.map(exp => ({
      id: `fav_${exp.id}`,
      config: exp,
      snapshots: [],
      isFavorite: true,
      completedAt: Date.now(),
    }));

    try {
      const response = await api.favorites.batchCreate(results);
      setFavorites([...favorites, ...response.created]);
      
      if (response.skipped.length > 0 && alreadyFavorited.length === 0) {
        showToast(`收藏 ${response.created.length} 项，跳过 ${response.skipped.length} 项（已存在）`, 'info');
      } else if (alreadyFavorited.length > 0) {
        showToast(`收藏 ${response.created.length} 项，${alreadyFavorited.length} 项已收藏`, 'info');
      } else {
        showToast(`成功收藏 ${response.created.length} 项`, 'success');
      }
      clearSelection();
    } catch (error) {
      console.error('批量收藏失败:', error);
      showToast('批量收藏失败', 'error');
    }
  };

  const handleBatchExport = async () => {
    if (selectedIds.size === 0) return;

    const getMaterialName = (materialId: string) => {
      const material = materials.find(m => m.id === materialId);
      return material ? material.name : materialId;
    };

    const selectedItems = activeTab === 'experiments'
      ? experiments.filter(exp => selectedIds.has(exp.id))
      : favorites.filter(fav => selectedIds.has(fav.id));

    const snapshotCountMap = new Map<string, number>();
    if (activeTab === 'experiments') {
      const fetches = selectedItems.map(async (exp) => {
        try {
          const snaps = await api.snapshots.getByExperiment(exp.id);
          snapshotCountMap.set(exp.id, snaps.length);
        } catch {
          snapshotCountMap.set(exp.id, 0);
        }
      });
      await Promise.all(fetches);
    }

    const exportData = selectedItems.map(item => {
      const config = activeTab === 'experiments' ? (item as ExperimentConfig) : (item as ExperimentResult).config;
      const snapshots = activeTab === 'experiments'
        ? (snapshotCountMap.get((item as ExperimentConfig).id) ?? 0)
        : (item as ExperimentResult).snapshots.length;

      return {
        name: config.name,
        material: getMaterialName(config.materialId),
        grid: `${config.grid.width}×${config.grid.height}`,
        steps: config.totalSteps,
        boundary: {
          type: config.boundaryConditions.type,
          top: config.boundaryConditions.top,
          bottom: config.boundaryConditions.bottom,
          left: config.boundaryConditions.left,
          right: config.boundaryConditions.right,
        },
        snapshots,
        createdAt: activeTab === 'experiments'
          ? new Date(config.createdAt).toLocaleString('zh-CN')
          : new Date((item as ExperimentResult).completedAt).toLocaleString('zh-CN'),
      };
    });

    let csvContent = '实验名称,材料,网格,步数,边界类型,上边界,下边界,左边界,右边界,快照数量,创建时间\n';
    exportData.forEach(row => {
      csvContent += [
        `"${row.name}"`,
        `"${row.material}"`,
        row.grid,
        row.steps,
        row.boundary.type,
        row.boundary.top,
        row.boundary.bottom,
        row.boundary.left,
        row.boundary.right,
        row.snapshots,
        `"${row.createdAt}"`,
      ].join(',') + '\n';
    });

    const jsonContent = JSON.stringify(exportData, null, 2);
    const blob = new Blob([csvContent + '\n\n--- JSON Format ---\n\n' + jsonContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `实验摘要_${new Date().toLocaleDateString('zh-CN')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`成功导出 ${selectedItems.length} 项摘要`, 'success');
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getSelectedItemsForDelete = () => {
    if (activeTab === 'experiments') {
      return experiments.filter(exp => selectedIds.has(exp.id)).map(e => e.name);
    }
    return favorites.filter(fav => selectedIds.has(fav.id)).map(f => f.config.name);
  };

  const currentList = activeTab === 'experiments' ? experiments : favorites;
  const allSelected = currentList.length > 0 && selectedIds.size === currentList.length;

  return (
    <div className="w-80 bg-slate-900/95 backdrop-blur-sm border-l border-slate-700 h-full flex flex-col">
      {toast && (
        <div className={`absolute top-4 right-4 z-50 px-4 py-2 rounded-lg shadow-lg text-sm font-medium transition-all ${
          toast.type === 'success' ? 'bg-green-600 text-white' :
          toast.type === 'error' ? 'bg-red-600 text-white' :
          'bg-blue-600 text-white'
        }`}>
          {toast.message}
        </div>
      )}

      <div className="p-4 border-b border-slate-700">
        <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
          <FileText className="w-5 h-5 text-purple-400" />
          实验管理
        </h2>
        <div className="flex gap-1 mt-3 bg-slate-800 rounded-lg p-1">
          <button
            onClick={() => { setActiveTab('experiments'); clearSelection(); }}
            className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all ${
              activeTab === 'experiments'
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:text-slate-300'
            }`}
          >
            实验记录 ({experiments.length})
          </button>
          <button
            onClick={() => { setActiveTab('favorites'); clearSelection(); }}
            className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all ${
              activeTab === 'favorites'
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:text-slate-300'
            }`}
          >
            收藏 ({favorites.length})
          </button>
        </div>
      </div>

      {currentList.length > 0 && (
        <div className="px-4 py-2 border-b border-slate-700 bg-slate-800/50">
          <div className="flex items-center justify-between">
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors"
            >
              {allSelected ? (
                <CheckSquare className="w-4 h-4 text-blue-400" />
              ) : selectedIds.size > 0 ? (
                <CheckSquare className="w-4 h-4 text-blue-400 opacity-60" />
              ) : (
                <Square className="w-4 h-4 text-slate-500" />
              )}
              <span>
                {selectedIds.size > 0
                  ? `已选择 ${selectedIds.size}/${currentList.length} 项`
                  : '全选'}
              </span>
            </button>
            {selectedIds.size > 0 && (
              <button
                onClick={clearSelection}
                className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                取消选择
              </button>
            )}
          </div>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="px-4 py-2 border-b border-slate-700 bg-blue-900/20 flex items-center gap-2 flex-wrap">
          {activeTab === 'experiments' && (
            <button
              onClick={handleBatchFavorite}
              className="flex items-center gap-1 px-3 py-1.5 bg-yellow-600 hover:bg-yellow-500 text-white rounded-md text-xs font-medium transition-colors"
            >
              <Star className="w-3.5 h-3.5" />
              收藏 ({selectedIds.size})
            </button>
          )}
          <button
            onClick={() => setShowDeleteDialog(true)}
            className="flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-md text-xs font-medium transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            删除 ({selectedIds.size})
          </button>
          <button
            onClick={handleBatchExport}
            className="flex items-center gap-1 px-3 py-1.5 bg-green-600 hover:bg-green-500 text-white rounded-md text-xs font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            导出摘要 ({selectedIds.size})
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {activeTab === 'experiments' && (
          <>
            {experiments.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <FileText className="w-12 h-12 mx-auto mb-2 opacity-30" />
                <p className="text-sm">暂无保存的实验</p>
                <p className="text-xs mt-1">点击下方"保存实验"按钮</p>
              </div>
            ) : (
              experiments.map((exp) => {
                const isSelected = selectedIds.has(exp.id);
                const isFavorited = favorites.some(fav => fav.config.id === exp.id);
                return (
                  <div
                    key={exp.id}
                    className={`rounded-xl p-3 border transition-all cursor-pointer group relative ${
                      isSelected
                        ? 'bg-blue-900/30 border-blue-500'
                        : 'bg-slate-800/50 border-slate-700 hover:border-blue-500/50'
                    }`}
                    onClick={() => loadExperiment(exp)}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(exp.id);
                      }}
                      className="absolute top-2 left-2 p-0.5 rounded hover:bg-slate-600/50 transition-colors"
                    >
                      {isSelected ? (
                        <Check className="w-4 h-4 text-blue-400" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </button>

                    <div className="pl-7 flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          {isFavorited && <Star className="w-3 h-3 text-yellow-400 fill-yellow-400 flex-shrink-0" />}
                          <h4 className="text-sm font-medium text-slate-200 truncate">
                            {exp.name}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-slate-400 mt-1">
                          <Clock className="w-3 h-3" />
                          {formatDate(exp.createdAt)}
                        </div>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => addToFavorites(exp, e)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            isFavorited
                              ? 'text-yellow-400 bg-yellow-500/20 cursor-default'
                              : 'hover:bg-yellow-500/20 text-yellow-400'
                          }`}
                          title={isFavorited ? '已收藏' : '添加收藏'}
                          disabled={isFavorited}
                        >
                          <Star className={`w-4 h-4 ${isFavorited ? 'fill-yellow-400' : ''}`} />
                        </button>
                        <button
                          onClick={(e) => deleteExperiment(exp.id, e)}
                          className="p-1.5 hover:bg-red-500/20 rounded-lg text-red-400"
                          title="删除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 pl-7 flex flex-wrap gap-1">
                      <span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-300 rounded">
                        {exp.grid.width}×{exp.grid.height}
                      </span>
                      <span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-300 rounded">
                        {exp.totalSteps} 步
                      </span>
                      <span className="text-xs px-2 py-0.5 bg-blue-900/50 text-blue-400 rounded">
                        {exp.materialId}
                      </span>
                    </div>
                    <div className="mt-2 pl-7 flex items-center justify-center">
                      <button className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300">
                        <Download className="w-3 h-3" />
                        加载此实验
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'favorites' && (
          <>
            {favorites.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <Star className="w-12 h-12 mx-auto mb-2 opacity-30" />
                <p className="text-sm">暂无收藏</p>
                <p className="text-xs mt-1">点击实验记录的星标收藏</p>
              </div>
            ) : (
              favorites.map((fav) => {
                const isSelected = selectedIds.has(fav.id);
                return (
                  <div
                    key={fav.id}
                    className={`rounded-xl p-3 border transition-all cursor-pointer group relative ${
                      isSelected
                        ? 'bg-blue-900/30 border-blue-500'
                        : 'bg-slate-800/50 border-yellow-500/30 hover:border-yellow-500/60'
                    }`}
                    onClick={() => loadExperiment(fav.config)}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(fav.id);
                      }}
                      className="absolute top-2 left-2 p-0.5 rounded hover:bg-slate-600/50 transition-colors"
                    >
                      {isSelected ? (
                        <Check className="w-4 h-4 text-blue-400" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </button>

                    <div className="pl-7 flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400 flex-shrink-0" />
                          <h4 className="text-sm font-medium text-slate-200 truncate">
                            {fav.config.name}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-slate-400 mt-1">
                          <Clock className="w-3 h-3" />
                          {formatDate(fav.completedAt)}
                        </div>
                      </div>
                      <button
                        onClick={(e) => deleteFavorite(fav.id, e)}
                        className="p-1.5 opacity-0 group-hover:opacity-100 hover:bg-red-500/20 rounded-lg text-red-400 transition-all"
                        title="删除收藏"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-2 pl-7 flex flex-wrap gap-1">
                      <span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-300 rounded">
                        {fav.config.grid.width}×{fav.config.grid.height}
                      </span>
                      <span className="text-xs px-2 py-0.5 bg-purple-900/50 text-purple-400 rounded">
                        {fav.snapshots.length} 快照
                      </span>
                    </div>
                    <div className="mt-2 pl-7 flex items-center justify-center">
                      <button className="flex items-center gap-1 text-xs text-yellow-400 hover:text-yellow-300">
                        <Download className="w-3 h-3" />
                        加载此实验
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>

      {showDeleteDialog && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-slate-800 border border-slate-600 rounded-xl shadow-2xl max-w-md w-full mx-4 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-700 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-400" />
                确认删除
              </h3>
              <button
                onClick={() => setShowDeleteDialog(false)}
                className="p-1 hover:bg-slate-700 rounded-lg transition-colors text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-4">
              <p className="text-slate-300 mb-3">
                您即将删除 <span className="text-red-400 font-bold">{selectedIds.size}</span> 项{activeTab === 'experiments' ? '实验记录' : '收藏'}：
              </p>
              <div className="max-h-48 overflow-y-auto bg-slate-900/50 rounded-lg p-3 space-y-1">
                {getSelectedItemsForDelete().map((name, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-sm text-slate-300">
                    <span className="w-1.5 h-1.5 bg-red-400 rounded-full flex-shrink-0" />
                    <span className="truncate">{name}</span>
                  </div>
                ))}
              </div>
              <p className="text-slate-400 text-sm mt-3">
                此操作不可恢复，请确认是否继续？
              </p>
            </div>
            <div className="px-6 py-4 border-t border-slate-700 flex justify-end gap-3">
              <button
                onClick={() => setShowDeleteDialog(false)}
                className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleBatchDelete}
                className="px-4 py-2 text-sm font-medium bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExperimentPanel;
