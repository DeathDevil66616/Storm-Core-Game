/**
 * STORM CORE ENGINE — FOLIAGE & VEGETATION TINT COLORIZER
 * 
 * Em pacotes de textura do Minecraft (Java e Bedrock), as texturas de folhas,
 * grama e folhagens são armazenadas nativamente como imagens em escala de cinza
 * (grayscale monochrome), projetadas para receber coloração procedural em runtime
 * via colormaps ou overlay_color.
 * 
 * Este módulo detecta texturas em escala de cinza de folhas e vegetações e aplica
 * a tonalidade natural viva (ou o overlay_color especificado pelo Bedrock),
 * impedindo que as folhas e folhagens fiquem com aspecto cinza opaco (#a).
 */

export const FOLIAGE_TINT_PALETTE: Record<string, string> = {
  // Folhas arbóreas
  'oak_leaves': '#4eae24',
  'sc:oak_leaves': '#4eae24',
  'leaves_oak': '#4eae24',
  'birch_leaves': '#6da63c',
  'sc:birch_leaves': '#6da63c',
  'leaves_birch': '#6da63c',
  'spruce_leaves': '#386136',
  'sc:spruce_leaves': '#386136',
  'leaves_spruce': '#386136',
  'jungle_leaves': '#347e22',
  'sc:jungle_leaves': '#347e22',
  'leaves_jungle': '#347e22',
  'acacia_leaves': '#7da32e',
  'sc:acacia_leaves': '#7da32e',
  'leaves_acacia': '#7da32e',
  'dark_oak_leaves': '#2d5720',
  'sc:dark_oak_leaves': '#2d5720',
  'leaves_big_oak': '#2d5720',
  'mangrove_leaves': '#3c7a35',
  'sc:mangrove_leaves': '#3c7a35',
  'leaves_mangrove': '#3c7a35',
  'cherry_leaves': '#f472b6',
  'sc:cherry_leaves': '#f472b6',
  'leaves_cherry': '#f472b6',
  'azalea_leaves': '#4d8030',
  'sc:azalea_leaves': '#4d8030',
  'leaves_azalea': '#4d8030',
  'leaves': '#4eae24',

  // Gramas e coberturas verdes
  'grass_block': '#57b030',
  'sc:grass': '#57b030',
  'grass': '#57b030',
  'short_grass': '#57b030',
  'sc:short_grass': '#57b030',
  'tall_grass': '#4fa82a',
  'sc:tall_grass': '#4fa82a',
  'tallgrass': '#4fa82a',
  'fern': '#4a9c3d',
  'sc:fern': '#4a9c3d',
  'large_fern': '#4a9c3d',
  'sc:large_fern': '#4a9c3d',
  'vine': '#3a7522',
  'sc:vine': '#3a7522',
  'lily_pad': '#2e631e',
  'sc:lily_pad': '#2e631e',
  'waterlily': '#2e631e',
  'sugar_cane': '#72b036',
  'sc:sugar_cane': '#72b036',
  'reeds': '#72b036',
};

/**
 * Verifica se um identificador ou nome de arquivo é de folhagem/vegetação que
 * tipicamente requer tinting do Minecraft.
 */
export function isFoliageBlock(identifierOrName: string): boolean {
  const clean = identifierOrName.toLowerCase().trim();
  if (FOLIAGE_TINT_PALETTE[clean]) return true;

  const stem = clean.replace(/^(sc:|minecraft:)/, '').replace(/_(top|bottom|side|all)$/, '');
  if (FOLIAGE_TINT_PALETTE[stem]) return true;

  return (
    clean.includes('leaves') ||
    clean.includes('foliage') ||
    clean.includes('fern') ||
    clean.includes('tall_grass') ||
    clean.includes('short_grass') ||
    clean.includes('grass_block_top') ||
    clean.includes('grass_carried') ||
    clean.includes('vine') ||
    clean.includes('lily_pad') ||
    clean.includes('sugar_cane')
  );
}

/**
 * Retorna a cor de tingimento apropriada para uma folhagem.
 */
export function getFoliageTintColor(identifierOrName: string, overlayColor?: string): string {
  if (overlayColor && /^#[0-9a-fA-F]{6}$/.test(overlayColor)) {
    return overlayColor;
  }

  const clean = identifierOrName.toLowerCase().trim();
  if (FOLIAGE_TINT_PALETTE[clean]) return FOLIAGE_TINT_PALETTE[clean];

  const stem = clean.replace(/^(sc:|minecraft:)/, '').replace(/_(top|bottom|side|all)$/, '');
  if (FOLIAGE_TINT_PALETTE[stem]) return FOLIAGE_TINT_PALETTE[stem];

  if (clean.includes('acacia')) return '#7da32e';
  if (clean.includes('birch')) return '#6da63c';
  if (clean.includes('spruce') || clean.includes('pine')) return '#386136';
  if (clean.includes('jungle')) return '#347e22';
  if (clean.includes('dark_oak')) return '#2d5720';
  if (clean.includes('cherry')) return '#f472b6';
  if (clean.includes('mangrove')) return '#3c7a35';
  if (clean.includes('leaves')) return '#4eae24';
  if (clean.includes('grass')) return '#57b030';
  if (clean.includes('fern')) return '#4a9c3d';

  return '#4eae24';
}

/**
 * Avalia se os pixels de uma imagem são predominantemente escala de cinza
 * e, se forem, aplica o tingimento da cor desejada sem destruir o canal alpha.
 */
export function tintGrayscaleDataUrl(dataUrl: string, tintHex: string): Promise<string> {
  if (typeof document === 'undefined') return Promise.resolve(dataUrl);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width || 64;
        canvas.height = img.height || 64;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;

        // Parse tint hex
        const cleanHex = tintHex.replace('#', '');
        const tr = parseInt(cleanHex.substring(0, 2), 16) || 128;
        const tg = parseInt(cleanHex.substring(2, 4), 16) || 128;
        const tb = parseInt(cleanHex.substring(4, 6), 16) || 128;

        // Avaliar se a imagem é predominantemente cinza
        let totalChannelDiff = 0;
        let opaquePixels = 0;

        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 16) {
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            totalChannelDiff += Math.abs(r - g) + Math.abs(g - b);
            opaquePixels++;
          }
        }

        const avgChannelDiff = opaquePixels > 0 ? totalChannelDiff / opaquePixels : 0;

        // Se a imagem já for deliberadamente colorida (ex: pacote com folhas de outono vermelhas/laranjas),
        // preservar a textura original intacta!
        if (avgChannelDiff > 22) {
          resolve(dataUrl);
          return;
        }

        // Tinge pixels mantendo luminância, sombras e transparência
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 0) {
            const luma = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255.0;
            d[i] = Math.min(255, Math.round(luma * tr * 1.15));
            d[i + 1] = Math.min(255, Math.round(luma * tg * 1.15));
            d[i + 2] = Math.min(255, Math.round(luma * tb * 1.15));
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Aplica colorização a uma textura se ela corresponder a um bloco de vegetação/folhagem.
 */
export async function tintFoliageDataUrlIfNeeded(
  dataUrl: string,
  identifierOrName: string,
  overlayColor?: string
): Promise<string> {
  if (!isFoliageBlock(identifierOrName) && !overlayColor) {
    return dataUrl;
  }
  const tint = getFoliageTintColor(identifierOrName, overlayColor);
  return tintGrayscaleDataUrl(dataUrl, tint);
}
