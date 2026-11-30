/**
 * Indonesian Speech Naturalizer & Pronunciation Engine
 * Ensures Indonesian TTS (Google GTX / OpenAI / Web Speech / Android TTS)
 * ALWAYS pronounces brand names, business terms, ALL-CAPS words (like CYBERMEDIA),
 * currency, abbreviations, versions, and acronyms smoothly and naturally in Bahasa Indonesia
 * — NEVER awkwardly spelling readable words letter-by-letter!
 */

/**
 * Genuine letter-by-letter acronyms that SHOULD be spelled out cleanly in Indonesian.
 * Every other ALL-CAPS word with vowels (like CYBERMEDIA, NUSANTARA, DIGITAL, MANDIRI)
 * will be converted into readable spoken words so TTS never spells them letter-by-letter.
 */
const LETTER_ACRONYMS: Record<string, string> = {
  WACRM: "W A C R M",
  AI: "A I",
  CRM: "C R M",
  ERP: "E R P",
  POS: "P O S",
  UMKM: "U M K M",
  SKU: "S K U",
  HPP: "H P P",
  SEO: "S E O",
  QR: "Q R",
  COD: "C O D",
  DP: "D P",
  MOU: "M O U",
  RAB: "R A B",
  SPK: "S P K",
  GRC: "G R C",
  API: "A P I",
  APK: "A P K",
  USB: "U S B",
  OTG: "O T G",
  EDC: "E D C",
  PDF: "P D F",
  CSV: "C S V",
  SLA: "S L A",
  KPI: "K P I",
  HRD: "H R D",
  BPJS: "B P J S",
  NPWP: "N P W P",
  PPN: "P P N",
  PPH: "P P H",
  SPT: "S P T",
  PSAK: "P S A K",
  COA: "C O A",
  PO: "P O",
  GRN: "G R N",
  BOM: "B O M",
  ROP: "R O P",
  EOQ: "E O Q",
  VIP: "V I P",
  PIC: "P I C",
  FAQ: "F A Q",
  PT: "P T",
  CV: "C V",
  UD: "U D",
  TB: "T B",
  PD: "P D",
  OTP: "O T P",
  PIN: "P I N",
  SOP: "S O P",
  NIK: "N I K",
  KTP: "K T P",
  SIUP: "S I U P",
  NIB: "N I B",
  HQ: "H Q",
  CS: "C S",
  ID: "I D",
  URL: "U R L",
  PWA: "P W A",
  APKX: "A P K",
  KUR: "K U R",
  THR: "T H R",
  TER: "T E R",
  PBB: "P B B",
  UU: "U U",
  PDP: "P D P",
};

/**
 * Pronounced acronyms, brand compounds, and English/tech loanwords naturalized for Indonesian TTS.
 * Ordered from multi-word phrases -> specific compounds -> single words.
 */
type SpeechReplacement = string | ((match: string, p1: string) => string);

const PHRASE_AND_BRAND_REPLACEMENTS: Array<[RegExp, SpeechReplacement]> = [
  // Multi-word compounds & brand names (READ AS WORDS, NEVER SPELLED!)
  [/\bwacrm\b/gi, "W A C R M"],
  [/\bcyber\s*media\b/gi, "Saiber Media"],
  [/\bcyber\s*tech\b/gi, "Saiber Tek"],
  [/\bcyber\s*net\b/gi, "Saiber Net"],
  [/\bcyber\s*security\b/gi, "Saiber Sekuriti"],
  [/\bcyber\s*digital\b/gi, "Saiber Digital"],
  [/\bcyber([a-z]{3,})\b/gi, (_m, tail: string) => `Saiber ${toReadableWord(tail)}`],
  [/\bcyber\b/gi, "Saiber"],

  [/\bwhatsapp\s+cloud\s+api\b/gi, "Wotsap Klaud A P I"],
  [/\bmeta\s+whatsapp\b/gi, "Meta Wotsap"],
  [/\bsystem\s+user\s+access\s+token\b/gi, "token akses sistem"],
  [/\bphone\s+number\s+id\b/gi, "I D nomor telepon"],
  [/\bwaba\s+id\b/gi, "I D Waba"],
  [/\bwaba\b/gi, "Waba"],
  [/\bmicro[-\s]?usb\b/gi, "Mikro U S B"],
  [/\busb[-\s]?c\b/gi, "U S B C"],
  [/\bairprint\b/gi, "Erprint"],
  [/\blaserjet\b/gi, "Laser Jet"],
  [/\binkjet\b/gi, "Ink Jet"],
  [/\/slash\b/gi, "garis miring"],
  [/\bapprove\b/gi, "disetujui"],
  [/\bgenerator\b/gi, "pembuat otomatis"],
  [/\bevolution\s+api\b/gi, "Evolusyen A P I"],
  [/\bpublisher\s+hq\b/gi, "Kantor Pusat Penerbit"],
  [/\bsuper\s+admin\b/gi, "Super Admin"],
  [/\benterprise\s+ai\s+suite\b/gi, "Enterprais A I Suit"],
  [/\bsovereign\s+corporate\b/gi, "Soveren Korporat"],
  [/\bgrowth\s+pro\b/gi, "Grot Pro"],
  [/\bstarter\s+umkm\b/gi, "Starter U M K M"],
  [/\bcommercial\s+os\b/gi, "Komersial O S"],
  [/\bfraud\s+sentinel\b/gi, "Penjaga Anti Penipuan"],
  [/\bself[-\s]?healing\b/gi, "perbaikan otomatis"],
  [/\bauto[-\s]?reply\b/gi, "balas otomatis"],
  [/\bauto[-\s]?pilot\b/gi, "mode otomatis penuh"],
  [/\bzero[-\s]?click\b/gi, "otomatis tanpa klik"],
  [/\bfollow[-\s]?up\b/gi, "tindak lanjut"],
  [/\bcross[-\s]?sell\b/gi, "penawaran silang"],
  [/\bup[-\s]?sell\b/gi, "penawaran paket lebih tinggi"],
  [/\bwhite[-\s]?label\b/gi, "merek pribadi"],
  [/\blicense\s+key\b/gi, "kunci lisensi"],
  [/\bgrace\s+period\b/gi, "masa tenggang"],
  [/\bstock\s+opname\b/gi, "stok opname"],
  [/\blow\s+stock\b/gi, "stok menipis"],
  [/\bmaster\s+data\b/gi, "data utama"],
  [/\bquick\s+repl(?:y|ies)\b/gi, "balasan cepat"],
  [/\bsign[-\s]?in\b/gi, "masuk akun"],
  [/\bsign[-\s]?up\b/gi, "daftar akun"],
  [/\blog[-\s]?in\b/gi, "masuk akun"],
  [/\blog[-\s]?out\b/gi, "keluar akun"],
  [/\bcheck[-\s]?out\b/gi, "pembayaran pesanan"],
  [/\bhard\s+refresh\b/gi, "muat ulang paksa"],
  [/\bmulti[-\s]?agent\b/gi, "multi agen"],
  [/\bmulti[-\s]?tenant\b/gi, "multi penyewa"],
  [/\bmulti[-\s]?edition\b/gi, "multi edisi"],
  [/\breal[-\s]?time\b/gi, "waktu nyata"],
  [/\bnon[-\s]?stop\b/gi, "tanpa henti"],

  // Pronounced syllabic acronyms & social platforms (READ AS WORDS!)
  [/\bqris\b/gi, "Kuris"],
  [/\bbumdes\b/gi, "Bumdes"],
  [/\bfifo\b/gi, "Fifo"],
  [/\blifo\b/gi, "Lifo"],
  [/\bswot\b/gi, "Swot"],
  [/\broas\b/gi, "Roas"],
  [/\bwhatsapp\b/gi, "Wotsap"],
  [/\bwa\b/gi, "Wotsap"],
  [/\byoutube\b/gi, "Yutub"],
  [/\byt\b/gi, "Yutub"],
  [/\binstagram\b/gi, "Instagram"],
  [/\big\b/gi, "Instagram"],
  [/\bfacebook\b/gi, "Fesbuk"],
  [/\bfb\b/gi, "Fesbuk"],
  [/\btiktok\b/gi, "Tiktok"],
  [/\bmessenger\b/gi, "Mesenjer"],
  [/\bshopee\b/gi, "Sopi"],
  [/\bgoogle\b/gi, "Gugel"],
  [/\bopenai\b/gi, "Open A I"],
  [/\bbluetooth\b/gi, "Blutut"],
  [/\bwi[-\s]?fi\b/gi, "Waifai"],
  [/\bcloud\b/gi, "Klaud"],
  [/\bexcel\b/gi, "Eksel"],

  // Business / Tech English words naturalized cleanly for Indonesian voice
  [/\benterprise\b/gi, "Enterprais"],
  [/\bsovereign\b/gi, "Soveren"],
  [/\bcorporate\b/gi, "Korporat"],
  [/\bworkspace\b/gi, "ruang kerja"],
  [/\bdashboard\b/gi, "dasbor"],
  [/\bomnichannel\b/gi, "omni cenel"],
  [/\binvoice\b/gi, "faktur"],
  [/\bbroadcast\b/gi, "siaran pesan"],
  [/\bscanner\b/gi, "pemindai"],
  [/\bpayroll\b/gi, "penggajian"],
  [/\bpipeline\b/gi, "alur prospek"],
  [/\bforecasting\b/gi, "prediksi"],
  [/\bforecast\b/gi, "prediksi"],
  [/\bfeedback\b/gi, "masukan"],
  [/\btemplate\b/gi, "templet"],
  [/\bcashflow\b/gi, "arus kas"],
  [/\bonline\b/gi, "onlain"],
  [/\boffline\b/gi, "oflain"],
  [/\bupdate\b/gi, "pembaruan"],
  [/\bupgrade\b/gi, "tingkatkan paket"],
  [/\bdowngrade\b/gi, "turunkan paket"],
  [/\btrial\b/gi, "masa coba"],
  [/\bvoucher\b/gi, "vocer"],
  [/\bbundling\b/gi, "paket hemat"],
  [/\bbundle\b/gi, "paket hemat"],
  [/\brestock\b/gi, "tambah stok"],
  [/\brefund\b/gi, "pengembalian dana"],
  [/\bexpired\b/gi, "kedaluwarsa"],
  [/\bsuspended\b/gi, "ditangguhkan"],
  [/\bsuspend\b/gi, "penangguhan"],
  [/\bthermal\b/gi, "termal"],
  [/\bprinter\b/gi, "printer"],
  [/\bdriver\b/gi, "draiver"],
  [/\bwebsite\b/gi, "situs web"],
  [/\bwebhook\b/gi, "web huk"],
  [/\bchat\b/gi, "pesan"],
  [/\binbox\b/gi, "kotak masuk"],
  [/\boutbound\b/gi, "pesan keluar"],
  [/\binbound\b/gi, "pesan masuk"],
  [/\bleads\b/gi, "calon pelanggan"],
  [/\blead\b/gi, "calon pelanggan"],
  [/\borderan\b/gi, "pesanan"],
  [/\border\b/gi, "pesanan"],
  [/\bdeadline\b/gi, "tenggat waktu"],
  [/\breminder\b/gi, "pengingat"],
  [/\bmargin\b/gi, "marjin"],
  [/\brevenue\b/gi, "pendapatan"],
  [/\bprofit\b/gi, "keuntungan"],
  [/\bcreative\b/gi, "kreatif"],
  [/\bagency\b/gi, "agensi"],
  [/\bdesign\b/gi, "desain"],
  [/\bnetwork\b/gi, "jaringan"],
  [/\bsolution\b/gi, "solusi"],
  [/\bsolutions\b/gi, "solusi"],
  [/\btechnology\b/gi, "teknologi"],
  [/\bservice\b/gi, "layanan"],
  [/\bservices\b/gi, "layanan"],
  [/\bstore\b/gi, "toko"],
  [/\bshop\b/gi, "toko"],
  [/\bmarket\b/gi, "pasar"],
  [/\bmarketing\b/gi, "pemasaran"],
  [/\bbranding\b/gi, "jenama"],
  [/\bhosting\b/gi, "hosting"],
  [/\bdomain\b/gi, "domain"],
  [/\bsupport\b/gi, "dukungan"],
  [/\bfeature\b/gi, "fitur"],
  [/\bfeatures\b/gi, "fitur"],
  [/\bsetting\b/gi, "pengaturan"],
  [/\bsettings\b/gi, "pengaturan"],
  [/\bprofile\b/gi, "profil"],
  [/\baccount\b/gi, "akun"],
  [/\bpassword\b/gi, "kata sandi"],
  [/\bbilling\b/gi, "tagihan"],
  [/\bpayment\b/gi, "pembayaran"],
  [/\bshipping\b/gi, "pengiriman"],
  [/\btracking\b/gi, "pelacakan"],
  [/\bcustomer\b/gi, "pelanggan"],
  [/\bclient\b/gi, "klien"],
  [/\bpartner\b/gi, "mitra"],
  [/\bvendor\b/gi, "pemasok"],
  [/\bsupplier\b/gi, "pemasok"],
  [/\bwarehouse\b/gi, "gudang"],
  [/\baccounting\b/gi, "akuntansi"],
  [/\banalytics\b/gi, "analitik"],
  [/\baudit\b/gi, "audit"],
  [/\bmobile\b/gi, "ponsel"],
  [/\bdesktop\b/gi, "komputer"],
  [/\btablet\b/gi, "tablet"],

  // Business notation & Indonesian shorthand
  [/\bb2b\b/gi, "B dua B"],
  [/\bb2c\b/gi, "B dua C"],
  [/\bf\s*&\s*b\b/gi, "F dan B"],
  [/\b24\s*\/\s*7\b/g, "dua puluh empat jam non stop"],
  [/\bs\s*\/\s*d\b/gi, "sampai dengan"],
  [/\bdgn\b/gi, "dengan"],
  [/\byg\b/gi, "yang"],
  [/\butk\b/gi, "untuk"],
  [/\btdk\b/gi, "tidak"],
  [/\bdll\.?\b/gi, "dan lain-lain"],
  [/\bdsb\.?\b/gi, "dan sebagainya"],
  [/\bdst\.?\b/gi, "dan seterusnya"],
  [/\btgl\.?\b/gi, "tanggal"],
  [/\bjml\.?\b/gi, "jumlah"],
  [/\bbln\.?\b/gi, "bulan"],
  [/\bthn\.?\b/gi, "tahun"],
  [/\bpcs\b/gi, "buah"],
  [/\b(\d+)\s*mm\b/gi, "$1 milimeter"],
  [/\b(\d+)\s*cm\b/gi, "$1 sentimeter"],
  [/\b(\d+)\s*kg\b/gi, "$1 kilogram"],
  [/\b(\d+)\s*gr\b/gi, "$1 gram"],
  [/\b(\d+)\s*ltr\b/gi, "$1 liter"],
  [/\bm2\b/gi, "meter persegi"],
];

function toReadableWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Splits glued CamelCase or ALL-CAPS Indonesian/English business compounds
 * (e.g., MEDIAJAYA -> Media Jaya, DIGITALPRO -> Digital Pro) so TTS reads them naturally.
 */
function splitKnownCompoundAllCaps(token: string): string {
  const upper = token.toUpperCase();
  // Whole dictionary words that should NEVER be split into sub-parts
  const wholeWords = new Set([
    "INDONESIA",
    "INDONESIAN",
    "MULTIMEDIA",
    "SUPERMARKET",
    "TEKNOLOGI",
    "KOMUNIKASI",
    "NUSANTARA",
    "DIGITAL",
    "MANDIRI",
    "SEJAHTERA",
    "INTERNASIONAL",
    "PROFESIONAL",
  ]);
  if (wholeWords.has(upper)) {
    return toReadableWord(upper);
  }
  const knownParts = [
    "MEDIA",
    "DIGITAL",
    "NUSANTARA",
    "MANDIRI",
    "JAYA",
    "BERKAH",
    "SENTOSA",
    "ABADI",
    "MAKMUR",
    "SEJAHTERA",
    "PRATAMA",
    "UTAMA",
    "PERKASA",
    "KARYA",
    "GRAHA",
    "SOLUSI",
    "TEKNOLOGI",
    "KREATIF",
    "STUDIO",
    "GROUP",
    "GRUP",
    "TECH",
    "NET",
    "SOFT",
    "DATA",
    "INFO",
    "MULTI",
    "SUPER",
    "GLOBAL",
    "SMART",
    "FAST",
    "PRO",
    "PLUS",
  ];

  for (const prefix of knownParts) {
    if (upper.startsWith(prefix) && upper.length >= prefix.length + 3) {
      const rest = upper.slice(prefix.length);
      if (/[AEIOU]/.test(rest)) {
        const left = prefix === "TECH" ? "Tek" : toReadableWord(prefix);
        const right = rest === "TECH" ? "Tek" : toReadableWord(rest);
        return `${left} ${right}`;
      }
    }
  }
  return toReadableWord(token);
}

/**
 * Normalizes any text into natural, fluent spoken Bahasa Indonesia ready for TTS.
 * - Converts currency (`Rp 1.500.000` -> `1.500.000 rupiah`)
 * - Converts percentages (`12%` -> `12 persen`), versions (`v5.3.5` -> `versi 5 titik 3 titik 5`),
 *   countdowns (`H-7` -> `H minus 7`), arrows (`->` -> `menjadi`), ampersands (`&` -> `dan`)
 * - Prevents ALL-CAPS words like `CYBERMEDIA`, `NUSANTARA`, `ENTERPRISE` from being spelled letter-by-letter
 * - Preserves clear spacing ONLY for genuine letter-by-letter Indonesian acronyms (`U M K M`, `A I`, `A P I`, etc.)
 */
export function naturalizeIndonesianSpeechText(raw: string, maxChars?: number): string {
  if (!raw || typeof raw !== "string") return "";

  let text = raw
    // Strip URLs first so domain punctuation doesn't confuse TTS
    .replace(/https?:\/\/\S+/gi, "tautan di layar")
    // Normalize arrows & separators into spoken pauses/connectors
    .replace(/\s*(?:->|→|=>)\s*/g, " menjadi ")
    .replace(/\s*↔\s*/g, " dan ")
    .replace(/\s*·\s*/g, ", ")
    .replace(/\s*\|\s*/g, ", ")
    .replace(/\s*&\s*/g, " dan ")
    // Strip markdown formatting & decorative emojis
    .replace(/[*_`~#>[\]()]/g, " ")
    .replace(/[🔒🔓🎙️🔊✨🚀🎉👍👎⚠️✅❌💡📊📈📉💬🤖📱📝🔑💼⏳🖨️🛡️👤●○✓]/g, " ");

  // Version numbers (v5.3.5 -> versi 5 titik 3 titik 5)
  text = text.replace(/\bv(\d+(?:\.\d+)+)\b/gi, (_m, ver: string) => {
    return `versi ${ver.split(".").join(" titik ")}`;
  });

  // Countdown labels (H-14 -> H minus 14, H+3 -> H plus 3)
  text = text.replace(/\bH\s*-\s*(\d+)\b/g, "H minus $1");
  text = text.replace(/\bH\s*\+\s*(\d+)\b/g, "H plus $1");

  // Currency: "Rp 1.500.000" / "IDR 499.000" -> "1.500.000 rupiah" (natural Indonesian order!)
  text = text.replace(/\b(?:Rp\.?|IDR)\s*(\d[\d.,]*)/gi, (_m, num: string) => {
    const cleanNum = num.replace(/[.,]+$/, "");
    return `${cleanNum} rupiah`;
  });

  // Percentages: "99.95%" -> "99 koma 95 persen", "12%" -> "12 persen"
  text = text.replace(/(\d+)[.,](\d+)\s*%/g, "$1 koma $2 persen");
  text = text.replace(/(\d+)\s*%/g, "$1 persen");

  // Naturalize slashes between Indonesian words ("aktif/nonaktif" -> "aktif atau nonaktif")
  text = text.replace(/([A-Za-z]{2,})\/([A-Za-z]{2,})/g, "$1 atau $2");

  // Normalize Indonesian business entity prefixes with trailing dots ("PT." -> "P T", "CV." -> "C V", "UD." -> "U D")
  // so TTS never inserts an awkward full-stop pause right after PT./CV.
  text = text
    .replace(/\bPT\.\s*/gi, "P T ")
    .replace(/\bCV\.\s*/gi, "C V ")
    .replace(/\bUD\.\s*/gi, "U D ");

  // Apply explicit phrase, brand, compound, and loanword replacements
  for (const [pattern, replacement] of PHRASE_AND_BRAND_REPLACEMENTS) {
    text =
      typeof replacement === "function"
        ? text.replace(pattern, replacement)
        : text.replace(pattern, replacement);
  }

  // Handle remaining uppercase tokens:
  // 1) Genuine letter acronyms in LETTER_ACRONYMS -> spaced letters ("UMKM" -> "U M K M", "API" -> "A P I")
  // 2) ALL-CAPS readable words (>= 4 chars with a vowel, like CYBERMEDIA / BOJONEGORO / INFO / NUSANTARA) -> Title Case word!
  // 3) 2-5 letter consonant-only ALL-CAPS initialisms (e.g., MBC, BCA, BNI, BRI, PLN, JNE, JNT) -> spaced letters ("M B C")
  text = text.replace(/\b([A-Z]{2,})\b/g, (token) => {
    if (LETTER_ACRONYMS[token]) {
      return LETTER_ACRONYMS[token];
    }
    if (token.length >= 4 && /[AEIOU]/.test(token)) {
      return splitKnownCompoundAllCaps(token);
    }
    // 2-5 letter pure-consonant initialisms (no vowels, e.g. MBC, BCA, BNI, PLN, JNE) -> spaced letters
    if (token.length >= 2 && token.length <= 5 && !/[AEIOU]/.test(token)) {
      return token.split("").join(" ");
    }
    // 2-3 letter unknown uppercase with vowels that are normal words ("DAN", "ATAU", "INI", "ITU", "ADA")
    if (
      /^(?:DAN|ATAU|INI|ITU|ADA|BISA|DARI|YANG|KAK|PAK|IBU|MAS|MBA|NON|PRO|MAX|MIN|OFF|ON|NEW|HOT|TOP|FIT|SET|KEY|APP|WEB|BIO|GEO|ECO|NEO)$/i.test(
        token,
      )
    ) {
      return token.toLowerCase();
    }
    return token;
  });

  // Also ensure mixed-case "PPh" is pronounced clearly
  text = text.replace(/\bPPh\b/g, "P P H");
  text = text.replace(/\bMoU\b/g, "M O U");

  // Final cleanup: preserve Indonesian letters, digits, thousand separators (1.500.000), and natural pause punctuation
  text = text
    .replace(/[^\p{L}\p{N}\s.,!?;:]/gu, " ")
    .replace(/\s*([!?;:])\s*/g, "$1 ")
    .replace(/(?<!\d)\s*([.,])\s*(?!\d)/g, "$1 ")
    .replace(/(\d)([.,])\s+(?=\d)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

  if (typeof maxChars === "number" && maxChars > 0 && text.length > maxChars) {
    text = text.slice(0, maxChars).trim();
  }

  return text;
}
