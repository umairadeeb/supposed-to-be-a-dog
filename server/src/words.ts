// Single drawable words for Live Draw, in three levels. Family-friendly by construction:
// plain nouns a child can draw, no brands, no phrases. Keep each entry lowercase letters only.
const EASY: readonly string[] = [
  "cat", "dog", "sun", "moon", "star", "tree", "house", "car", "bus", "boat", "fish", "bird",
  "duck", "cow", "pig", "horse", "sheep", "frog", "bee", "ant", "cake", "apple", "banana", "pizza",
  "egg", "milk", "bread", "cheese", "ball", "hat", "shoe", "sock", "shirt", "bed", "chair",
  "table", "door", "window", "book", "pen", "cup", "spoon", "fork", "bowl", "clock", "key", "bell",
  "kite", "balloon", "flower", "leaf", "cloud", "rain", "snow", "heart", "smile", "hand", "foot",
  "eye", "nose", "mouth", "ear", "hair", "tooth", "baby", "boy", "girl", "king", "queen", "crown",
  "ring", "gift", "candle", "lamp", "phone", "drum", "guitar", "piano", "train", "plane", "rocket",
  "bike", "truck", "road", "bridge", "hill", "lake", "sea", "beach", "sand", "shell", "crab",
  "whale", "snail", "worm", "mouse", "rabbit", "bear", "lion", "tiger", "monkey", "turtle",
  "snake", "owl", "cookie", "icecream", "carrot", "corn", "grapes", "lemon", "orange", "pear"
];

const MEDIUM: readonly string[] = [
  "elephant", "giraffe", "penguin", "dolphin", "octopus", "butterfly", "spider", "dinosaur",
  "dragon", "unicorn", "mermaid", "robot", "pirate", "wizard", "ghost", "castle", "tower", "tent",
  "campfire", "mountain", "volcano", "island", "desert", "jungle", "rainbow", "lightning",
  "tornado", "umbrella", "backpack", "glasses", "scarf", "mitten", "sandwich", "hamburger",
  "popcorn", "pancake", "donut", "cupcake", "pumpkin", "cactus", "mushroom", "sunflower", "tulip",
  "fountain", "windmill", "lighthouse", "submarine", "helicopter", "tractor", "ambulance",
  "firetruck", "skateboard", "bicycle", "scooter", "trampoline", "swing", "slide", "seesaw",
  "snowman", "scarecrow", "treasure", "compass", "telescope", "microscope", "magnet", "battery",
  "flashlight", "suitcase", "mailbox", "ladder", "hammer", "scissors", "toothbrush", "hairbrush",
  "bathtub", "sofa", "fireplace", "chimney", "kitchen", "garden", "farm", "zoo", "circus"
];

const HARD: readonly string[] = [
  "astronaut", "waterfall", "skeleton", "dentist", "detective", "firefighter", "scientist",
  "magician", "superhero", "spaceship", "satellite", "parachute", "carousel", "rollercoaster",
  "playground", "igloo", "pyramid", "skyscraper", "hurricane", "earthquake", "avalanche",
  "eclipse", "constellation", "snowflake", "hourglass", "anchor", "harpoon", "chameleon",
  "flamingo", "hedgehog", "kangaroo", "platypus", "porcupine", "seahorse", "jellyfish", "scorpion",
  "woodpecker", "peacock", "pelican", "sloth", "walrus", "cheetah", "gorilla", "crocodile",
  "hippopotamus", "rhinoceros", "lantern", "accordion", "saxophone", "trumpet", "violin", "harp",
  "xylophone", "binoculars", "stethoscope", "typewriter", "calculator", "headphones",
  "refrigerator", "vacuum", "lawnmower", "wheelbarrow", "bulldozer", "drawbridge", "fortress",
  "labyrinth", "knight", "acrobat", "tightrope", "conductor", "cobweb", "thermometer"
];

export type WordLevel = 'easy' | 'medium' | 'hard' | 'mixed';

export const WORD_LEVELS: Record<Exclude<WordLevel, 'mixed'>, readonly string[]> = {
  easy: EASY,
  medium: MEDIUM,
  hard: HARD
};

export function isWordLevel(value: unknown): value is WordLevel {
  return value === 'easy' || value === 'medium' || value === 'hard' || value === 'mixed';
}

/** Words for a level; unknown values fall back to easy so a bad setting never empties the pool. */
export function wordsFor(level: unknown): readonly string[] {
  if (level === 'mixed') return [...EASY, ...MEDIUM, ...HARD];
  return level === 'medium' || level === 'hard' ? WORD_LEVELS[level] : EASY;
}
