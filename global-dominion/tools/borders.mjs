// Global Dominion — historical border rules (build-time only).
// Every admin-1 unit of Natural Earth belongs to a modern country (adm0). For each scenario
// we map modern countries to scenario tags, then apply rule overrides on admin-1 units,
// optionally restricted by a geometric predicate (lon/lat ranges or a polygon) that is
// evaluated per raster cell. The build bakes the result into every province, so the game
// never evaluates these rules at runtime.
//
// Rule format: [tag, 'ISO:Name1|Name2' or 'ISO:*', predicate?]
// Predicate: {lon:[min,max]}, {lat:[min,max]}, {poly:[[lon,lat],...]}, {not:pred}, {any:[preds]}

// Non-sovereign entities -> modern sovereign (used by every scenario as a base).
export const MODERN_SOV = {
  ESB: 'GBR', WSB: 'GBR', GIB: 'GBR', JEY: 'GBR', GGY: 'GBR', IMN: 'GBR', TCA: 'GBR', MSR: 'GBR', AIA: 'GBR',
  VGB: 'GBR', CYM: 'GBR', BMU: 'GBR', SHN: 'GBR', IOT: 'GBR', SGS: 'GBR', FLK: 'GBR', PCN: 'GBR',
  MAF: 'FRA', BLM: 'FRA', SPM: 'FRA', NCL: 'FRA', PYF: 'FRA', WLF: 'FRA', ATF: 'FRA', CLP: 'FRA',
  SXM: 'NLD', CUW: 'NLD', ABW: 'NLD', GRL: 'DNK', FRO: 'DNK', ALD: 'FIN', HKG: 'CHN', MAC: 'CHN',
  PRI: 'USA', VIR: 'USA', GUM: 'USA', ASM: 'USA', MNP: 'USA', UMI: 'USA', USG: 'USA',
  NFK: 'AUS', HMD: 'AUS', IOA: 'AUS', CSI: 'AUS', ATC: 'AUS', COK: 'NZL', NIU: 'NZL',
  KAB: 'KAZ', KAS: 'IND', CNM: 'CYP', SPI: 'CHL', BRT: 'EGY', SAH: 'MAR',
  ATA: null, PGA: null, SCR: null, BJN: null, SER: null, BRI: null,
};

// Natural Earth "nationality" used for cores / releasables. Dependencies keep their own
// identity (Greenland, Puerto Rico...) except the tiny ones folded into their sovereign.
export const NAT_FOLD = {
  ESB: 'CYP', WSB: 'CYP', CNM: 'CYP', USG: 'CUB', KAB: 'KAZ', KAS: 'IND', SPI: 'CHL', BRT: 'SDN',
  UMI: 'USA', HMD: 'AUS', IOA: 'AUS', CSI: 'AUS', ATC: 'AUS', CLP: 'FRA', ATF: 'FRA', SGS: 'FLK',
  PCN: 'PYF', JEY: 'GBR', GGY: 'GBR', IMN: 'GBR', ALD: 'FIN', MAF: 'FRA', BLM: 'FRA', SXM: 'NLD',
};

const BRITISH_COLONIES_1936 = 'CYP CYN CNM MLT GIB SDN SDS KEN UGA TZA MWI ZMB ZWE BWA LSO SWZ GHA NGA SLE GMB SOL ISR PSX JOR KWT BHR QAT ARE LKA MYS SGP BRN HKG FJI SLB TON VUT KIR TUV JAM BHS TTO BRB GRD VCT LCA DMA ATG KNA GUY BLZ MUS SYC';
const FRENCH_COLONIES_1936 = 'DZA TUN MAR SEN MRT MLI GIN CIV BFA NER BEN TGO TCD CAF COG GAB CMR MDG COM DJI SYR LBN VNM LAO KHM';
const PORT_COLONIES = 'AGO MOZ GNB CPV STP TLS MAC';
const SOVIET = 'RUS UKR BLR GEO ARM AZE KAZ UZB TKM KGZ TJK';

function many(tag, isos) { return isos.split(' ').map(i => [tag, i + ':*']); }

const AEGEAN_DODECANESE = { lon: [26.2, 30], lat: [35, 37.65] };
const SPANISH_MOROCCO = { lat: [34.85, 36.5], lon: [-6.4, -2.0] };
const TARFAYA = { lat: [20, 28.0] };
const KWANTUNG = { lat: [38.5, 39.45], lon: [120.8, 122.7] };
const KARELIAN_ISTHMUS = { poly: [[27.7, 60.15], [30.5, 60.15], [30.6, 61.3], [29.0, 61.5], [27.7, 60.7]] };
const LADOGA_KARELIA = { poly: [[29.5, 61.2], [31.0, 61.2], [32.6, 61.6], [31.6, 62.6], [29.8, 62.9], [29.6, 61.9]] };
const PETSAMO = { lon: [28.0, 31.4], lat: [68.9, 70.5] };
const SOUTH_SAKHALIN_KURILS = { any: [{ lat: [40, 50.0] }, { lon: [145.2, 160] }] };
const SOUTH_JUTLAND = { poly: [[8.0, 54.78], [10.05, 54.78], [9.75, 55.1], [9.65, 55.5], [8.0, 55.5]] };

// ---- 1914 ----------------------------------------------------------------
const R1914 = [
  // Central powers & their colonies
  ['DEU', 'RUS:Kaliningrad'],
  ['DEU', 'POL:West Pomeranian Voivodeship|Lubusz Voivodeship|Lower Silesian Voivodeship|Opole Voivodeship|Warmian-Masurian Voivodeship|Pomeranian Voivodeship|Kuyavian-Pomeranian Voivodeship|Greater Poland Voivodeship'],
  ['DEU', 'POL:Silesian Voivodeship', { lon: [0, 19.2] }],
  ['DEU', 'LTU:Klaipėda'],
  ['DEU', 'FRA:Moselle|Bas-Rhin|Haut-Rhin'],
  ['DEU', 'DNK:Southern Denmark', SOUTH_JUTLAND],
  ...many('DEU', 'TGO CMR NAM TZA RWA BDI WSM NRU PLW FSM MHL MNP'),
  ['GBR', 'TZA:Unguja South|Unguja North|Mjini Magharibi|South Pemba|North Pemba'],
  ['DEU', 'PNG:Sandaun|East Sepik|Madang|Morobe|West New Britain|East New Britain|New Ireland|Manus|of Bougainville|Chimbu|Enga|Western Highlands|Eastern Highlands'],
  ...many('AUH', 'AUT HUN CZE SVK SVN HRV BIH'),
  ['AUH', 'UKR:Zakarpattia|Lviv|Ternopil|Ivano-Frankivsk|Chernivtsi'],
  ['AUH', 'POL:Lesser Poland Voivodeship|Podkarpackie Voivodeship'],
  ['AUH', 'POL:Silesian Voivodeship', { lon: [19.2, 30], lat: [0, 50.1] }],
  ['AUH', 'ROU:Satu Mare|Arad|Bihor|Timiș|Caraș-Severin|Maramureș|Cluj|Bistrița-Năsăud|Sălaj|Hunedoara|Covasna|Brașov|Sibiu|Mureș|Harghita|Alba|Suceava'],
  ['AUH', 'SRB:North Bačka|West Bačka|North Banat|Srem|South Bačka|Central Banat|South Banat'],
  ['AUH', 'ITA:Trentino-South Tyrol|Trentino|Trieste|Gorizia'],
  ['AUH', 'MNE:Herceg Novi|Kotor|Tivat'],
  // Russian Empire
  ...many('RUS', 'UKR BLR LTU LVA EST FIN ALD MDA GEO ARM AZE KAZ UZB TKM KGZ TJK'),
  ['DEU', 'LTU:Klaipėda'],
  ['AUH', 'UKR:Zakarpattia|Lviv|Ternopil|Ivano-Frankivsk|Chernivtsi'],
  ['RUS', 'POL:Masovian Voivodeship|Łódź Voivodeship|Świętokrzyskie Voivodeship|Lublin Voivodeship|Podlaskie Voivodeship'],
  ['RUS', 'POL:Silesian Voivodeship', { lon: [19.2, 30], lat: [50.1, 60] }],
  ['RUS', 'TUR:Kars|Ardahan|Iğdır|Artvin'],
  ['JPN', 'RUS:Sakhalin', { lat: [40, 50.0] }],
  // Ottoman Empire
  ...many('OTT', 'TUR SYR LBN ISR PSX JOR IRQ'),
  ['RUS', 'TUR:Kars|Ardahan|Iğdır|Artvin'],
  ['OTT', 'SAU:Makkah|Al Madinah|Tabuk|Al-Baha|\'Asir|Jazan'],
  ['NEJ', 'SAU:Eastern|Northern Borders|Al-Jowf|Najran|Riyadh|Al-Qassim|Ha\'il'],
  ['OTT', 'YEM:*'],
  ['GBR', 'YEM:Hadhramaut|Al Mahrah|Lahij|\'Adan|Abyan|Shabwah|Ad Dali\''],
  // Balkans
  ['ITA', 'GRC:South Aegean', AEGEAN_DODECANESE],
  ['BGR', 'GRC:East Macedonia and Thrace', { lon: [24.7, 30] }],
  ['ROU', 'BGR:Dobrich|Silistra'],
  ['SRB', 'KOS:*'], ['SRB', 'MKD:*'],
  // Western powers & colonies
  ...many('ITA', 'LBY ERI SOM VAT'),
  ['GBR', 'IRL:*'],
  ...many('GBR', BRITISH_COLONIES_1936 + ' OMN'),
  ['OMN', 'OMN:*'],
  ...many('OTT', 'ISR PSX JOR'),
  ['DEU', 'TZA:*'], ['GBR', 'TZA:Unguja South|Unguja North|Mjini Magharibi|South Pemba|North Pemba'],
  ['GBR', 'CMR:Northwest|Southwest'], ['DEU', 'CMR:*'],
  ['DEU', 'TGO:*'],
  ['EGY', 'EGY:*'],
  ...many('RAJ', 'IND PAK BGD MMR'),
  ['PRT', 'IND:Goa|Dadra and Nagar Haveli and Daman and Diu'],
  ['FRA', 'IND:Puducherry'],
  ['AUS', 'PNG:Western|Gulf|Central|Port Moresby|Milne Bay|Oro|Southern Highlands'],
  ['NFL', 'CAN:Newfoundland and Labrador'],
  ...many('FRA', 'DZA TUN MAR SEN MRT MLI GIN CIV BFA NER BEN TCD CAF COG GAB MDG COM DJI VNM LAO KHM'),
  ['ESP', 'MAR:*', SPANISH_MOROCCO], ['ESP', 'MAR:Guelmim-Es Semara', TARFAYA],
  ['ESP', 'MAR:Laâyoune-Boujdour-Sakia El Hamra|Oued Ed-Dahab'], ['ESP', 'SAH:*'], ['ESP', 'GNQ:*'],
  ...many('PRT', PORT_COLONIES),
  ...many('NLD', 'IDN SUR'),
  ['BEL', 'COD:*'],
  ...many('DNK', 'ISL GRL FRO VIR'),
  ...many('USA', 'PHL'),
  ...many('JPN', 'KOR PRK TWN'), ['JPN', 'CHN:Liaoning', KWANTUNG],
  ['CHI', 'CHN:*'], ['TIB', 'CHN:Tibet'], ['MNG', 'MNG:*'], ['GBR', 'HKG:*'], ['PRT', 'MAC:*'], ['JPN', 'TWN:*'],
  ['JPN', 'CHN:Liaoning', KWANTUNG],
  ['RUS', 'RUS:Tuva Republic'],
  ['RUS', 'KAB:*'], ['RAJ', 'KAS:*'], ['GBR', 'MDV:*'],
];

// ---- 1936 ----------------------------------------------------------------
const R1936_EUROPE = [
  ['DEU', 'RUS:Kaliningrad'],
  ['DEU', 'POL:West Pomeranian Voivodeship|Lubusz Voivodeship|Lower Silesian Voivodeship|Opole Voivodeship|Warmian-Masurian Voivodeship'],
  ['DEU', 'POL:Silesian Voivodeship', { lon: [0, 18.85] }],
  ['DEU', 'POL:Pomeranian Voivodeship', { lon: [0, 17.6] }],
  ['POL', 'UKR:Lviv|Ternopil|Ivano-Frankivsk|Volyn|Rivne'],
  ['POL', 'BLR:Grodno|Brest'],
  ['POL', 'BLR:Minsk|Vitebsk', { lon: [0, 27.2] }],
  ['POL', 'LTU:Vilnius'],
  ...many('CZE', 'SVK'), ['CZE', 'UKR:Zakarpattia'],
  ['ROU', 'MDA:*'], ['ROU', 'UKR:Chernivtsi'], ['ROU', 'UKR:Odessa', { lon: [0, 30.35], lat: [0, 46.65] }],
  ['ROU', 'BGR:Dobrich|Silistra'],
  ...many('YUG', 'SVN HRV BIH SRB MNE MKD KOS'),
  ['ITA', 'HRV:Istria'], ['ITA', 'HRV:Primorje-Gorski', { lon: [0, 14.45] }], ['ITA', 'SVN:*', { lon: [0, 14.3] }],
  ['ITA', 'GRC:South Aegean', AEGEAN_DODECANESE],
  ...many('ITA', 'LBY ERI SOM'),
  ...many('SOV', SOVIET),
  ['DEU', 'RUS:Kaliningrad'],
  ['POL', 'UKR:Lviv|Ternopil|Ivano-Frankivsk|Volyn|Rivne'], ['POL', 'BLR:Grodno|Brest'], ['POL', 'BLR:Minsk|Vitebsk', { lon: [0, 27.2] }],
  ['CZE', 'UKR:Zakarpattia'], ['ROU', 'UKR:Chernivtsi'], ['ROU', 'UKR:Odessa', { lon: [0, 30.35], lat: [0, 46.65] }],
  ['FIN', 'RUS:Leningrad', KARELIAN_ISTHMUS], ['FIN', 'RUS:Karelia', LADOGA_KARELIA], ['FIN', 'RUS:Murmansk', PETSAMO],
  ['JPN', 'RUS:Sakhalin', SOUTH_SAKHALIN_KURILS],
  ['TAN', 'RUS:Tuva Republic'],
  ['FRA', 'TUR:Hatay'],
  ['SOV', 'KAB:*'],
];
const R1936_WORLD = [
  ...many('GBR', BRITISH_COLONIES_1936),
  ['GBR', 'CMR:Northwest|Southwest'],
  ['GBR', 'YEM:Hadhramaut|Al Mahrah|Lahij|\'Adan|Abyan|Shabwah|Ad Dali\''],
  ['GBR', 'CAN:Newfoundland and Labrador'],
  ...many('RAJ', 'IND PAK BGD MMR'),
  ['PRT', 'IND:Goa|Dadra and Nagar Haveli and Daman and Diu'], ['FRA', 'IND:Puducherry'],
  ...many('AUS', 'PNG NRU'), ...many('NZL', 'WSM'), ...many('ZAF', 'NAM'),
  ...many('FRA', FRENCH_COLONIES_1936),
  ['GBR', 'CMR:Northwest|Southwest'],
  ['ESP', 'MAR:*', SPANISH_MOROCCO], ['ESP', 'MAR:Guelmim-Es Semara', TARFAYA],
  ['ESP', 'MAR:Laâyoune-Boujdour-Sakia El Hamra|Oued Ed-Dahab'], ['ESP', 'SAH:*'], ['ESP', 'GNQ:*'],
  ...many('PRT', PORT_COLONIES),
  ...many('NLD', 'IDN SUR'),
  ...many('BEL', 'COD RWA BDI'),
  ...many('DNK', 'GRL FRO'),
  ...many('JPN', 'KOR PRK TWN PLW FSM MHL MNP'), ['JPN', 'CHN:Liaoning', KWANTUNG],
  ['USA', 'GUM:*'],
  // China 1936: Nanjing government plus warlords, communists and Japanese puppets
  ['CHI', 'CHN:*'],
  ['MAN', 'CHN:Heilongjiang|Jilin|Liaoning'], ['MAN', 'CHN:Inner Mongolia', { lon: [117.5, 130] }],
  ['MAN', 'CHN:Hebei', { lat: [40.5, 45], lon: [116.8, 125] }],
  ['JPN', 'CHN:Liaoning', KWANTUNG],
  ['MEN', 'CHN:Inner Mongolia', { lon: [110, 117.5], lat: [41.3, 50] }],
  ['SHX', 'CHN:Shanxi'], ['SHX', 'CHN:Inner Mongolia', { lon: [106, 110] }], ['SHX', 'CHN:Inner Mongolia', { lon: [110, 117.5], lat: [0, 41.3] }],
  ['XSM', 'CHN:Ningxia|Qinghai|Gansu'], ['XSM', 'CHN:Inner Mongolia', { lon: [0, 106] }],
  ['PRC', 'CHN:Shaanxi', { lat: [36.3, 50] }],
  ['SIK', 'CHN:Xinjiang'], ['TIB', 'CHN:Tibet'], ['GXC', 'CHN:Guangxi'], ['YUN', 'CHN:Yunnan'],
  ['GBR', 'HKG:*'], ['PRT', 'MAC:*'], ['JPN', 'TWN:*'],
  ['RAJ', 'KAS:*'], ['GBR', 'MDV:*'],
];
const R1936 = [...R1936_WORLD, ...R1936_EUROPE];

// ---- 1939 (1 September) ----------------------------------------------------
const R1939 = [
  ...R1936_WORLD, ...R1936_EUROPE,
  ['TUR', 'TUR:Hatay'],
  ['DEU', 'AUT:*'], ['DEU', 'CZE:*'], ['POL', 'CZE:Moravian-Silesian', { lon: [18.35, 19], lat: [49.5, 49.95] }],
  ['DEU', 'LTU:Klaipėda'],
  ['SVK', 'SVK:*'],
  ['HUN', 'SVK:Nitra|Trnava', { lat: [0, 48.2] }], ['HUN', 'SVK:Banská Bystrica', { lat: [0, 48.4] }], ['HUN', 'SVK:Košice', { lat: [0, 48.75] }],
  ['HUN', 'UKR:Zakarpattia'],
  ['ITA', 'ALB:*'], ['ITA', 'ETH:*'],
  // China after two years of war: warlords folded into the united front
  ['CHI', 'CHN:Shanxi|Guangxi|Yunnan|Ningxia|Qinghai|Gansu'], ['CHI', 'CHN:Inner Mongolia', { lon: [0, 106] }],
  ['MEN', 'CHN:Inner Mongolia', { lon: [106, 117.5] }],
  ['MEN', 'CHN:Hebei', { lon: [113.5, 116.2], lat: [40.2, 42.6] }], ['MEN', 'CHN:Shanxi', { lat: [39.55, 45] }],
];
const C1939 = [
  ['JPN', 'CHN:Hebei|Beijing|Tianjin|Jiangsu|Shanghai|Hainan'],
  ['JPN', 'CHN:Shandong', { lon: [115.6, 125] }],
  ['JPN', 'CHN:Shanxi', { lon: [112.0, 120], lat: [35.4, 39.55] }],
  ['JPN', 'CHN:Henan', { lat: [35.0, 40] }],
  ['JPN', 'CHN:Anhui', { lat: [31.2, 40] }],
  ['JPN', 'CHN:Zhejiang', { lat: [30.0, 40] }],
  ['JPN', 'CHN:Hubei', { lon: [113.1, 120] }],
  ['JPN', 'CHN:Jiangxi', { lat: [28.5, 40], lon: [115.5, 120] }],
  ['JPN', 'CHN:Guangdong', { lat: [21.5, 24.0], lon: [112.6, 114.6] }],
  ['MAN', 'CHN:Hebei', { lat: [40.5, 45], lon: [116.8, 125] }],
  ['MEN', 'CHN:Hebei', { lon: [113.5, 116.2], lat: [40.2, 42.6] }],
];

// ---- 2026 ----------------------------------------------------------------
const R2026 = [
  ['UKR', 'RUS:Autonomous Republic of Crimea|Sevastopol'],
];
const DONETSK_UKR_HELD = { lat: [48.35, 50], lon: [0, 38.0] };
const C2026 = [
  ['RUS', 'RUS:Autonomous Republic of Crimea|Sevastopol'],
  ['RUS', 'UKR:Luhansk'],
  ['RUS', 'UKR:Donetsk', { not: DONETSK_UKR_HELD }],
  ['RUS', 'UKR:Zaporizhzhia', { any: [{ lat: [0, 47.5] }, { lon: [36.1, 40], lat: [0, 47.75] }] }],
  ['RUS', 'UKR:Kherson', { poly: [[31.4, 46.52], [32.6, 46.58], [33.4, 46.76], [34.2, 47.3], [35.6, 47.3], [35.6, 45.3], [31.4, 45.3]] }],
];

export const SCENARIO_RULES = {
  1914: { owner: R1914, control: [] },
  1936: { owner: R1936, control: [] },
  1939: { owner: R1939, control: C1939 },
  2026: { owner: R2026, control: C2026 },
};

// ---- Languages ---------------------------------------------------------------
export const LANG_DEFAULT = {
  AFG: 'Pashto', ALB: 'Albanian', DZA: 'Arabic', AND: 'Catalan', AGO: 'Portuguese', ATG: 'English', ARG: 'Spanish', ARM: 'Armenian',
  AUS: 'English', AUT: 'German', AZE: 'Azerbaijani', BHS: 'English', BHR: 'Arabic', BGD: 'Bengali', BRB: 'English', BLR: 'Belarusian',
  BEL: 'Dutch', BLZ: 'English', BEN: 'Fon', BTN: 'Dzongkha', BOL: 'Spanish', BIH: 'Bosnian', BWA: 'Tswana', BRA: 'Portuguese',
  BRN: 'Malay', BGR: 'Bulgarian', BFA: 'Mossi', BDI: 'Kirundi', KHM: 'Khmer', CMR: 'French', CAN: 'English', CPV: 'Portuguese',
  CAF: 'Sango', TCD: 'Arabic', CHL: 'Spanish', CHN: 'Mandarin', COL: 'Spanish', COM: 'Comorian', COG: 'Lingala', COD: 'Lingala',
  CRI: 'Spanish', CIV: 'French', HRV: 'Croatian', CUB: 'Spanish', CYP: 'Greek', CYN: 'Turkish', CZE: 'Czech', DNK: 'Danish',
  DJI: 'Somali', DMA: 'English', DOM: 'Spanish', ECU: 'Spanish', EGY: 'Arabic', SLV: 'Spanish', GNQ: 'Spanish', ERI: 'Tigrinya',
  EST: 'Estonian', SWZ: 'Swazi', ETH: 'Amharic', FJI: 'Fijian', FIN: 'Finnish', FRA: 'French', GAB: 'French', GMB: 'Mandinka',
  GEO: 'Georgian', DEU: 'German', GHA: 'Akan', GRC: 'Greek', GRD: 'English', GTM: 'Spanish', GIN: 'Fula', GNB: 'Portuguese',
  GUY: 'English', HTI: 'Haitian Creole', HND: 'Spanish', HUN: 'Hungarian', ISL: 'Icelandic', IND: 'Hindi', IDN: 'Indonesian',
  IRN: 'Persian', IRQ: 'Arabic', IRL: 'English', ISR: 'Hebrew', ITA: 'Italian', JAM: 'English', JPN: 'Japanese', JOR: 'Arabic',
  KAZ: 'Kazakh', KEN: 'Swahili', KIR: 'Gilbertese', PRK: 'Korean', KOR: 'Korean', KOS: 'Albanian', KWT: 'Arabic', KGZ: 'Kyrgyz',
  LAO: 'Lao', LVA: 'Latvian', LBN: 'Arabic', LSO: 'Sesotho', LBR: 'English', LBY: 'Arabic', LIE: 'German', LTU: 'Lithuanian',
  LUX: 'Luxembourgish', MDG: 'Malagasy', MWI: 'Chichewa', MYS: 'Malay', MDV: 'Dhivehi', MLI: 'Bambara', MLT: 'Maltese',
  MHL: 'Marshallese', MRT: 'Arabic', MUS: 'Mauritian Creole', MEX: 'Spanish', FSM: 'English', MDA: 'Romanian', MCO: 'French',
  MNG: 'Mongolian', MNE: 'Montenegrin', MAR: 'Arabic', MOZ: 'Portuguese', MMR: 'Burmese', NAM: 'Oshiwambo', NRU: 'Nauruan',
  NPL: 'Nepali', NLD: 'Dutch', NZL: 'English', NIC: 'Spanish', NER: 'Hausa', NGA: 'English', MKD: 'Macedonian', NOR: 'Norwegian',
  OMN: 'Arabic', PAK: 'Urdu', PLW: 'Palauan', PSX: 'Arabic', PAN: 'Spanish', PNG: 'Tok Pisin', PRY: 'Spanish', PER: 'Spanish',
  PHL: 'Filipino', POL: 'Polish', PRT: 'Portuguese', QAT: 'Arabic', ROU: 'Romanian', RUS: 'Russian', RWA: 'Kinyarwanda',
  KNA: 'English', LCA: 'English', VCT: 'English', WSM: 'Samoan', SMR: 'Italian', STP: 'Portuguese', SAU: 'Arabic', SEN: 'Wolof',
  SRB: 'Serbian', SYC: 'Seychellois Creole', SLE: 'Krio', SGP: 'English', SVK: 'Slovak', SVN: 'Slovene', SLB: 'English',
  SOM: 'Somali', SOL: 'Somali', ZAF: 'English', SDS: 'Dinka', ESP: 'Spanish', LKA: 'Sinhala', SDN: 'Arabic', SUR: 'Dutch',
  SWE: 'Swedish', CHE: 'German', SYR: 'Arabic', TWN: 'Mandarin', TJK: 'Tajik', TZA: 'Swahili', THA: 'Thai', TLS: 'Tetum',
  TGO: 'Ewe', TON: 'Tongan', TTO: 'English', TUN: 'Arabic', TUR: 'Turkish', TKM: 'Turkmen', TUV: 'Tuvaluan', UGA: 'Luganda',
  UKR: 'Ukrainian', ARE: 'Arabic', GBR: 'English', USA: 'English', URY: 'Spanish', UZB: 'Uzbek', VUT: 'Bislama', VAT: 'Italian',
  VEN: 'Spanish', VNM: 'Vietnamese', YEM: 'Arabic', ZMB: 'Bemba', ZWE: 'Shona', SAH: 'Arabic', GRL: 'Greenlandic',
  FRO: 'Faroese', ALD: 'Swedish', HKG: 'Cantonese', MAC: 'Cantonese', PRI: 'Spanish', NCL: 'French', PYF: 'French',
  ABW: 'Papiamento', CUW: 'Papiamento', GUM: 'English', ASM: 'Samoan', VIR: 'English', MNP: 'English', COK: 'Cook Islands Maori',
  NIU: 'Niuean', BMU: 'English', CYM: 'English', TCA: 'English', VGB: 'English', AIA: 'English', MSR: 'English', FLK: 'English',
  SHN: 'English', IOT: 'English', SPM: 'French', WLF: 'Wallisian', NFK: 'English', GIB: 'English', JEY: 'English', GGY: 'English',
  IMN: 'English', ESB: 'Greek', WSB: 'Greek', SGS: 'English', PCN: 'English', MAF: 'French', BLM: 'French', SXM: 'English',
  CNM: 'Greek', USG: 'Spanish', KAB: 'Kazakh', KAS: 'Ladakhi', BRT: 'Arabic', SPI: 'Spanish', ATF: 'French', HMD: 'English',
  IOA: 'English', CSI: 'English', ATC: 'English', UMI: 'English', CLP: 'French',
};

export const LANG_RULES = [
  ['French', 'CAN:Quebec'],
  ['French', 'BEL:Hainaut|Namur|Luxembourg|Liège|Walloon Brabant|Brussels Capital'],
  ['French', 'CHE:Geneva|Vaud|Neuchâtel|Jura|Fribourg|Valais'], ['Italian', 'CHE:Ticino'],
  ['Catalan', 'ESP:Barcelona|Girona|Lleida|Tarragona|Balearic Islands'],
  ['Basque', 'ESP:Gipuzkoa|Biscay|Araba / Álava'], ['Galician', 'ESP:A Coruña|Lugo|Ourense|Pontevedra'],
  ['German', 'ITA:Trentino-South Tyrol'],
  ['Bengali', 'IND:West Bengal|Tripura'], ['Tamil', 'IND:Tamil Nadu|Puducherry'], ['Telugu', 'IND:Andhra Pradesh|Telangana'],
  ['Marathi', 'IND:Maharashtra'], ['Gujarati', 'IND:Gujarat|Dadra and Nagar Haveli and Daman and Diu'], ['Kannada', 'IND:Karnataka'],
  ['Malayalam', 'IND:Kerala|Lakshadweep'], ['Odia', 'IND:Odisha'], ['Punjabi', 'IND:Punjab|Chandigarh'], ['Assamese', 'IND:Assam'],
  ['Kashmiri', 'IND:Jammu and Kashmir'], ['Ladakhi', 'IND:Ladakh'], ['Konkani', 'IND:Goa'], ['Nepali', 'IND:Sikkim'],
  ['Meitei', 'IND:Manipur|Nagaland|Mizoram|Meghalaya|Arunachal Pradesh'],
  ['Punjabi', 'PAK:Punjab|Islamabad Capital Territory'], ['Sindhi', 'PAK:Sindh'], ['Pashto', 'PAK:Khyber Pakhtunkhwa|Federally Administered Tribal Areas'],
  ['Balochi', 'PAK:Balochistan'], ['Shina', 'PAK:Gilgit-Baltistan'],
  ['Tibetan', 'CHN:Tibet'], ['Uyghur', 'CHN:Xinjiang'], ['Cantonese', 'CHN:Guangdong|Guangxi'], ['Min', 'CHN:Fujian'], ['Wu', 'CHN:Shanghai|Zhejiang'],
  ['Tatar', 'RUS:Republic of Tatarstan'], ['Bashkir', 'RUS:Bashkortostan'], ['Chechen', 'RUS:Chechen Republic|Republic of Ingushetia'],
  ['Avar', 'RUS:Republic of Dagestan'], ['Yakut', 'RUS:Sakha Republic'], ['Tuvan', 'RUS:Tuva Republic'], ['Chuvash', 'RUS:Chuvash Republic'],
  ['Kabardian', 'RUS:Kabardino-Balkaria|Karachay-Cherkess Republic|Republic of Adygea'], ['Ossetian', 'RUS:Republic of North Ossetia-Alania'],
  ['Kalmyk', 'RUS:Republic of Kalmykia'],
  ['Kurdish', 'IRQ:Duhok|Erbil|Sulaymaniyah'],
  ['Kurdish', 'TUR:Hakkâri|Şırnak|Van|Diyarbakır|Batman|Mardin|Siirt|Bitlis|Muş|Ağrı|Bingöl|Tunceli|Iğdır'],
  ['Azerbaijani', 'IRN:West Azerbaijan|East Azerbaijan|Ardabil|Zanjan'], ['Kurdish', 'IRN:Kurdistan|Kermanshah'],
  ['Balochi', 'IRN:Sistan and Baluchestan'],
  ['Hausa', 'NGA:Kebbi State|Sokoto State|Zamfara State|Katsina State|Kano State|Jigawa State|Kaduna State|Bauchi State|Gombe State|Niger State'],
  ['Kanuri', 'NGA:Borno State|Yobe State'],
  ['Yoruba', 'NGA:Lagos|Ogun State|Oyo State|Osun State|Ondo State|Ekiti State|Kwara State'],
  ['Igbo', 'NGA:Anambra State|Enugu State|Imo State|Abia State|Ebonyi State'],
  ['Oromo', 'ETH:Oromia'], ['Tigrinya', 'ETH:Tigray'], ['Somali', 'ETH:Somali'], ['Afar', 'ETH:Afar'],
  ['Zulu', 'ZAF:KwaZulu-Natal|Mpumalanga'], ['Xhosa', 'ZAF:Eastern Cape'], ['Afrikaans', 'ZAF:Western Cape|Northern Cape'],
  ['Sepedi', 'ZAF:Limpopo'], ['Tswana', 'ZAF:North West'], ['Sesotho', 'ZAF:Free State'],
  ['Hungarian', 'ROU:Harghita|Covasna'], ['Russian', 'MDA:Transnistria'], ['Gagauz', 'MDA:Comrat'],
  ['Russian', 'RUS:Autonomous Republic of Crimea|Sevastopol'],
  ['Javanese', 'IDN:Central Java|East Java|Yogyakarta'], ['Sundanese', 'IDN:West Java|Banten'], ['Papuan', 'IDN:Papua|West Papua'],
  ['Swedish', 'FIN:Ostrobothnia'], ['Hungarian', 'SRB:North Bačka'], ['Albanian', 'MKD:Struga|Debar|Gostivar|Tetovo|Kičevo|Lipkovo|Saraj|Čair|Tearce|Želino|Bogovinje|Brvenica|Vrapčište|Studeničani|Aračinovo'],
  ['Corsican', 'FRA:Haute-Corse|Corse-du-Sud'], ['Breton', 'FRA:Finistère|Côtes-d\'Armor|Morbihan'], ['Welsh', 'GBR:Gwynedd|Anglesey|Ceredigion|Carmarthenshire'],
  ['Scottish Gaelic', 'GBR:Eilean Siar|Highland'], ['Mongolian', 'CHN:Inner Mongolia', { lon: [110, 125], lat: [43, 54] }],
  ['Quechua', 'PER:Cusco|Apurímac|Ayacucho|Huancavelica|Puno'], ['Aymara', 'BOL:La Paz|Oruro'], ['Guarani', 'PRY:Caaguazú|Concepción'],
  ['Inuktitut', 'CAN:Nunavut'],
];
