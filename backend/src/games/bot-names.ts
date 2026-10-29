const FIRST_NAMES = [
  'Aarav',
  'Priya',
  'Rohan',
  'Ananya',
  'Kabir',
  'Meera',
  'Arjun',
  'Diya',
  'Vivaan',
  'Saanvi',
  'Ishaan',
  'Anika',
  'Dev',
  'Kiara',
  'Aditya',
  'Myra',
  'Reyansh',
  'Navya',
  'Shaurya',
  'Aanya',
  'Krishna',
  'Ira',
  'Neha',
  'Karan',
  'Pooja',
  'Rahul',
  'Sneha',
  'Vikram',
  'Anjali',
  'Nikhil',
  'Riya',
  'Yash',
  'Simran',
  'Tara',
  'Harsh',
  'Lavanya',
  'Farhan',
  'Zara',
];

const LAST_NAMES = [
  'Mehta',
  'Nair',
  'Kapoor',
  'Iyer',
  'Shah',
  'Joshi',
  'Reddy',
  'Patel',
  'Singh',
  'Rao',
  'Gupta',
  'Desai',
  'Sharma',
  'Menon',
  'Verma',
  'Khan',
  'Das',
  'Bose',
  'Malhotra',
  'Chopra',
  'Pillai',
  'Banerjee',
  'Kulkarni',
  'Bhat',
  'Chawla',
  'Kaur',
  'Sethi',
  'Nambiar',
  'Bansal',
  'Saxena',
  'Trivedi',
  'Krishnan',
  'Ali',
  'Qureshi',
  'Ahluwalia',
  'Hegde',
];

const hashString = (value: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const pairCount = FIRST_NAMES.length * LAST_NAMES.length;

const nameAt = (index: number): string => {
  const first = FIRST_NAMES[index % FIRST_NAMES.length];
  const last = LAST_NAMES[Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length];
  return `${first} ${last}`;
};

export const botDisplayName = (playerId: string, taken: Iterable<string> = []): string => {
  const used = new Set(Array.from(taken, (name) => name.toLowerCase()));
  const hash = hashString(playerId || 'bot');
  for (let offset = 0; offset < pairCount; offset += 1) {
    const name = nameAt((hash + offset) % pairCount);
    if (!used.has(name.toLowerCase())) return name;
  }
  return nameAt(hash % pairCount);
};

const readStoredNames = (settings?: Record<string, unknown>): Record<string, string> => {
  const raw = settings?.botDisplayNames;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const names: Record<string, string> = {};
  for (const [id, name] of Object.entries(raw)) {
    if (typeof name === 'string' && name.trim()) names[id] = name.trim();
  }
  return names;
};

export const ensureBotDisplayName = (
  room: { settings?: Record<string, unknown> },
  playerId: string
): string => {
  const existing = readStoredNames(room.settings);
  if (existing[playerId]) return existing[playerId];
  const name = botDisplayName(playerId, Object.values(existing));
  room.settings = {
    ...(room.settings || {}),
    botDisplayNames: { ...existing, [playerId]: name },
  };
  return name;
};
