import type {
  CrowdLevel,
  CrowdReport,
  MenuCategory,
  MenuItem,
  MockDatabaseState,
  MockUserRecord,
  ModerationReport,
  Place,
  PlaceCategory,
  PlaceStatus,
  PriceEntry,
  Review,
  TembalangZone,
} from "@/lib/domain/types";

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
const MINUTE_MS = 60_000;
const WIB_OFFSET_MS = 7 * HOUR_MS;

/**
 * Deterministic, browser-safe password hash helper shared with auth repositories.
 * Avoids Node-only modules (`node:crypto`) so it runs identically in browsers and jsdom.
 */
export function hashMockPassword(password: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < password.length; i += 1) {
    const code = password.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (h2 + code + ((h2 << 5) ^ (h2 >>> 2))) >>> 0;
  }
  return `mockhash$${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

interface SeedMenuSpec {
  name: string;
  category: MenuCategory;
  prices: number[]; // oldest -> newest (length 1..4)
}

interface SeedReviewSpec {
  userId: string;
  portionRating: number;
  tasteRating: number;
  cleanlinessRating: number;
  comment: string;
  tags: string[];
  daysAgo: number;
}

interface SeedPlaceSpec {
  id: string;
  name: string;
  category: PlaceCategory;
  zone: TembalangZone;
  address: string;
  lat: number;
  lng: number;
  openingHours: string;
  status?: PlaceStatus;
  liveCrowd?: { level: CrowdLevel; minutesAgo: number }[];
  baseCrowdBias?: CrowdLevel;
  menus: SeedMenuSpec[];
  reviews: SeedReviewSpec[];
}

function wibTimestampDaysAgo(
  now: Date,
  daysAgo: number,
  wibHour: number,
  minuteOffset = 15
): string {
  const wibNowMs = now.getTime() + WIB_OFFSET_MS;
  const wibMidnightMs = Math.floor(wibNowMs / DAY_MS) * DAY_MS;
  const targetWibMs =
    wibMidnightMs - daysAgo * DAY_MS + wibHour * HOUR_MS + minuteOffset * MINUTE_MS;
  return new Date(targetWibMs - WIB_OFFSET_MS).toISOString();
}

function isoMinutesAgo(now: Date, minutesAgo: number): string {
  return new Date(now.getTime() - minutesAgo * MINUTE_MS).toISOString();
}

function isoDaysAgo(now: Date, daysAgo: number, extraHours = 0): string {
  return new Date(now.getTime() - daysAgo * DAY_MS - extraHours * HOUR_MS).toISOString();
}

const SEED_USER_IDS = ["seed-u1", "seed-u2", "seed-u3", "seed-u4", "seed-u5"] as const;

const PLACE_SPECS: SeedPlaceSpec[] = [
  // === 1. Banjarsari (4 active + 1 pending) ===
  {
    id: "p01",
    name: "Warteg Bahari Jaya Banjarsari",
    category: "Warteg",
    zone: "Banjarsari",
    address: "Jl. Banjarsari Selatan No. 14, Tembalang",
    lat: -7.0562,
    lng: 110.4391,
    openingHours: "06:30 - 21:30",
    liveCrowd: [{ level: 1, minutesAgo: 14 }],
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Telur Dadar Orek Tempe", category: "package", prices: [8000, 8500, 9000] },
      { name: "Nasi Ayam Goreng Sayur Asem", category: "main", prices: [12000, 12000, 13000] },
      { name: "Tempe Goreng Tepung", category: "side", prices: [2000, 2000] },
      { name: "Es Teh Manis", category: "drink", prices: [3000, 3000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Nasi boleh tambah separuh gratis kalau bilang mahasiswa, penyelamat akhir bulan.",
        tags: ["porsi jumbo", "ramah dompet"],
        daysAgo: 18,
      },
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Orek tempenya manis gurih dan lauk selalu hangat pas jam makan siang.",
        tags: ["lauk lengkap", "cepat saji"],
        daysAgo: 11,
      },
      {
        userId: "seed-u3",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 3,
        comment: "Sembilan ribu sudah kenyang sampai malam, tempat agak sempit tapi bersih.",
        tags: ["hemat", "kenyang"],
        daysAgo: 4,
      },
    ],
  },
  {
    id: "p02",
    name: "Burjo Motekar Banjarsari",
    category: "Warmindo/Burjo",
    zone: "Banjarsari",
    address: "Jl. Banjarsari Raya No. 28, Tembalang",
    lat: -7.0574,
    lng: 110.4404,
    openingHours: "24 Jam",
    liveCrowd: [{ level: 1, minutesAgo: 18 }],
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Orak Arik Telur", category: "main", prices: [9000, 9500, 10000] },
      { name: "Magelangan Spesial", category: "main", prices: [11000, 12000, 12000] },
      { name: "Indomie Goreng Telur Kornet", category: "package", prices: [11000, 11500, 12000] },
      { name: "Es Nutrisari Jeruk", category: "drink", prices: [4000, 4000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "WiFi lumayan kencang buat nugas larut malam, orak ariknya tidak pelit telur.",
        tags: ["buka 24 jam", "wifi lancar"],
        daysAgo: 25,
      },
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Magelangan di sini bumbunya medok dan porsinya pas buat anak kos.",
        tags: ["enak", "nugas friendly"],
        daysAgo: 14,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 3,
        comment: "Harga stabil dari semester lalu, abangnya ramah banget.",
        tags: ["murah", "ramah"],
        daysAgo: 6,
      },
    ],
  },
  {
    id: "p03",
    name: "Ayam Geprek Mas Adit",
    category: "Ayam/Penyetan",
    zone: "Banjarsari",
    address: "Jl. Banjarsari Tengah No. 7, Tembalang",
    lat: -7.0556,
    lng: 110.4378,
    openingHours: "10:00 - 22:00",
    liveCrowd: [{ level: 3, minutesAgo: 22 }],
    baseCrowdBias: 3,
    menus: [
      { name: "Paket Geprek Dada + Es Teh", category: "package", prices: [13000, 14000, 14000] },
      { name: "Ayam Geprek Sambal Bawang", category: "main", prices: [11000, 12000, 12000] },
      { name: "Tahu Crispy", category: "side", prices: [3000, 3000] },
      { name: "Es Jeruk Peras", category: "drink", prices: [4000, 4500] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 5,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Ambil nasi sepuasnya dan sambal bawangnya nampol banget.",
        tags: ["nasi sepuasnya", "pedas mantap"],
        daysAgo: 21,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Potongan ayam besar, kalau jam 12 siang harus siap antre 10 menitan.",
        tags: ["ayam besar", "antre siang"],
        daysAgo: 13,
      },
      {
        userId: "seed-u5",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Paket geprek plus es teh 14 ribu masih worth it banget di Banjarsari.",
        tags: ["worth it", "porsi banyak"],
        daysAgo: 3,
      },
    ],
  },
  {
    id: "p04",
    name: "Soto Ayam Lamongan Cak Yono",
    category: "Soto/Bakso/Berkuah",
    zone: "Banjarsari",
    address: "Jl. Banjarsari Barat No. 33, Tembalang",
    lat: -7.0581,
    lng: 110.4362,
    openingHours: "07:00 - 17:00",
    baseCrowdBias: 2,
    menus: [
      { name: "Soto Ayam Pisah Nasi", category: "main", prices: [13000, 13000, 14000] },
      { name: "Soto Ayam Campur", category: "main", prices: [10000, 11000, 11000] },
      { name: "Sate Kerang", category: "side", prices: [3000, 3000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Koya melimpah dan kuahnya segar buat sarapan sebelum kuliah pagi.",
        tags: ["sarapan", "kuah segar"],
        daysAgo: 9,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Suwiran ayam cukup banyak untuk harga sebelas ribu.",
        tags: ["murah", "koya bebas"],
        daysAgo: 2,
      },
    ],
  },

  // === 2. Gondang (4 active) ===
  {
    id: "p05",
    name: "Warteg Kharisma Gondang",
    category: "Warteg",
    zone: "Gondang",
    address: "Jl. Gondang Raya No. 12, Tembalang",
    lat: -7.0558,
    lng: 110.4335,
    openingHours: "06:00 - 22:00",
    liveCrowd: [{ level: 1, minutesAgo: 10 }],
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Sayur + Telur Balado", category: "package", prices: [9000, 9500, 10000] },
      { name: "Nasi Tongkol Balado", category: "main", prices: [11000, 11000, 12000] },
      { name: "Perkedel Kentang", category: "side", prices: [2500, 2500] },
      { name: "Teh Tawar Hangat", category: "drink", prices: [2000, 2000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Warteg paling bersih di Gondang, etalase tertutup kaca rapi.",
        tags: ["bersih", "hemat"],
        daysAgo: 22,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Sayur capcay dan telur balado cuma sepuluh ribu, porsi mengenyangkan.",
        tags: ["sehat", "murah"],
        daysAgo: 12,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Selalu sepi kalau datang agak sore sekitar jam 3.",
        tags: ["tenang", "rapi"],
        daysAgo: 5,
      },
    ],
  },
  {
    id: "p06",
    name: "Burjo Borneo 24 Jam",
    category: "Warmindo/Burjo",
    zone: "Gondang",
    address: "Jl. Gondang Timur I No. 5, Tembalang",
    lat: -7.0569,
    lng: 110.4348,
    openingHours: "24 Jam",
    liveCrowd: [{ level: 2, minutesAgo: 25 }],
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Ayam Bali", category: "main", prices: [12000, 12500, 13000] },
      { name: "Bubur Kacang Ijo Ketan", category: "package", prices: [7500, 8000, 8000] },
      { name: "Indomie Rebus Telur Sawi", category: "main", prices: [9500, 10000, 10000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 3,
        comment: "Nasi ayam balinya manis pedas cocok buat makan tengah malam.",
        tags: ["buka 24 jam", "menu variatif"],
        daysAgo: 27,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Burjo andalan anak kos Gondang saat hujan turun.",
        tags: ["hangat", "murah"],
        daysAgo: 15,
      },
      {
        userId: "seed-u5",
        portionRating: 3,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Lumayan cepat pelayanannya meski lagi ramai mahasiswa.",
        tags: ["cepat", "ramah"],
        daysAgo: 7,
      },
    ],
  },
  {
    id: "p07",
    name: "Penyetan Mbak Yanti Gondang",
    category: "Ayam/Penyetan",
    zone: "Gondang",
    address: "Jl. Gondang Barat II No. 19, Tembalang",
    lat: -7.0545,
    lng: 110.4316,
    openingHours: "11:00 - 22:30",
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Lele Penyet Sambal Terasi", category: "main", prices: [11000, 11500, 12000] },
      { name: "Nasi Tahu Tempe Penyet", category: "package", prices: [8500, 9000, 9000] },
      { name: "Kol Goreng", category: "side", prices: [3000, 3000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Sambal terasinya pedas wangi dan lelenya garing sampai tulang.",
        tags: ["sambal enak", "garing"],
        daysAgo: 19,
      },
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Menu tahu tempe penyet cuma sembilan ribu sudah bikin kenyang.",
        tags: ["hemat", "tanggal tua"],
        daysAgo: 10,
      },
      {
        userId: "seed-u3",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Lalapan segar dan bisa minta tambah sambal gratis.",
        tags: ["lalapan segar", "puas"],
        daysAgo: 2,
      },
    ],
  },
  {
    id: "p08",
    name: "Nasi Goreng Pak Kumis",
    category: "Nasi Goreng/Mie",
    zone: "Gondang",
    address: "Jl. Gondang Raya No. 41, Tembalang",
    lat: -7.0586,
    lng: 110.4328,
    openingHours: "17:00 - 23:30",
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Goreng Jawa Telur", category: "main", prices: [12000, 13000, 13000] },
      { name: "Bakmi Godog Jawa", category: "main", prices: [13000, 13000, 14000] },
      { name: "Kerupuk Kaleng", category: "side", prices: [2000, 2000] },
    ],
    reviews: [
      {
        userId: "seed-u3",
        portionRating: 5,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Aroma wajan gosongnya khas banget, porsi nasi gorengnya hampir dua piring.",
        tags: ["porsi besar", "masak arang"],
        daysAgo: 8,
      },
    ],
  },

  // === 3. Baskoro (4 active) ===
  {
    id: "p09",
    name: "Warmindo AA Baskoro",
    category: "Warmindo/Burjo",
    zone: "Baskoro",
    address: "Jl. Baskoro No. 22, Tembalang",
    lat: -7.0539,
    lng: 110.4442,
    openingHours: "07:00 - 01:00",
    liveCrowd: [{ level: 1, minutesAgo: 9 }],
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Telur Pontianak", category: "main", prices: [9000, 9500, 10000] },
      { name: "Nasi Sarden Pedas", category: "main", prices: [10000, 11000, 11000] },
      { name: "Paket Indomie Double + Es Teh", category: "package", prices: [10000, 10000] },
      { name: "Es Good Day Freeze", category: "drink", prices: [5000, 5000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Nasi telur pontianaknya cuma sepuluh ribu tapi rasanya mewah.",
        tags: ["murah banget", "enak"],
        daysAgo: 17,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Tempat duduk banyak dan adem kipas anginnya.",
        tags: ["nyaman", "cepat"],
        daysAgo: 9,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Langganan tiap tanggal tua, paket indomie double sangat menyelamatkan.",
        tags: ["tanggal tua", "porsi pas"],
        daysAgo: 1,
      },
    ],
  },
  {
    id: "p10",
    name: "Warung Mbak Rini Baskoro",
    category: "Warteg",
    zone: "Baskoro",
    address: "Jl. Baskoro Dalam No. 9, Tembalang",
    lat: -7.0548,
    lng: 110.4455,
    openingHours: "06:30 - 20:00",
    liveCrowd: [{ level: 2, minutesAgo: 35 }],
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Rames Komplit", category: "main", prices: [12000, 13000, 13000] },
      { name: "Nasi Sayur Lodeh + Tempe", category: "package", prices: [8000, 8500, 9000] },
      { name: "Bakwan Jagung", category: "side", prices: [2000, 2000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Masakan rumahan beneran, sayur lodeh dan sambal terinya bikin kangen rumah.",
        tags: ["masakan rumah", "hangat"],
        daysAgo: 20,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Ibu penjualnya baik banget sering kasih bonus gorengan.",
        tags: ["ramah", "murah"],
        daysAgo: 11,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Meja selalu dilap bersih setelah pelanggan selesai makan.",
        tags: ["bersih", "nyaman"],
        daysAgo: 3,
      },
    ],
  },
  {
    id: "p11",
    name: "Bakso Urat Pak Man",
    category: "Soto/Bakso/Berkuah",
    zone: "Baskoro",
    address: "Jl. Baskoro Raya No. 31, Tembalang",
    lat: -7.0531,
    lng: 110.4468,
    openingHours: "10:00 - 21:00",
    baseCrowdBias: 2,
    menus: [
      { name: "Bakso Urat Komplit", category: "main", prices: [14000, 15000, 15000] },
      { name: "Bakso Halus + Mie", category: "main", prices: [11000, 12000, 12000] },
      { name: "Lontong Tambah", category: "side", prices: [3000, 3000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Daging baksonya kerasa banget dan kuah kaldunya gurih tanpa kebanyakan micin.",
        tags: ["daging asli", "kuah gurih"],
        daysAgo: 24,
      },
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Cocok pas sore hujan di Tembalang, porsi bikin hangat.",
        tags: ["cocok hujan", "kenyang"],
        daysAgo: 14,
      },
      {
        userId: "seed-u5",
        portionRating: 3,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Harga agak naik seribu tapi rasa masih juara di area Baskoro.",
        tags: ["konsisten", "enak"],
        daysAgo: 6,
      },
    ],
  },
  {
    id: "p12",
    name: "Mie Ayam Jamur Kang Ujang",
    category: "Nasi Goreng/Mie",
    zone: "Baskoro",
    address: "Jl. Baskoro Timur No. 4, Tembalang",
    lat: -7.0553,
    lng: 110.4472,
    openingHours: "09:30 - 20:30",
    baseCrowdBias: 1,
    menus: [
      { name: "Mie Ayam Jamur Biasa", category: "main", prices: [11000, 11000, 12000] },
      { name: "Mie Ayam Bakso Pangsit", category: "package", prices: [14000, 15000, 15000] },
      { name: "Pangsit Goreng Isi", category: "side", prices: [4000, 4000] },
    ],
    reviews: [],
  },

  // === 4. Sirojudin (4 active) ===
  {
    id: "p13",
    name: "Warteg Berkah Sirojudin",
    category: "Warteg",
    zone: "Sirojudin",
    address: "Jl. Prof. Soedarto / Sirojudin No. 18, Tembalang",
    lat: -7.0602,
    lng: 110.4395,
    openingHours: "06:00 - 21:00",
    liveCrowd: [{ level: 1, minutesAgo: 16 }],
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Sayur Kangkung + Telur Ceplok", category: "package", prices: [8500, 9000, 9500] },
      { name: "Nasi Rendang Harian", category: "main", prices: [14000, 15000, 15000] },
      { name: "Mendoan Hangat", category: "side", prices: [2000, 2000] },
      { name: "Es Jeruk", category: "drink", prices: [3500, 4000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Menu di bawah 10 ribu masih banyak pilihan sayurnya.",
        tags: ["murah", "sayur segar"],
        daysAgo: 26,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Dekat kosan Sirojudin, antreannya tertib dan cepat.",
        tags: ["strategis", "cepat"],
        daysAgo: 13,
      },
      {
        userId: "seed-u5",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Porsi nasinya selalu melimpah, mendoannya juga masih garing.",
        tags: ["porsi jumbo", "gorengan enak"],
        daysAgo: 5,
      },
    ],
  },
  {
    id: "p14",
    name: "Geprek Juara Sirojudin",
    category: "Ayam/Penyetan",
    zone: "Sirojudin",
    address: "Jl. Sirojudin No. 45, Tembalang",
    lat: -7.0615,
    lng: 110.4412,
    openingHours: "10:00 - 22:00",
    liveCrowd: [{ level: 3, minutesAgo: 19 }],
    baseCrowdBias: 3,
    menus: [
      { name: "Ayam Geprek Sambal Matah", category: "main", prices: [13000, 14000, 14000] },
      { name: "Paket Geprek Original + Es Teh", category: "package", prices: [13000, 13000] },
      { name: "Jamur Crispy", category: "side", prices: [4000, 4000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Sambal matahnya segar banget dan ayamnya tidak bau minyak lama.",
        tags: ["sambal matah", "renyah"],
        daysAgo: 16,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Kalau jam makan malam sering penuh mahasiswa, lebih enak take away.",
        tags: ["ramai malam", "take away"],
        daysAgo: 8,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Tempatnya terang dan bersih, sambal boleh minta level.",
        tags: ["bersih", "pedas"],
        daysAgo: 2,
      },
    ],
  },
  {
    id: "p15",
    name: "Nasi Goreng Gila Mas Bowo",
    category: "Nasi Goreng/Mie",
    zone: "Sirojudin",
    address: "Jl. Sirojudin Gang Mangga No. 3, Tembalang",
    lat: -7.0594,
    lng: 110.4375,
    openingHours: "16:30 - 23:30",
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Goreng Gila Sosis Bakso", category: "main", prices: [13000, 14000, 15000] },
      { name: "Kwetiau Goreng Seafood", category: "main", prices: [14000, 15000, 15000] },
      { name: "Telur Ceplok Tambahan", category: "side", prices: [3500, 3500] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 3,
        comment: "Topping sosis baksonya tidak pelit, satu porsi bisa buat berdua.",
        tags: ["topping banyak", "porsi besar"],
        daysAgo: 23,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Kwetiaunya smoky dan manis gurihnya pas.",
        tags: ["enak", "makan malam"],
        daysAgo: 12,
      },
      {
        userId: "seed-u4",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Harga 15 ribu tapi kenyang maksimal.",
        tags: ["worth it", "kenyang"],
        daysAgo: 4,
      },
    ],
  },
  {
    id: "p16",
    name: "Kantin Kos Bu Endang",
    category: "Kantin/Kafe Mahasiswa",
    zone: "Sirojudin",
    address: "Jl. Sirojudin Raya No. 60, Tembalang",
    lat: -7.0628,
    lng: 110.4426,
    openingHours: "07:00 - 19:30",
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Pecel Telur Asin", category: "main", prices: [10000, 11000, 11000] },
      { name: "Nasi Rawon Daging", category: "main", prices: [15000, 16000, 16000] },
      { name: "Es Susu Coklat", category: "drink", prices: [4500, 5000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Suasana seperti kantin rumah sendiri, pecelnya pakai bumbu kacang kental.",
        tags: ["bersih", "tenang"],
        daysAgo: 10,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 5,
        comment: "Rawonnya empuk dan tidak terlalu berminyak.",
        tags: ["empuk", "higienis"],
        daysAgo: 3,
      },
    ],
  },

  // === 5. Bulusan (4 active) ===
  {
    id: "p17",
    name: "Warung Makan Bu Sri Bulusan",
    category: "Warteg",
    zone: "Bulusan",
    address: "Jl. Bulusan Selatan No. 11, Tembalang",
    lat: -7.0588,
    lng: 110.4492,
    openingHours: "06:30 - 20:30",
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Sayur Asem + Ikan Pindang", category: "package", prices: [9500, 10000, 10000] },
      { name: "Nasi Ayam Kecap", category: "main", prices: [12000, 12000, 13000] },
      { name: "Tahu Isi Sayur", category: "side", prices: [2000, 2000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Sayur asemnya segar banget pas cuaca panas di Bulusan.",
        tags: ["segar", "murah"],
        daysAgo: 21,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Sepuluh ribu sudah dapat ikan pindang dan sayur lengkap.",
        tags: ["hemat", "bergizi"],
        daysAgo: 13,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Parkiran motor luas di depan warung.",
        tags: ["parkir luas", "cepat"],
        daysAgo: 6,
      },
    ],
  },
  {
    id: "p18",
    name: "Burjo Kuningan Bulusan",
    category: "Warmindo/Burjo",
    zone: "Bulusan",
    address: "Jl. Bulusan Utara No. 25, Tembalang",
    lat: -7.0567,
    lng: 110.4514,
    openingHours: "24 Jam",
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Omelet Keju", category: "main", prices: [11000, 11500, 12000] },
      { name: "Indomie Dok Dok Spesial", category: "main", prices: [11000, 12000, 12000] },
      { name: "Es Milo Cincau", category: "drink", prices: [5000, 5000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Indomie dok doknya kental gurih dan porsinya mengenyangkan.",
        tags: ["buka 24 jam", "favorit"],
        daysAgo: 18,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 3,
        comment: "Colokan banyak di setiap meja, enak buat begadang skripsi.",
        tags: ["nugas", "colokan banyak"],
        daysAgo: 9,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Pelayanan cepat dan tidak salah catat pesanan.",
        tags: ["cepat", "ramah"],
        daysAgo: 3,
      },
    ],
  },
  {
    id: "p19",
    name: "Ayam Penyet Surabaya Mas Roni",
    category: "Ayam/Penyetan",
    zone: "Bulusan",
    address: "Jl. Bulusan Timur No. 8, Tembalang",
    lat: -7.0604,
    lng: 110.4536,
    openingHours: "11:00 - 22:00",
    baseCrowdBias: 2,
    menus: [
      { name: "Paket Penyet Paha + Es Teh", category: "package", prices: [14000, 15000, 15000] },
      { name: "Bebek Goreng Sambal Korek", category: "main", prices: [21000, 22000, 22000] },
      { name: "Terong Goreng Penyet", category: "side", prices: [4000, 4000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Bumbu ungkep ayamnya meresap sampai ke tulang, sambal koreknya mantap.",
        tags: ["bumbu meresap", "pedas"],
        daysAgo: 7,
      },
    ],
  },
  {
    id: "p20",
    name: "Roti Bakar & Es Teh Pojok Bulusan",
    category: "Lainnya",
    zone: "Bulusan",
    address: "Jl. Bulusan Raya No. 40, Tembalang",
    lat: -7.0579,
    lng: 110.4481,
    openingHours: "15:00 - 23:30",
    baseCrowdBias: 1,
    menus: [
      { name: "Roti Bakar Coklat Keju", category: "main", prices: [10000, 11000, 11000] },
      { name: "Nasi Kucing Angkringan Paket 3", category: "package", prices: [9000, 9000] },
      { name: "Es Teh Jumbo Solo", category: "drink", prices: [3500, 4000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Es teh jumbonya beneran gede dan seger, cocok buat nongkrong sore.",
        tags: ["nongkrong", "porsi jumbo"],
        daysAgo: 15,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Paket nasi kucing tiga bungkus sembilan ribu cukup banget buat ganjel malam.",
        tags: ["hemat", "santai"],
        daysAgo: 10,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Roti bakarnya lembut dan kejunya melimpah.",
        tags: ["enak", "murah"],
        daysAgo: 4,
      },
    ],
  },

  // === 6. Timoho (4 active) ===
  {
    id: "p21",
    name: "Warteg Putra Tegal Timoho",
    category: "Warteg",
    zone: "Timoho",
    address: "Jl. Timoho I No. 16, Tembalang",
    lat: -7.0542,
    lng: 110.4278,
    openingHours: "06:00 - 21:00",
    liveCrowd: [{ level: 1, minutesAgo: 11 }],
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Sayur Sop + Telur Dadar", category: "package", prices: [8500, 9000, 9500] },
      { name: "Nasi Ayam Semur", category: "main", prices: [12000, 13000, 13000] },
      { name: "Usus Bumbu Kuning", category: "side", prices: [3500, 4000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Porsi kuli harga mahasiswa, sembilan setengah ribu sudah kenyang poll.",
        tags: ["porsi jumbo", "tanggal tua"],
        daysAgo: 19,
      },
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Lauknya banyak variasi dari pagi sampai sore selalu lengkap.",
        tags: ["lauk lengkap", "murah"],
        daysAgo: 11,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Tempat tidak pengap dan selalu sepi kalau di luar jam 12.",
        tags: ["sepi", "nyaman"],
        daysAgo: 4,
      },
    ],
  },
  {
    id: "p22",
    name: "Warung Soto Kudus Mbah Karno",
    category: "Soto/Bakso/Berkuah",
    zone: "Timoho",
    address: "Jl. Timoho Raya No. 29, Tembalang",
    lat: -7.0556,
    lng: 110.4292,
    openingHours: "06:30 - 16:00",
    baseCrowdBias: 2,
    menus: [
      { name: "Soto Kudus Mangkok Kecil", category: "main", prices: [9000, 10000, 10000] },
      { name: "Soto Kudus Mangkok Besar", category: "main", prices: [13000, 14000, 14000] },
      { name: "Sate Telur Puyuh", category: "side", prices: [3500, 4000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 5,
        comment: "Soto kudus otentik dengan tauge segar dan bawang goreng renyah.",
        tags: ["sarapan", "otentik"],
        daysAgo: 24,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Kuahnya bening tapi kaya rempah, pas buat makan pagi.",
        tags: ["ringan", "enak"],
        daysAgo: 14,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Meja kayu bersih dan pelayanan cepat.",
        tags: ["bersih", "cepat"],
        daysAgo: 5,
      },
    ],
  },
  {
    id: "p23",
    name: "Kafe Belajar Kopi Senja Timoho",
    category: "Kantin/Kafe Mahasiswa",
    zone: "Timoho",
    address: "Jl. Timoho Barat No. 5, Tembalang",
    lat: -7.0531,
    lng: 110.4261,
    openingHours: "09:00 - 23:00",
    liveCrowd: [{ level: 2, minutesAgo: 28 }],
    baseCrowdBias: 2,
    menus: [
      { name: "Rice Bowl Chicken Katsu Teriyaki", category: "main", prices: [17000, 18000, 18000] },
      { name: "Nasi Goreng Mentega", category: "main", prices: [15000, 15000, 16000] },
      { name: "Es Kopi Susu Gula Aren", category: "drink", prices: [12000, 13000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Tempat nugas paling kondusif di Timoho, AC dingin dan colokan di tiap kursi.",
        tags: ["nugas", "ac dingin"],
        daysAgo: 20,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Rice bowl katsunya renyah dan porsinya pas buat makan siang sambil kerja tugas.",
        tags: ["bersih", "wifi kencang"],
        daysAgo: 12,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 5,
        comment: "Kopi susunya enak dan harga makanan masih masuk akal untuk ukuran kafe.",
        tags: ["nyaman", "kopi enak"],
        daysAgo: 3,
      },
    ],
  },
  {
    id: "p24",
    name: "Mie Pedas Level Timoho",
    category: "Nasi Goreng/Mie",
    zone: "Timoho",
    address: "Jl. Timoho II No. 10, Tembalang",
    lat: -7.0564,
    lng: 110.4285,
    openingHours: "11:00 - 22:00",
    baseCrowdBias: 2,
    menus: [
      { name: "Mie Pedas Level 1-3 + Pangsit", category: "package", prices: [11000, 12000, 12000] },
      { name: "Mie Ori Manis Gurih", category: "main", prices: [10000, 11000, 11000] },
      { name: "Udang Keju Lumer", category: "side", prices: [8000, 8000] },
    ],
    reviews: [],
  },

  // === 7. Mulawarman / Ngesrep (4 active) ===
  {
    id: "p25",
    name: "Penyetan Mas Kobis Ngesrep",
    category: "Ayam/Penyetan",
    zone: "Mulawarman / Ngesrep",
    address: "Jl. Ngesrep Timur V No. 34, Tembalang",
    lat: -7.0468,
    lng: 110.4254,
    openingHours: "10:00 - 22:30",
    baseCrowdBias: 3,
    menus: [
      { name: "Paket Ayam Kobis + Nasi + Es Teh", category: "package", prices: [14000, 15000, 15000] },
      { name: "Telur Dadar Kobis Pedas", category: "main", prices: [9500, 10000, 10000] },
      { name: "Cah Kangkung", category: "side", prices: [5000, 5000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 5,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Sambal korek dan tumis kobisnya bikin nambah nasi terus.",
        tags: ["favorit", "pedas"],
        daysAgo: 25,
      },
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Telur dadar kobisnya murah banget cuma sepuluh ribu.",
        tags: ["hemat", "enak"],
        daysAgo: 13,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Selalu ramai pas jam makan malam tapi penyajian lumayan cepat.",
        tags: ["cepat", "ramai"],
        daysAgo: 4,
      },
    ],
  },
  {
    id: "p26",
    name: "Bakso Malang Cak Eko Mulawarman",
    category: "Soto/Bakso/Berkuah",
    zone: "Mulawarman / Ngesrep",
    address: "Jl. Mulawarman Raya No. 21, Tembalang",
    lat: -7.0445,
    lng: 110.4279,
    openingHours: "10:00 - 21:30",
    baseCrowdBias: 2,
    menus: [
      { name: "Bakso Malang Komplit", category: "main", prices: [14000, 14000, 15000] },
      { name: "Bakso Malang Hemat", category: "package", prices: [11000, 12000, 12000] },
      { name: "Siomay Goreng", category: "side", prices: [2500, 2500] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Pangsit dan siomay gorengnya renyah, kuahnya hangat nikmat.",
        tags: ["renyah", "kuah gurih"],
        daysAgo: 19,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Bisa pilih isian sendiri sesuai budget di kantong.",
        tags: ["fleksibel", "murah"],
        daysAgo: 10,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Bakso uratnya empuk dan tidak alot.",
        tags: ["enak", "strategis"],
        daysAgo: 2,
      },
    ],
  },
  {
    id: "p27",
    name: "Warteg Sederhana Mulawarman",
    category: "Warteg",
    zone: "Mulawarman / Ngesrep",
    address: "Jl. Mulawarman Selatan No. 8, Tembalang",
    lat: -7.0478,
    lng: 110.4296,
    openingHours: "06:30 - 20:30",
    baseCrowdBias: 1,
    menus: [
      { name: "Nasi Sayur + Kikil Pedas", category: "main", prices: [11000, 12000, 12000] },
      { name: "Nasi Tahu Bacem + Sayur", category: "package", prices: [8000, 8500, 9000] },
      { name: "Es Teh Tawar", category: "drink", prices: [2000, 2000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Kikil pedasnya empuk dan tidak bau, porsi nasi standar mengenyangkan.",
        tags: ["murah", "rumahan"],
        daysAgo: 11,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Pilihan lauk pagi masih lengkap dan segar.",
        tags: ["sarapan", "cepat"],
        daysAgo: 3,
      },
    ],
  },
  {
    id: "p28",
    name: "Angkringan Pak De Ngesrep",
    category: "Lainnya",
    zone: "Mulawarman / Ngesrep",
    address: "Jl. Ngesrep Timur V No. 12, Tembalang",
    lat: -7.0452,
    lng: 110.4232,
    openingHours: "17:00 - 01:00",
    baseCrowdBias: 2,
    menus: [
      { name: "Paket 2 Nasi Kucing + 2 Sate", category: "package", prices: [9000, 9500, 10000] },
      { name: "Nasi Bakar Teri Kemangi", category: "main", prices: [6500, 7000, 7000] },
      { name: "Wedang Jahe Susu", category: "drink", prices: [5000, 5000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Nasi bakar terinya wangi dan wedang jahe susunya bikin badan hangat.",
        tags: ["malam", "hangat"],
        daysAgo: 22,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Sate usus dan baceman bisa dibakar ulang pakai kecap manis.",
        tags: ["santai", "murah"],
        daysAgo: 12,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Cocok buat nongkrong hemat akhir bulan bareng teman kos.",
        tags: ["tanggal tua", "ramah"],
        daysAgo: 5,
      },
    ],
  },

  // === 8. Area Kampus / Jatisari (4 active) ===
  {
    id: "p29",
    name: "Kantin Teknik Pujasera",
    category: "Kantin/Kafe Mahasiswa",
    zone: "Area Kampus / Jatisari",
    address: "Jl. Prof. Soedarto, Area Kampus Undip Tembalang",
    lat: -7.0509,
    lng: 110.4398,
    openingHours: "07:00 - 17:30",
    liveCrowd: [{ level: 1, minutesAgo: 20 }],
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Telur Balado Kantin", category: "package", prices: [9000, 9500, 10000] },
      { name: "Nasi Ayam Teriyaki", category: "main", prices: [13000, 13000, 14000] },
      { name: "Bakwan Sayur", category: "side", prices: [2000, 2000] },
      { name: "Es Teh Manis", category: "drink", prices: [3000, 3000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Paling praktis buat makan di sela jeda kelas, tinggal jalan kaki dari gedung kuliah.",
        tags: ["dekat kelas", "bersih"],
        daysAgo: 17,
      },
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Harga masih ramah mahasiswa di bawah sepuluh ribu untuk paket telur.",
        tags: ["murah", "cepat"],
        daysAgo: 9,
      },
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Meja luas dan teduh, enak juga buat diskusi kelompok.",
        tags: ["luas", "nyaman"],
        daysAgo: 2,
      },
    ],
  },
  {
    id: "p30",
    name: "Kantin Jatisari Ceria",
    category: "Kantin/Kafe Mahasiswa",
    zone: "Area Kampus / Jatisari",
    address: "Jl. Jatisari Indah No. 15, Tembalang",
    lat: -7.0486,
    lng: 110.4364,
    openingHours: "07:00 - 20:00",
    liveCrowd: [{ level: 2, minutesAgo: 17 }],
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Goreng Kampung", category: "main", prices: [12000, 12000, 13000] },
      { name: "Nasi Soto Ayam Bening", category: "main", prices: [11000, 11000, 12000] },
      { name: "Es Lemon Tea", category: "drink", prices: [5000, 5000] },
    ],
    reviews: [
      {
        userId: "seed-u2",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 5,
        comment: "Kantin rapi dan ada pembayaran QRIS di semua tenant.",
        tags: ["qris", "bersih"],
        daysAgo: 23,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Soto beningnya ringan dan cocok buat makan siang cepat.",
        tags: ["segar", "cepat"],
        daysAgo: 14,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Porsi pas dan tidak terlalu berminyak.",
        tags: ["sehat", "nyaman"],
        daysAgo: 5,
      },
    ],
  },
  {
    id: "p31",
    name: "Burjo Kampus Biru Jatisari",
    category: "Warmindo/Burjo",
    zone: "Area Kampus / Jatisari",
    address: "Jl. Jatisari Barat No. 2, Tembalang",
    lat: -7.0497,
    lng: 110.4352,
    openingHours: "07:00 - 00:00",
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Telur Dadar Krispi", category: "main", prices: [10000, 10000, 11000] },
      { name: "Indomie Goreng Jumbo Telur", category: "package", prices: [12000, 12000] },
      { name: "Es Cappucino Cincau", category: "drink", prices: [6000, 6000] },
    ],
    reviews: [
      {
        userId: "seed-u1",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Telur dadarnya tebal dan garing pinggirannya.",
        tags: ["enak", "murah"],
        daysAgo: 21,
      },
      {
        userId: "seed-u3",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Tempat favorit nongkrong anak fakultas sebelah sebelum praktikum.",
        tags: ["strategis", "cepat"],
        daysAgo: 11,
      },
      {
        userId: "seed-u4",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: "Cappucino cincaunya segar dan tidak kemanisan.",
        tags: ["segar", "pas"],
        daysAgo: 3,
      },
    ],
  },
  {
    id: "p32",
    name: "Nasi Kuning & Pecel Bu Tini",
    category: "Lainnya",
    zone: "Area Kampus / Jatisari",
    address: "Jl. Prof. Soedarto No. 92, Tembalang",
    lat: -7.0518,
    lng: 110.4416,
    openingHours: "06:00 - 13:30",
    baseCrowdBias: 2,
    menus: [
      { name: "Nasi Kuning Telur Balado", category: "main", prices: [9000, 10000, 10000] },
      { name: "Nasi Pecel Peyek Kacang", category: "package", prices: [9000, 9000] },
      { name: "Tempe Bacem", category: "side", prices: [2000, 2000] },
    ],
    reviews: [
      {
        userId: "seed-u5",
        portionRating: 4,
        tasteRating: 5,
        cleanlinessRating: 4,
        comment: "Andalan sarapan pagi sebelum jam 8, peyek kacangnya renyah banget.",
        tags: ["sarapan", "murah"],
        daysAgo: 6,
      },
    ],
  },

  // === Pending Place for /admin Moderation Queue ===
  {
    id: "p33",
    name: "Warung Tenda Mbok Yem",
    category: "Warteg",
    zone: "Banjarsari",
    address: "Jl. Banjarsari Timur No. 27, Tembalang",
    lat: -7.0568,
    lng: 110.4418,
    openingHours: "17:00 - 23:00",
    status: "pending",
    menus: [
      { name: "Nasi Gudeg Krecek Telur", category: "main", prices: [13000] },
      { name: "Nasi Sayur Sambal Goreng", category: "package", prices: [9500] },
      { name: "Teh Hangat", category: "drink", prices: [3000] },
    ],
    reviews: [],
  },
];

/**
 * Creates a fresh, time-anchored mock database containing >= 30 realistic
 * Undip Tembalang places, menus, 10-week price history, reviews, crowd reports,
 * moderation queue items, and simulated demo accounts.
 */
export function createInitialMockDatabase(now: Date = new Date()): MockDatabaseState {
  const defaultPasswordHash = hashMockPassword("password123");
  const accountCreatedAt = isoDaysAgo(now, 90);

  const users: MockUserRecord[] = [
    {
      id: "demo-user",
      email: "mahasiswa@example.com",
      role: "user",
      isBanned: false,
      passwordHash: defaultPasswordHash,
      createdAt: accountCreatedAt,
    },
    {
      id: "demo-admin",
      email: "admin@tanggaltua.id",
      role: "admin",
      isBanned: false,
      passwordHash: defaultPasswordHash,
      createdAt: accountCreatedAt,
    },
    ...SEED_USER_IDS.map((id, index) => ({
      id,
      email: `kontributor${index + 1}@seed.tanggaltua.id`,
      role: "user" as const,
      isBanned: false,
      passwordHash: defaultPasswordHash,
      createdAt: isoDaysAgo(now, 80 - index * 3),
    })),
  ];

  const places: Place[] = [];
  const menuItems: MenuItem[] = [];
  const priceEntries: PriceEntry[] = [];
  const reviews: Review[] = [];
  const crowdReports: CrowdReport[] = [];

  let menuCounter = 1;
  let priceCounter = 1;
  let reviewCounter = 1;
  let crowdCounter = 1;

  for (let pIndex = 0; pIndex < PLACE_SPECS.length; pIndex += 1) {
    const spec = PLACE_SPECS[pIndex];
    const placeStatus = spec.status ?? "active";
    const placeCreatedAt = isoDaysAgo(now, 75 - (pIndex % 15));

    places.push({
      id: spec.id,
      name: spec.name,
      category: spec.category,
      zone: spec.zone,
      address: spec.address,
      lat: spec.lat,
      lng: spec.lng,
      openingHours: spec.openingHours,
      status: placeStatus,
      isSeed: true,
      createdBy: SEED_USER_IDS[pIndex % SEED_USER_IDS.length],
      createdAt: placeCreatedAt,
    });

    // Menus & multi-week price history spanning ~10 weeks (up to 70 days ago)
    for (let mIndex = 0; mIndex < spec.menus.length; mIndex += 1) {
      const mSpec = spec.menus[mIndex];
      const menuId = `m-${spec.id}-${menuCounter}`;
      menuCounter += 1;

      menuItems.push({
        id: menuId,
        placeId: spec.id,
        name: mSpec.name,
        category: mSpec.category,
        status: "active",
        isSeed: true,
        createdBy: SEED_USER_IDS[(pIndex + mIndex) % SEED_USER_IDS.length],
        createdAt: placeCreatedAt,
      });

      const priceCount = mSpec.prices.length;
      const daySlotsByCount: Record<number, number[]> = {
        1: [5],
        2: [63, 4],
        3: [68, 34, 4],
        4: [69, 47, 24, 2],
      };
      const slots = daySlotsByCount[priceCount] ?? [68, 45, 22, 2];

      for (let prIndex = 0; prIndex < priceCount; prIndex += 1) {
        const jitter = (pIndex + mIndex + prIndex) % 6;
        const baseDaysAgo = slots[prIndex] - jitter;
        const daysAgo = Math.max(1, baseDaysAgo);
        const entryId = `pe-${priceCounter}`;
        priceCounter += 1;

        priceEntries.push({
          id: entryId,
          menuItemId: menuId,
          placeId: spec.id,
          userId: SEED_USER_IDS[(pIndex + mIndex + prIndex) % SEED_USER_IDS.length],
          price: mSpec.prices[prIndex],
          status: "active",
          isSeed: true,
          createdAt: isoDaysAgo(now, daysAgo, (mIndex + prIndex) % 8),
        });
      }
    }

    // Reviews
    for (const rSpec of spec.reviews) {
      const reviewId = `rev-${reviewCounter}`;
      reviewCounter += 1;
      const createdAt = isoDaysAgo(now, rSpec.daysAgo, 2);
      reviews.push({
        id: reviewId,
        placeId: spec.id,
        userId: rSpec.userId,
        portionRating: rSpec.portionRating,
        tasteRating: rSpec.tasteRating,
        cleanlinessRating: rSpec.cleanlinessRating,
        comment: rSpec.comment,
        tags: rSpec.tags,
        status: "active",
        isSeed: true,
        createdAt,
        updatedAt: createdAt,
      });
    }

    // Live crowd reports (within 90-minute live window)
    if (spec.liveCrowd) {
      for (let lcIndex = 0; lcIndex < spec.liveCrowd.length; lcIndex += 1) {
        const lc = spec.liveCrowd[lcIndex];
        crowdReports.push({
          id: `cr-${crowdCounter}`,
          placeId: spec.id,
          userId: SEED_USER_IDS[(pIndex + lcIndex) % SEED_USER_IDS.length],
          level: lc.level,
          isSeed: true,
          reportedAt: isoMinutesAgo(now, lc.minutesAgo),
        });
        crowdCounter += 1;
      }
    }

    // Historical crowd reports across weekdays/weekends and WIB hours 6..23
    if (placeStatus === "active") {
      const bias = spec.baseCrowdBias ?? 2;
      const hourSlots = [7, 9, 12, 13, 15, 18, 20, 22];
      // Add coverage across hours 6..23 WIB using place index offsets
      const extraHour = 6 + (pIndex % 18);
      const selectedHours = Array.from(new Set([...hourSlots, extraHour]));

      for (let hIndex = 0; hIndex < selectedHours.length; hIndex += 1) {
        const hour = selectedHours[hIndex];
        const isPeakHour = hour === 12 || hour === 13 || hour === 18 || hour === 19;
        const levelNum = isPeakHour ? Math.min(3, bias + 1) : bias;
        const level = (levelNum >= 1 && levelNum <= 3 ? levelNum : 2) as CrowdLevel;

        // Emit across two different weeks/days (daysAgo 2..15 covers both weekday & weekend)
        const dayOffsetA = 2 + ((pIndex + hIndex) % 7);
        const dayOffsetB = dayOffsetA + 7;

        for (const dayOffset of [dayOffsetA, dayOffsetB]) {
          crowdReports.push({
            id: `cr-${crowdCounter}`,
            placeId: spec.id,
            userId: SEED_USER_IDS[(pIndex + hIndex + dayOffset) % SEED_USER_IDS.length],
            level,
            isSeed: true,
            reportedAt: wibTimestampDaysAgo(now, dayOffset, hour, 10 + ((pIndex * 7) % 40)),
          });
          crowdCounter += 1;
        }
      }
    }
  }

  // Add flagged price entry and open moderation reports so /admin queue has live items
  const flaggedMenu = menuItems.find((m) => m.placeId === "p03");
  const flaggedPriceEntryId = `pe-${priceCounter}`;
  if (flaggedMenu) {
    priceEntries.push({
      id: flaggedPriceEntryId,
      menuItemId: flaggedMenu.id,
      placeId: "p03",
      userId: "seed-u4",
      price: 45000,
      status: "flagged",
      flagReason: "Harga menyimpang lebih dari 50% dari median riwayat harga aktif terbaru.",
      isSeed: true,
      createdAt: isoDaysAgo(now, 1, 3),
    });
  }

  const moderationReports: ModerationReport[] = [
    {
      id: "mr-1",
      targetType: "price_entry",
      targetId: flaggedPriceEntryId,
      reporterId: "seed-u1",
      reason: "Harga terlalu tinggi, kemungkinan salah ketik nominal nol berlebih.",
      status: "open",
      createdAt: isoDaysAgo(now, 1, 1),
    },
    {
      id: "mr-2",
      targetType: "place",
      targetId: "p33",
      reporterId: "seed-u2",
      reason: "Usulan tempat makan baru di area Banjarsari Timur untuk verifikasi admin.",
      status: "open",
      createdAt: isoDaysAgo(now, 2, 4),
    },
  ];

  return {
    users,
    currentUserId: null,
    places,
    menuItems,
    priceEntries,
    reviews,
    crowdReports,
    moderationReports,
  };
}
