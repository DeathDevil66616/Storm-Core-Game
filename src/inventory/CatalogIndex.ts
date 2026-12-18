import {
  BLOCK_LIST,
  BlockDef,
  isMedievalArchVariantBlock,
  decodeMedievalVariantBlock,
  isMedievalFurnitureBlock,
  decodeMedievalFurnitureBlock,
  isPreciousOreBlock,
} from '../world/BlockRegistry';
import { FurnitureCategoryKey } from '../world/MedievalFurniture';
import { isToolItem, getToolDef, isHolsterItem, getHolsterDef } from '../world/ToolRegistry';
import { isArmorItem, getArmorDef, isShieldItem, WATER_FLASK_ID } from '../world/ArmorRegistry';
import { isBowItem, isArrowItem, isQuiverItem, isArcheryItem } from '../world/ArcheryRegistry';
import { CategoryFilter, matchesCatalogCategory } from './CatalogCategories';

export interface IndexedCatalogBlock {
  def: BlockDef;
  domId: string;
  searchKey: string;
}

function buildSearchKey(b: BlockDef): string {
  if (isArmorItem(b.id)) {
    const armor = getArmorDef(b.id);
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} armadura armaduras armor elmo capacete peitoral couraca calcas grevas botas ${armor?.slot || ''} ${armor?.tier || ''} ${armor?.tierLabel.toLowerCase() || ''} ${armor?.slotLabel.toLowerCase() || ''} defesa protecao`;
  }
  if (isShieldItem(b.id)) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} escudo redondo shield defesa bloqueio bloqueador madeira ferro armadura combate`;
  }
  if (isBowItem(b.id)) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} arco recurvo bow arqueiro arquearia distancia tiro flecha caca combate`;
  }
  if (isArrowItem(b.id)) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} flecha flechas arrow arrows municao arco aljava caca combate`;
  }
  if (isQuiverItem(b.id)) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} aljava quiver suporte costas couro flecha flechas arco arqueiro`;
  }
  if (b.id === WATER_FLASK_ID) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} cantil agua hidratacao sede beber water flask`;
  }
  if (isHolsterItem(b.id)) {
    const holster = getHolsterDef(b.id);
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} suporte suportes bainha coldre talabarte holster apoio ${holster?.slot || ''} ${holster?.mountLocationLabel.toLowerCase() || ''} ferramenta ferramentas`;
  }
  if (isToolItem(b.id)) {
    const tool = getToolDef(b.id);
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} ferramenta ferramentas tool tools espada picareta machado pa ${tool?.type || ''} ${tool?.tier || ''} ${tool?.tierLabel.toLowerCase() || ''} ${tool?.typeLabel.toLowerCase() || ''} combate corte mineracao escavacao`;
  }
  if (isMedievalFurnitureBlock(b.id)) {
    const dec = decodeMedievalFurnitureBlock(b.id);
    const archKey = dec?.archetype.key || '';
    const extraTerms = dec?.archetype.isWardrobe
      ? 'armario armarios guarda-roupa guarda roupa vestiario bau arca corte'
      : dec?.archetype.isSeatable
        ? 'cadeira cadeiras poltrona trono tronos banco bancos cama dossel sentar assento tamborete diva recamier igreja catedral dragao imperial'
        : dec?.archetype.emitsLight
          ? 'lustre lustres candelabro candelabros vela luz iluminacao escrivaninha criado-mudo cabeceira altar capela lareira fornalha braseiro forja ferreiro forno fundicao padeiro'
          : dec?.archetype.category === 'benches_stools'
            ? 'banco bancos banqueta tamborete assento'
            : 'mesa mesas redonda cavaleiros estante prateleira livros grimorios berco bau tesouro tonel vinho barril pulpito atril suporte armadura escudo forja ferreiro bigorna armeiro rebolo amolar forno fundicao tear tecelao roda fiar bancada carpinteiro oleiro ceramica prensa cervejaria moinho graos padeiro padaria barraca mercado curtume coureiro destilaria alquimia encadernacao trabalho oficina guilda movel moveis mobilia';
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} ${archKey} ${extraTerms} movel moveis medieval`;
  }
  if (isMedievalArchVariantBlock(b.id)) {
    const dec = decodeMedievalVariantBlock(b.id);
    const kindPt =
      dec?.shape.kind === 'slab'
        ? 'laje lajes slab slabs degrau'
        : dec?.shape.kind === 'stair'
          ? 'escada escadas stair stairs degraus'
          : 'decorativo decorativos medieval castelo fortaleza pilar coluna ameia arco barril janela pedestal';
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} ${kindPt} ${dec?.family.category === 'Stone' ? 'pedra rocha' : 'madeira tabua tronco'}`;
  }
  if (b.id === 1755) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} invocar npc aldeao aldeão personagem spawn invocacao invocação medieval aleatorio humano`;
  }
  if (b.id >= 1745 && b.id <= 1752) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} invocar spawn animal animais boi vaca galo galinha cavalo bando rebanho cattle poultry herd flock`;
  }
  if (b.id === 1586) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} fogo fire chama labareda sc:fire`;
  }
  if (b.id === 1579) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} quartzo cristalizado quarto cristalizado crystallized quartz branco`;
  }
  if (b.id === 1576) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} liquido de enxofre fluido de enxofre sulfur liquid fluid enxofre`;
  }
  if (isPreciousOreBlock(b.id)) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} minerio minérios minério ferro prata ouro diamante iron silver gold diamond ore`;
  }
  if (b.id === 5) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} tocha torch fogo`;
  }
  if (b.id === 531) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} fogueira fogueiras campfire acampamento brasa lenha fogo`;
  }
  if (b.id === 1754) {
    return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()} barraca barracas tenda tendas acampamento camping tent abrigo`;
  }
  return `${b.name.toLowerCase()} ${b.identifier.toLowerCase()}`;
}

export const CATALOG_BLOCKS: IndexedCatalogBlock[] = BLOCK_LIST.filter((b) => b.id > 0)
  .sort((a, b) => {
    const getRank = (id: number) =>
      isHolsterItem(id) ||
      isToolItem(id) ||
      isArmorItem(id) ||
      isShieldItem(id) ||
      isArcheryItem(id) ||
      id === WATER_FLASK_ID
        ? 0
        : id === 1755 || (id >= 1745 && id <= 1752)
        ? 1
        : isPreciousOreBlock(id)
        ? 2
        : id === 1568
        ? 3
        : id === 1586 || id === 5 || id === 1038 || id === 531 || id === 1754
        ? 4
        : id >= 1569 && id <= 1586
        ? 5
        : 6;
    const aRank = getRank(a.id);
    const bRank = getRank(b.id);
    if (aRank !== bRank) return aRank - bRank;
    return a.id - b.id;
  })
  .map((b) => ({
    def: b,
    domId: `catalog-block-${b.identifier.replace(':', '-')}`,
    searchKey: buildSearchKey(b),
  }));

export function filterCatalogBlocks(
  activeCategory: CategoryFilter,
  selectedFurnitureCategory: FurnitureCategoryKey | 'all',
  searchQuery: string
): IndexedCatalogBlock[] {
  const q = searchQuery.toLowerCase().trim();
  if (activeCategory === 'all' && q === '') {
    return CATALOG_BLOCKS;
  }
  return CATALOG_BLOCKS.filter((item) => {
    if (!matchesCatalogCategory(item.def, activeCategory, selectedFurnitureCategory)) {
      return false;
    }
    return q === '' || item.searchKey.includes(q);
  });
}
