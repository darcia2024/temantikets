import type { GameId } from "@/db/schema";
import type { PhotoName } from "./photos";

// Everything the member games are made of. No database here, so the rules can be tested alone.

export type ArcadeId = "kosakata" | "memori" | "terbang" | "koper";

export type GameInfo = {
  title: string;
  blurb: string;
  /** What has to happen for the points of the day. */
  goal: string;
  /** Most points this game gives in one day. */
  points: number;
  unit: string;
};

export const GAME_INFO: Record<Exclude<GameId, "absen">, GameInfo> = {
  terbang: {
    title: "Terbang ke Kairo",
    blurb: "Bawa pesawat lewat sela awan, dari Jakarta sampai Kairo.",
    goal: "Terbang 1.000 km",
    points: 1,
    unit: "km",
  },
  kata: {
    title: "Tebak Kata",
    blurb: "Satu kata baru tiap hari, enam kali coba.",
    goal: "Temukan katanya",
    points: 2,
    unit: "",
  },
  kuis: {
    title: "Kuis Mesir",
    blurb: "Lima soal baru tiap hari tentang Mesir dan perjalanan.",
    goal: "Benar 3 dapat 1 poin, benar semua 2 poin",
    points: 2,
    unit: "benar",
  },
  koper: {
    title: "Tumpuk Koper",
    blurb: "Jatuhkan koper pas di atas tumpukan.",
    goal: "Tumpuk 8 koper",
    points: 1,
    unit: "koper",
  },
  kosakata: {
    title: "Kosakata Kairo",
    blurb: "Pasangkan kata Arab Mesir dengan artinya.",
    goal: "Selesaikan satu babak",
    points: 1,
    unit: "nilai",
  },
  memori: {
    title: "Cari Pasangan",
    blurb: "Buka kartu dan temukan foto yang sama.",
    goal: "Buka semua pasangan",
    points: 1,
    unit: "nilai",
  },
};

/** Scores a phone can send. Higher than the top is not a real game. */
export const ARCADE: Record<ArcadeId, { max: number; need: number }> = {
  kosakata: { max: 100, need: 1 },
  memori: { max: 100, need: 1 },
  terbang: { max: 60_000, need: 1000 },
  koper: { max: 300, need: 8 },
};

/* ---------- days ---------- */

/** Days since 1 January 1970 of a "YYYY-MM-DD" date. */
export const dayNo = (ymd: string) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / 86_400_000);
export const ymdOf = (no: number) => new Date(no * 86_400_000).toISOString().slice(0, 10);
/** Monday of the week a day is in. */
export const weekStart = (ymd: string) => ymdOf(dayNo(ymd) - ((dayNo(ymd) + 3) % 7));

/** Days in a row up to today. Not having checked in yet today does not break the row. */
export function streakOf(days: string[], today: string): number {
  const set = new Set(days);
  let d = dayNo(today);
  if (!set.has(today)) d--;
  let n = 0;
  while (set.has(ymdOf(d))) {
    n++;
    d--;
  }
  return n;
}

/** Points for checking in as day `streak` of a row. Every seventh day is worth more. */
export const checkInPoints = (streak: number) => (streak > 0 && streak % 7 === 0 ? 3 : 1);

/* ---------- repeatable random ---------- */

export function seeded(seed: number) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ---------- album ---------- */

/** A trip in seven photos. Each one opens after a number of check-in days. */
export const ALBUM: { photo: PhotoName; days: number; title: string; text: string }[] = [
  { photo: "cgk", days: 1, title: "Soekarno-Hatta", text: "Titik berangkat hampir semua perjalanan ke Kairo." },
  { photo: "wing", days: 3, title: "Di atas awan", text: "Jakarta dan Kairo terpisah sekitar 9.000 km." },
  { photo: "arrivals", days: 6, title: "Bandara Kairo", text: "Kode bandaranya CAI. Di sini Mandub menjemput rombongan." },
  { photo: "skyline", days: 10, title: "Kota Kairo", text: "Kota di tepi Sungai Nil, dijuluki kota seribu menara." },
  { photo: "azhar", days: 15, title: "Masjid Al-Azhar", text: "Mulai dibangun tahun 970, jadi tujuan pelajar dari seluruh dunia." },
  { photo: "felucca", days: 21, title: "Felucca di Nil", text: "Perahu layar kayu tradisional, paling enak dinaiki menjelang magrib." },
  { photo: "pyramids", days: 30, title: "Piramida Giza", text: "Piramida Khufu sudah berumur lebih dari 4.500 tahun." },
];

/* ---------- quiz ---------- */

/** The first option is the right one; the order on screen is shuffled. */
type Question = { q: string; options: [string, string, string, string]; fact: string };

export const QUESTIONS: Question[] = [
  { q: "Sungai apa yang membelah Kota Kairo?", options: ["Nil", "Tigris", "Eufrat", "Yordan"], fact: "Sebagian besar penduduk Mesir tinggal di dekat Sungai Nil." },
  { q: "Apa mata uang Mesir?", options: ["Pound (gineh)", "Dinar", "Riyal", "Dirham"], fact: "Orang Mesir menyebutnya gineh, sering ditulis LE atau EGP." },
  { q: "Piramida terbesar di Giza dibangun untuk siapa?", options: ["Khufu", "Tutankhamun", "Ramses II", "Cleopatra"], fact: "Piramida Khufu juga dikenal sebagai Piramida Agung." },
  { q: "Tahun berapa Masjid Al-Azhar mulai dibangun?", options: ["970", "1250", "1517", "1805"], fact: "Masjid ini dibangun pada masa Dinasti Fatimiyah." },
  { q: "Apa kode bandara Kairo di tiket pesawat?", options: ["CAI", "CRO", "KAI", "EGC"], fact: "Di tiket Temantiket rutenya tertulis CGK-CAI." },
  { q: "Apa kode bandara Soekarno-Hatta?", options: ["CGK", "SUB", "DPS", "HLP"], fact: "CGK diambil dari Cengkareng." },
  { q: "Terusan Suez menghubungkan Laut Merah dengan laut apa?", options: ["Laut Tengah", "Laut Hitam", "Laut Arab", "Laut Kaspia"], fact: "Terusan Suez dibuka tahun 1869." },
  { q: "Apa isi utama kushari, makanan rakyat Mesir?", options: ["Nasi, makaroni, dan lentil", "Ikan bakar dan kentang", "Daging kambing dan kurma", "Telur dan keju"], fact: "Kushari disajikan dengan saus tomat dan bawang goreng." },
  { q: "Apa arti kata \"shukran\"?", options: ["Terima kasih", "Permisi", "Selamat pagi", "Sampai jumpa"], fact: "Jawabannya biasanya \"afwan\", artinya sama-sama." },
  { q: "Kamu bertanya \"bikam?\" di pasar. Apa yang kamu tanyakan?", options: ["Harganya berapa", "Jalannya ke mana", "Jam berapa sekarang", "Namanya siapa"], fact: "Kata ini paling sering dipakai waktu belanja." },
  { q: "Apa Khan el-Khalili di Kairo?", options: ["Pasar tua", "Stasiun metro", "Museum", "Jembatan"], fact: "Pasarnya dekat dengan Masjid Al-Husain dan Al-Azhar." },
  { q: "Bagian Mesir mana yang berada di Benua Asia?", options: ["Semenanjung Sinai", "Aswan", "Luksor", "Delta Nil"], fact: "Mesir berada di dua benua, Afrika dan Asia." },
  { q: "Kota pelabuhan Mesir mana yang didirikan Aleksander Agung?", options: ["Aleksandria", "Port Said", "Suez", "Damietta"], fact: "Orang Mesir menyebutnya Iskandariyah." },
  { q: "Ful medames dibuat dari apa?", options: ["Kacang fava", "Daging sapi", "Beras ketan", "Terung"], fact: "Ful adalah menu sarapan yang umum di Mesir." },
  { q: "Patung berbadan singa dan berkepala manusia di Giza namanya apa?", options: ["Sphinx", "Obelisk", "Anubis", "Kolosus"], fact: "Dalam bahasa Arab namanya Abu al-Haul." },
  { q: "Apa bahasa resmi Mesir?", options: ["Arab", "Inggris", "Prancis", "Turki"], fact: "Percakapan sehari-hari memakai dialek Mesir, atau ammiyah." },
  { q: "Ke arah mana Sungai Nil mengalir?", options: ["Ke utara", "Ke selatan", "Ke timur", "Ke barat"], fact: "Nil bermuara di Laut Tengah." },
  { q: "Apa warna bendera Mesir dari atas ke bawah?", options: ["Merah, putih, hitam", "Hijau, putih, merah", "Hitam, kuning, merah", "Merah, kuning, hijau"], fact: "Di tengahnya ada lambang elang Salahuddin." },
  { q: "Lembah Para Raja ada di dekat kota apa?", options: ["Luksor", "Kairo", "Aleksandria", "Suez"], fact: "Makam Tutankhamun ditemukan di sana tahun 1922." },
  { q: "Bendungan besar di Mesir selatan ada di kota apa?", options: ["Aswan", "Giza", "Tanta", "Fayoum"], fact: "Danau buatan di belakangnya bernama Danau Nasser." },
  { q: "Gunung Sinai juga dikenal dengan nama apa?", options: ["Jabal Musa", "Jabal Nur", "Jabal Uhud", "Jabal Rahmah"], fact: "Banyak pengunjung mendaki malam hari untuk melihat matahari terbit." },
  { q: "Siapa yang membangun Benteng Kairo (Citadel)?", options: ["Salahuddin al-Ayyubi", "Napoleon", "Ramses II", "Harun al-Rasyid"], fact: "Pembangunannya dimulai pada abad ke-12." },
  { q: "VOA itu singkatan dari apa?", options: ["Visa on Arrival", "Visa of Asia", "Valid on Airport", "Visit Online Agent"], fact: "Visanya diurus saat tiba di bandara tujuan." },
  { q: "Apa kepanjangan OTB dalam urusan penerbangan?", options: ["OK to Board", "On Time Boarding", "Open Ticket Booking", "Over the Border"], fact: "OK to Board memberi tahu maskapai bahwa penumpang boleh naik." },
  { q: "Hari apa saja akhir pekan resmi di Mesir?", options: ["Jumat dan Sabtu", "Sabtu dan Minggu", "Kamis dan Jumat", "Hanya Minggu"], fact: "Hari kerja di Mesir umumnya mulai hari Minggu." },
  { q: "Karkadeh, minuman merah khas Mesir, dibuat dari apa?", options: ["Bunga rosela", "Buah delima", "Semangka", "Kayu manis"], fact: "Karkadeh bisa diminum panas atau dingin." },
  { q: "Orang Mesir menyebut negaranya apa dalam percakapan sehari-hari?", options: ["Masr", "Misra", "Egipto", "Kemet"], fact: "Kairo juga sering disebut Masr." },
  { q: "Siapa panglima yang memimpin pembukaan Mesir pada masa Umar bin Khattab?", options: ["Amr bin Ash", "Khalid bin Walid", "Saad bin Abi Waqqash", "Tariq bin Ziyad"], fact: "Ia juga membangun masjid yang memakai namanya di Fustat." },
  { q: "Apa nama tulisan bergambar Mesir kuno?", options: ["Hieroglif", "Kuneiform", "Kanji", "Pallawa"], fact: "Batu Rosetta membantu para ahli membacanya." },
  { q: "Kota Mesir mana yang terkenal untuk menyelam di Laut Merah?", options: ["Hurghada", "Aswan", "Tanta", "Asyut"], fact: "Sharm el-Sheikh juga tujuan menyelam yang terkenal." },
  { q: "\"Eish baladi\" di Mesir itu apa?", options: ["Roti", "Es krim", "Sup", "Kue kering"], fact: "Kata eish juga berarti hidup, karena roti makanan pokok." },
  { q: "Imam mazhab yang makamnya ada di Kairo?", options: ["Imam Syafi'i", "Imam Malik", "Imam Abu Hanifah", "Imam Ahmad"], fact: "Beliau wafat di Mesir tahun 204 Hijriah." },
  { q: "Power bank sebaiknya ditaruh di mana waktu terbang?", options: ["Tas kabin", "Koper bagasi", "Dititipkan ke kru", "Di mana saja"], fact: "Baterai litium cadangan tidak boleh masuk bagasi tercatat." },
  { q: "Berapa batas cairan per wadah di tas kabin penerbangan internasional dari Jakarta?", options: ["100 ml", "250 ml", "500 ml", "1 liter"], fact: "Cairan yang lebih besar masuk koper bagasi." },
  { q: "Umumnya paspor harus masih berlaku minimal berapa lama saat berangkat?", options: ["6 bulan", "1 bulan", "2 minggu", "3 tahun"], fact: "Cek tanggal habis paspormu jauh sebelum pesan tiket." },
  { q: "Saat musim dingin, jam di Kairo berapa jam di belakang Jakarta?", options: ["5 jam", "2 jam", "7 jam", "9 jam"], fact: "Saat Mesir memakai waktu musim panas, selisihnya jadi 4 jam." },
  { q: "Apa arti \"yemin\" saat memberi arah ke sopir?", options: ["Kanan", "Kiri", "Lurus", "Berhenti"], fact: "Kiri adalah shemal, lurus adalah ala tul." },
  { q: "Apa nama perahu layar tradisional di Sungai Nil?", options: ["Felucca", "Gondola", "Pinisi", "Sampan"], fact: "Felucca berlayar tanpa mesin, hanya dengan angin." },
  { q: "Topeng emas Tutankhamun adalah peninggalan dari peradaban apa?", options: ["Mesir Kuno", "Romawi", "Persia", "Yunani"], fact: "Topeng itu beratnya lebih dari 10 kilogram." },
  { q: "Apa arti \"ma'lesh\" yang sering diucapkan orang Mesir?", options: ["Tidak apa-apa, maaf ya", "Cepat sedikit", "Mahal sekali", "Saya lapar"], fact: "Dipakai untuk minta maaf ringan atau menenangkan." },
];

export const QUIZ_SIZE = 5;

/** Five questions for one customer and day. Nothing repeats until every question has been used. */
export function quizFor(customerId: number, day: number) {
  const order = shuffle(QUESTIONS.map((_, i) => i), seeded(customerId * 7919));
  const start = (day * QUIZ_SIZE) % QUESTIONS.length;
  return Array.from({ length: QUIZ_SIZE }, (_, i) => {
    const item = QUESTIONS[order[(start + i) % QUESTIONS.length]];
    const options = shuffle(item.options, seeded(customerId * 31 + day * 131 + i));
    return { q: item.q, options, answer: options.indexOf(item.options[0]), fact: item.fact };
  });
}

export const quizPoints = (right: number) => (right >= QUIZ_SIZE ? 2 : right >= 3 ? 1 : 0);

/* ---------- word of the day ---------- */

export const WORDS = [
  "KAIRO", "KOPER", "TIKET", "GURUN", "PASIR", "KURMA", "ASWAN", "SINAI", "KANAL", "PILOT",
  "KABIN", "HOTEL", "MESIR", "KUBAH", "KITAB", "KAMUS", "PUASA", "SAHUR", "FAJAR", "RINDU",
  "PASAR", "KEBAB", "RIYAL", "DINAR", "BENUA", "PULAU", "KAPAL", "SINGA", "DELTA", "TERAS",
  "SENJA", "MALAM", "JALAN", "PINTU", "RUMAH", "TEMAN", "BATIK", "UMRAH", "KURSI", "RESMI",
  "ANGIN", "PETIR", "BULAN", "SURAT", "KELAS", "GELAR", "PANAS", "SUNAH", "JUMAT", "SABTU",
] as const;
export const WORD_TRIES = 6;

/** The same word for everybody on a day, so friends can compare. */
export function wordFor(day: number): string {
  const round = Math.floor(day / WORDS.length);
  return shuffle(WORDS, seeded(round + 4021))[day % WORDS.length];
}

export type Mark = "pas" | "ada" | "tidak";

/** Right place, elsewhere in the word, or not in it. A letter is never counted twice. */
export function markGuess(guess: string, word: string): Mark[] {
  const marks: Mark[] = [...guess].map((c, i) => (c === word[i] ? "pas" : "tidak"));
  const rest = [...word].filter((c, i) => guess[i] !== c);
  [...guess].forEach((c, i) => {
    if (marks[i] === "pas") return;
    const at = rest.indexOf(c);
    if (at >= 0) {
      marks[i] = "ada";
      rest.splice(at, 1);
    }
  });
  return marks;
}

/* ---------- Egyptian Arabic ---------- */

export const VOCAB = [
  { ar: "شكراً", say: "shukran", id: "terima kasih" },
  { ar: "بكام؟", say: "bikam", id: "harganya berapa" },
  { ar: "فين؟", say: "fein", id: "di mana" },
  { ar: "عايز", say: "'ayez", id: "mau" },
  { ar: "مطار", say: "matar", id: "bandara" },
  { ar: "مية", say: "mayya", id: "air" },
  { ar: "عيش", say: "'eish", id: "roti" },
  { ar: "يمين", say: "yemin", id: "kanan" },
  { ar: "شمال", say: "shemal", id: "kiri" },
  { ar: "على طول", say: "'ala tul", id: "lurus terus" },
  { ar: "دلوقتي", say: "dilwa'ti", id: "sekarang" },
  { ar: "بكرة", say: "bokra", id: "besok" },
  { ar: "النهارده", say: "ennaharda", id: "hari ini" },
  { ar: "كويس", say: "kwayyis", id: "bagus" },
  { ar: "غالي", say: "ghali", id: "mahal" },
  { ar: "رخيص", say: "rekhis", id: "murah" },
  { ar: "باسبور", say: "basbor", id: "paspor" },
  { ar: "شنطة", say: "shanta", id: "tas" },
  { ar: "عربية", say: "'arabeyya", id: "mobil" },
  { ar: "هنا", say: "hena", id: "di sini" },
  { ar: "فلوس", say: "fulus", id: "uang" },
  { ar: "أيوه", say: "aywa", id: "iya" },
  { ar: "لأ", say: "la'", id: "tidak" },
  { ar: "معلش", say: "ma'lesh", id: "tidak apa-apa" },
  { ar: "خلاص", say: "khalas", id: "sudah selesai" },
  { ar: "كتير", say: "ketir", id: "banyak" },
  { ar: "شوية", say: "shwayya", id: "sedikit" },
  { ar: "صباح الخير", say: "sabah el-kheir", id: "selamat pagi" },
  { ar: "تذكرة", say: "tazkara", id: "tiket" },
  { ar: "شقة", say: "sha''a", id: "apartemen" },
];