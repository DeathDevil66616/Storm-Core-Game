export interface NPCPersonalityMeta {
  id: string;
  name: string;
  roleTitle: string;
  badgeColor: string;
  greetings: string[];
}

export class NPCPersonalitySystem {}

const PERSONALITY_MAP: Record<string, NPCPersonalityMeta> = {
  friendly: {
    id: 'friendly',
    name: 'Amigável',
    roleTitle: 'Habitante Pacífico',
    badgeColor: '#10b981',
    greetings: [
      'Saudações, viajante! O dia está ótimo para explorar estas terras.',
      'Que bom encontrar um rosto amigo por aqui! Como vai sua jornada?',
      'Se precisar de companhia para caminhar pela vila, é só chamar.',
    ],
  },
  curious: {
    id: 'curious',
    name: 'Curioso',
    roleTitle: 'Explorador & Observador',
    badgeColor: '#3b82f6',
    greetings: [
      'Você já viu o que existe além das colinas ao norte?',
      'Cada pedra e árvore por aqui parece guardar uma história antiga.',
      'Estou observando os arredores — há sempre algo novo para descobrir!',
    ],
  },
  merchant: {
    id: 'merchant',
    name: 'Comerciante',
    roleTitle: 'Mercador Local',
    badgeColor: '#f59e0b',
    greetings: [
      'Bons ventos trazem bons negócios! Que mercadorias você procura hoje?',
      'Tecidos finos, ferro forjado e boas histórias — tudo tem seu valor.',
      'Mantenha suas bolsas bem fechadas na estrada, amigo!',
    ],
  },
  cautious: {
    id: 'cautious',
    name: 'Vigilante',
    roleTitle: 'Guardião Medieval',
    badgeColor: '#8b5cf6',
    greetings: [
      'Fique atento aos arredores. O aço e a vigilância mantêm todos seguros.',
      'Boa postura! Quem carrega uma boa lâmina sempre volta inteiro.',
      'Patrulhar estas fronteiras exige olhos abertos e passo firme.',
    ],
  },
};

export function getNPCPersonalityMeta(personalityId?: string): NPCPersonalityMeta {
  if (personalityId && PERSONALITY_MAP[personalityId]) {
    return PERSONALITY_MAP[personalityId];
  }
  return PERSONALITY_MAP.friendly;
}

export function pickNPCDialogueLine(personalityId?: string): string {
  const meta = getNPCPersonalityMeta(personalityId);
  const list = meta.greetings;
  return list[Math.floor(Math.random() * list.length)] || 'Olá, viajante!';
}
