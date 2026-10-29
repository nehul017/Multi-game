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

export const humanBotName = (playerId: string): string => {
  const hash = hashString(playerId || 'bot');
  const index = hash % (FIRST_NAMES.length * LAST_NAMES.length);
  const first = FIRST_NAMES[index % FIRST_NAMES.length];
  const last = LAST_NAMES[Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length];
  return `${first} ${last}`;
};
