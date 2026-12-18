import {
  BlockDef,
  isMedievalArchVariantBlock,
  isMedievalFurnitureBlock,
  decodeMedievalFurnitureBlock,
  isPreciousOreBlock,
} from '../world/BlockRegistry';
import { FurnitureCategoryKey } from '../world/MedievalFurniture';
import { isToolItem, isHolsterItem } from '../world/ToolRegistry';
import { isArmorItem, isShieldItem, WATER_FLASK_ID } from '../world/ArmorRegistry';
import { isBowItem, isArrowItem, isQuiverItem } from '../world/ArcheryRegistry';

export type CategoryFilter =
  | 'all'
  | 'Armor'
  | 'Tools'
  | 'Furniture'
  | 'Medieval'
  | 'Custom'
  | 'Stone'
  | 'Terrain'
  | 'Wood'
  | 'Nature'
  | 'Utility';

export const CATALOG_CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'Armor', label: '🛡️ Armaduras' },
  { id: 'Tools', label: '⚔️ Ferramentas & Suportes' },
  { id: 'Furniture', label: '🪑 Móveis Medievais' },
  { id: 'Medieval', label: '🏰 Arquitetura Medieval' },
  { id: 'Stone', label: 'Pedras' },
  { id: 'Wood', label: 'Madeiras' },
  { id: 'Custom', label: '⚡ Storm Core' },
  { id: 'Terrain', label: 'Terra & Minérios' },
  { id: 'Nature', label: 'Neve & Gelo' },
  { id: 'Utility', label: 'Especiais' },
];

export function matchesCatalogCategory(
  def: BlockDef,
  activeCategory: CategoryFilter,
  selectedFurnitureCategory: FurnitureCategoryKey | 'all'
): boolean {
  if (activeCategory === 'all') return true;
  if (activeCategory === 'Armor') return isArmorItem(def.id) || isShieldItem(def.id) || isQuiverItem(def.id);
  if (activeCategory === 'Tools') {
    return (
      isToolItem(def.id) ||
      isHolsterItem(def.id) ||
      isShieldItem(def.id) ||
      isBowItem(def.id) ||
      isArrowItem(def.id) ||
      isQuiverItem(def.id) ||
      def.id === WATER_FLASK_ID
    );
  }
  if (activeCategory === 'Furniture') {
    if (!isMedievalFurnitureBlock(def.id)) return false;
    if (selectedFurnitureCategory === 'all') return true;
    const dec = decodeMedievalFurnitureBlock(def.id);
    return !!dec && dec.archetype.category === selectedFurnitureCategory;
  }
  if (activeCategory === 'Medieval') return isMedievalArchVariantBlock(def.id);
  if ((activeCategory === 'Terrain' || activeCategory === 'Stone') && isPreciousOreBlock(def.id)) {
    return true;
  }
  return def.category === activeCategory;
}
