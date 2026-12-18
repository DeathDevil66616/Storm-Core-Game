import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search, X, Backpack } from 'lucide-react';
import {
  FURNITURE_CATEGORIES,
  FurnitureCategoryKey,
  MEDIEVAL_FURNITURE_BLOCKS,
} from '../../world/MedievalFurniture';
import { CATALOG_CATEGORIES, CategoryFilter } from '../../inventory/CatalogCategories';
import { filterCatalogBlocks } from '../../inventory/CatalogIndex';
import { CatalogItemButton } from './CatalogSlotButtons';

const GRID_COLS = 5;
const ROW_HEIGHT = 48;
const OVERSCAN_ROWS = 2;

export interface CreativeCatalogGridProps {
  hotbarSet: Set<number>;
  selectedBlock: number;
  holdingBlockId: number | null;
  onSelectBlock: (blockId: number) => void;
}

export function CreativeCatalogGrid({
  hotbarSet,
  selectedBlock,
  holdingBlockId,
  onSelectBlock,
}: CreativeCatalogGridProps) {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [selectedFurnitureCategory, setSelectedFurnitureCategory] = useState<
    FurnitureCategoryKey | 'all'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const filteredBlocks = useMemo(
    () => filterCatalogBlocks(activeCategory, selectedFurnitureCategory, searchQuery),
    [activeCategory, selectedFurnitureCategory, searchQuery]
  );

  useEffect(() => {
    setScrollTop(0);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [activeCategory, selectedFurnitureCategory, searchQuery]);

  const totalRows = Math.ceil(filteredBlocks.length / GRID_COLS);
  const viewportHeight = 360;
  const startRow = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN_ROWS);
  const endRow = Math.min(
    totalRows,
    Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN_ROWS
  );
  const visibleSlice = filteredBlocks.slice(startRow * GRID_COLS, endRow * GRID_COLS);
  const topPadding = startRow * ROW_HEIGHT;
  const bottomPadding = Math.max(0, (totalRows - endRow) * ROW_HEIGHT);

  return (
    <div className="w-1/2 flex flex-col p-2 sm:p-2.5 bg-[#25211e] min-h-0">
      <div className="mb-1.5 space-y-1.5 flex-shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase font-bold tracking-wider text-stone-300 flex items-center gap-1">
            <Backpack size={12} className="text-amber-400" />
            Itens do Jogo ({filteredBlocks.length})
          </span>
          <span className="text-[9px] text-amber-400/90 font-medium hidden sm:inline">
            Toque para equipar
          </span>
        </div>

        <div className="relative">
          <Search
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"
          />
          <input
            id="inventory-search-input"
            type="text"
            placeholder="Pesquisar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#161413] text-stone-100 placeholder-stone-500 text-[11px] pl-7 pr-6 py-1 rounded-lg border border-stone-700 focus:outline-none focus:border-amber-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200"
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-none text-[10px] touch-pan-x">
          {CATALOG_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              id={`cat-filter-${cat.id}`}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-2 py-0.5 rounded font-semibold whitespace-nowrap transition-colors ${
                activeCategory === cat.id
                  ? 'bg-amber-400 text-stone-950 font-bold'
                  : 'bg-stone-800 text-stone-300 hover:bg-stone-700 border border-stone-700/60'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {activeCategory === 'Furniture' && (
          <div className="flex gap-1 overflow-x-auto pb-1 pt-0.5 scrollbar-none text-[9px] touch-pan-x border-t border-stone-800/80">
            <button
              onClick={() => setSelectedFurnitureCategory('all')}
              className={`px-2 py-0.5 rounded whitespace-nowrap transition-colors ${
                selectedFurnitureCategory === 'all'
                  ? 'bg-amber-500/30 text-amber-300 border border-amber-400 font-bold'
                  : 'bg-stone-900/80 text-stone-400 hover:text-stone-200 border border-stone-800'
              }`}
            >
              Todos os Móveis ({Object.keys(MEDIEVAL_FURNITURE_BLOCKS).length})
            </button>
            {FURNITURE_CATEGORIES.map((fc) => (
              <button
                key={fc.key}
                onClick={() => setSelectedFurnitureCategory(fc.key)}
                className={`px-2 py-0.5 rounded whitespace-nowrap transition-colors flex items-center gap-1 ${
                  selectedFurnitureCategory === fc.key
                    ? 'bg-amber-500/30 text-amber-300 border border-amber-400 font-bold'
                    : 'bg-stone-900/80 text-stone-400 hover:text-stone-200 border border-stone-800'
                }`}
                title={`${fc.label} (${fc.catalogRange}) - ${fc.description}`}
              >
                <span>{fc.icon}</span>
                <span>{fc.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 overflow-y-auto min-h-0 bg-[#161413] p-1.5 rounded-lg border border-stone-800 touch-pan-y"
      >
        {filteredBlocks.length > 0 ? (
          <div style={{ paddingTop: topPadding, paddingBottom: bottomPadding }}>
            <div className="grid grid-cols-5 gap-1">
              {visibleSlice.map((item) => (
                <CatalogItemButton
                  key={item.def.id}
                  item={item}
                  isInHotbar={hotbarSet.has(item.def.id)}
                  isEquipped={selectedBlock === item.def.id}
                  isHolding={holdingBlockId === item.def.id}
                  onSelect={onSelectBlock}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="h-32 flex flex-col items-center justify-center text-stone-400 text-xs gap-1">
            <span>Nenhum bloco encontrado.</span>
            <button
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
              className="text-amber-400 underline text-[11px]"
            >
              Mostrar todos
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
