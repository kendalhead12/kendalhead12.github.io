// Global Dominion — country presentation data: colours, adjectives, historical tags,
// language families, culture spheres and name pools (for leaders, generals, parties).
import { hsl, hashStr, hexToRgb } from '../util.js';

export const COLORS = {
  DEU: '#6b6b58', SOV: '#9e2b25', RUS: '#3f7a4e', GBR: '#c0394b', FRA: '#3456a8', ITA: '#3e9b4f', JPN: '#ddd0a0', USA: '#3d78b8',
  CHN: '#cf9f38', CHI: '#c9b45e', PRC: '#b8342c', MAN: '#8c6cb3', MEN: '#bf8e6b', GXC: '#7aa37a', YUN: '#a87a52', SHX: '#9a8f6a',
  XSM: '#6c8e9e', SIK: '#5f9a90', TIB: '#c99ab8', TAN: '#7c9cbc', MNG: '#5b9aa8', POL: '#c76b8f', ESP: '#e0b13c', PRT: '#2f7d5c',
  NLD: '#e08a2e', BEL: '#c4a83b', LUX: '#7fb7d6', SWE: '#3a7ab8', NOR: '#9b3c3c', DNK: '#b85050', FIN: '#c9d2df', ISL: '#9ec3e0',
  TUR: '#8a9a5a', OTT: '#6e8f52', AUH: '#e2d59a', AUT: '#e8dfc0', HUN: '#9a6040', CZE: '#3a8a9a', SVK: '#5d7bbf', ROU: '#d6c24a',
  YUG: '#4a5ab8', SRB: '#a65a5a', GRC: '#5ea4d8', BGR: '#3a8f5a', ALB: '#9c3c3c', MNE: '#8a6a3a', RAJ: '#e09a40', IND: '#e39b42',
  PAK: '#2f7a3a', BGD: '#4e9a5e', BRA: '#3fa14a', ARG: '#8ec6e0', MEX: '#6aa05a', CAN: '#b8424a', AUS: '#3a9a8a', NZL: '#5a8aa0',
  ZAF: '#6a8a3a', EGY: '#d6c08a', IRN: '#4a9a6a', SAU: '#4a8a3a', ISR: '#5a8ad6', KOR: '#6c8fd8', PRK: '#8a3a3a', THA: '#4a6fb0',
  IRL: '#4caf6a', CHE: '#b23a3a', UKR: '#4d8fd1', BLR: '#a0634a', LTU: '#c9a24a', LVA: '#8b4d5a', EST: '#4a7a9a', ETH: '#5a9a3a',
  LBR: '#7a5a9a', IRQ: '#8a7a4a', SYR: '#9a6a7a', VNM: '#c84a3a', IDN: '#a03a3a', PHL: '#5a6ad0', NGA: '#3a8a5a', TWN: '#4a6aa8',
  KAZ: '#4aa0b8', UZB: '#3a8aa0', AFG: '#8a7a5a', NEJ: '#5a7a3a', NFL: '#a05050', CUB: '#b04a5a', COL: '#d0b040', VEN: '#b0704a',
  PER: '#a04a4a', CHL: '#7a4a8a', BOL: '#c08a4a', PRY: '#5a7a9a', URY: '#6aa0c0', ECU: '#c0c04a', VAT: '#f0e6a0', SMR: '#a0c0e0',
  MAR: '#a04a3a', DZA: '#4a8a5a', LBY: '#6a5a3a', TUN: '#c06a6a', SDN: '#a08a5a', YEM: '#7a6a5a', OMN: '#a06a5a', GEO: '#c07a7a',
  ARM: '#d08a4a', AZE: '#4ab0b0', MMR: '#b8963a', MYS: '#3a5aa0', SGP: '#c04a4a', COD: '#5aa0c0', KEN: '#8a4a3a', TZA: '#4a9ab0',
};

const ADJ_STR = `AFG:Afghan,ALB:Albanian,DZA:Algerian,AND:Andorran,AGO:Angolan,ATG:Antiguan,ARG:Argentine,ARM:Armenian,AUS:Australian,AUT:Austrian,AZE:Azerbaijani,BHS:Bahamian,BHR:Bahraini,BGD:Bangladeshi,BRB:Barbadian,BLR:Belarusian,BEL:Belgian,BLZ:Belizean,BEN:Beninese,BTN:Bhutanese,BOL:Bolivian,BIH:Bosnian,BWA:Botswanan,BRA:Brazilian,BRN:Bruneian,BGR:Bulgarian,BFA:Burkinabé,BDI:Burundian,KHM:Cambodian,CMR:Cameroonian,CAN:Canadian,CPV:Cape Verdean,CAF:Central African,TCD:Chadian,CHL:Chilean,CHN:Chinese,COL:Colombian,COM:Comorian,COG:Congolese,COD:Congolese,CRI:Costa Rican,CIV:Ivorian,HRV:Croatian,CUB:Cuban,CYP:Cypriot,CYN:Turkish Cypriot,CZE:Czech,DNK:Danish,DJI:Djiboutian,DMA:Dominican,DOM:Dominican,ECU:Ecuadorian,EGY:Egyptian,SLV:Salvadoran,GNQ:Equatoguinean,ERI:Eritrean,EST:Estonian,SWZ:Swazi,ETH:Ethiopian,FJI:Fijian,FIN:Finnish,FRA:French,GAB:Gabonese,GMB:Gambian,GEO:Georgian,DEU:German,GHA:Ghanaian,GRC:Greek,GRD:Grenadian,GTM:Guatemalan,GIN:Guinean,GNB:Bissau-Guinean,GUY:Guyanese,HTI:Haitian,HND:Honduran,HUN:Hungarian,ISL:Icelandic,IND:Indian,IDN:Indonesian,IRN:Iranian,IRQ:Iraqi,IRL:Irish,ISR:Israeli,ITA:Italian,JAM:Jamaican,JPN:Japanese,JOR:Jordanian,KAZ:Kazakh,KEN:Kenyan,KIR:I-Kiribati,PRK:North Korean,KOR:South Korean,KOS:Kosovar,KWT:Kuwaiti,KGZ:Kyrgyz,LAO:Lao,LVA:Latvian,LBN:Lebanese,LSO:Basotho,LBR:Liberian,LBY:Libyan,LIE:Liechtensteiner,LTU:Lithuanian,LUX:Luxembourgish,MDG:Malagasy,MWI:Malawian,MYS:Malaysian,MDV:Maldivian,MLI:Malian,MLT:Maltese,MHL:Marshallese,MRT:Mauritanian,MUS:Mauritian,MEX:Mexican,FSM:Micronesian,MDA:Moldovan,MCO:Monegasque,MNG:Mongolian,MNE:Montenegrin,MAR:Moroccan,MOZ:Mozambican,MMR:Burmese,NAM:Namibian,NRU:Nauruan,NPL:Nepali,NLD:Dutch,NZL:New Zealand,NIC:Nicaraguan,NER:Nigerien,NGA:Nigerian,MKD:Macedonian,NOR:Norwegian,OMN:Omani,PAK:Pakistani,PLW:Palauan,PSX:Palestinian,PAN:Panamanian,PNG:Papua New Guinean,PRY:Paraguayan,PER:Peruvian,PHL:Filipino,POL:Polish,PRT:Portuguese,QAT:Qatari,ROU:Romanian,RUS:Russian,RWA:Rwandan,KNA:Kittitian,LCA:Saint Lucian,VCT:Vincentian,WSM:Samoan,SMR:Sammarinese,STP:São Toméan,SAU:Saudi,SEN:Senegalese,SRB:Serbian,SYC:Seychellois,SLE:Sierra Leonean,SGP:Singaporean,SVK:Slovak,SVN:Slovene,SLB:Solomon Islander,SOM:Somali,SOL:Somaliland,ZAF:South African,SDS:South Sudanese,ESP:Spanish,LKA:Sri Lankan,SDN:Sudanese,SUR:Surinamese,SWE:Swedish,CHE:Swiss,SYR:Syrian,TWN:Taiwanese,TJK:Tajik,TZA:Tanzanian,THA:Thai,TLS:Timorese,TGO:Togolese,TON:Tongan,TTO:Trinidadian,TUN:Tunisian,TUR:Turkish,TKM:Turkmen,TUV:Tuvaluan,UGA:Ugandan,UKR:Ukrainian,ARE:Emirati,GBR:British,USA:American,URY:Uruguayan,UZB:Uzbek,VUT:Ni-Vanuatu,VAT:Papal,VEN:Venezuelan,VNM:Vietnamese,YEM:Yemeni,ZMB:Zambian,ZWE:Zimbabwean,SAH:Sahrawi,GRL:Greenlandic,PRI:Puerto Rican,HKG:Hong Konger,MAC:Macanese,FRO:Faroese,NCL:New Caledonian,PYF:Polynesian,GIB:Gibraltarian,FLK:Falklander,BMU:Bermudian,CUW:Curaçaoan,ABW:Aruban,GUM:Guamanian,ASM:American Samoan,VIR:Virgin Islander,MNP:Mariana,COK:Cook Islander,NIU:Niuean,SPM:Saint-Pierrais,WLF:Wallisian,NFK:Norfolk Islander,CYM:Caymanian,TCA:Turks and Caicos,VGB:Virgin Islander,AIA:Anguillan,MSR:Montserratian,SHN:Saint Helenian,IOT:Chagossian,PCN:Pitcairn,SXM:Sint Maartener,ESB:Cypriot,WSB:Cypriot`;
export const ADJ = Object.fromEntries(ADJ_STR.split(',').map(s => s.split(':')));

// Tags that only exist in historical scenarios
export const HIST = {
  SOV: { name: 'Soviet Union', adj: 'Soviet', iso2: null, coreNats: ['RUS', 'UKR', 'BLR', 'GEO', 'ARM', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK'], sr: 'Eastern Europe' },
  AUH: { name: 'Austria-Hungary', adj: 'Austro-Hungarian', coreNats: ['AUT', 'HUN', 'CZE', 'SVK', 'SVN', 'HRV', 'BIH'], sr: 'Eastern Europe' },
  OTT: { name: 'Ottoman Empire', adj: 'Ottoman', coreNats: ['TUR'], sr: 'Western Asia' },
  RAJ: { name: 'British Raj', adj: 'Indian', coreNats: ['IND', 'PAK', 'BGD', 'MMR'], sr: 'Southern Asia' },
  CHI: { name: 'Republic of China', adj: 'Chinese', coreNats: ['CHN', 'TWN'], sr: 'Eastern Asia' },
  PRC: { name: 'Chinese Soviet Republic', adj: 'Chinese', coreNats: ['CHN'], sr: 'Eastern Asia' },
  MAN: { name: 'Manchukuo', adj: 'Manchurian', coreNats: [], sr: 'Eastern Asia' },
  MEN: { name: 'Mengjiang', adj: 'Mengjiang', coreNats: [], sr: 'Eastern Asia' },
  GXC: { name: 'Guangxi Clique', adj: 'Guangxi', coreNats: [], sr: 'Eastern Asia' },
  YUN: { name: 'Yunnan', adj: 'Yunnanese', coreNats: [], sr: 'Eastern Asia' },
  SHX: { name: 'Shanxi', adj: 'Shanxi', coreNats: [], sr: 'Eastern Asia' },
  XSM: { name: 'Xibei San Ma', adj: 'Ma Clique', coreNats: [], sr: 'Eastern Asia' },
  SIK: { name: 'Sinkiang', adj: 'Sinkiang', coreNats: [], sr: 'Eastern Asia' },
  TIB: { name: 'Tibet', adj: 'Tibetan', coreNats: [], sr: 'Eastern Asia' },
  TAN: { name: 'Tannu Tuva', adj: 'Tuvan', coreNats: [], sr: 'Eastern Asia' },
  YUG: { name: 'Yugoslavia', adj: 'Yugoslav', coreNats: ['SVN', 'HRV', 'BIH', 'SRB', 'MNE', 'MKD', 'KOS'], sr: 'Southern Europe' },
  NEJ: { name: 'Nejd and Hasa', adj: 'Nejdi', coreNats: ['SAU'], sr: 'Western Asia' },
  NFL: { name: 'Newfoundland', adj: 'Newfoundland', coreNats: [], sr: 'Northern America' },
};
// Era-specific display names for countries that exist across scenarios
export const ERA_NAMES = {
  1914: { DEU: 'German Empire', RUS: 'Russian Empire', JPN: 'Empire of Japan', ITA: 'Kingdom of Italy', GBR: 'United Kingdom', FRA: 'French Republic', SRB: 'Kingdom of Serbia', ROU: 'Kingdom of Romania', BGR: 'Kingdom of Bulgaria', GRC: 'Kingdom of Greece', ESP: 'Kingdom of Spain', PRT: 'Portuguese Republic', THA: 'Siam', IRN: 'Persia', CHI: 'Republic of China', MNG: 'Bogd Khanate', ZAF: 'Union of South Africa', EGY: 'Khedivate of Egypt', ETH: 'Ethiopian Empire', AFG: 'Emirate of Afghanistan', OMN: 'Muscat and Oman' },
  1936: { DEU: 'German Reich', JPN: 'Empire of Japan', ITA: 'Kingdom of Italy', ESP: 'Spanish Republic', THA: 'Siam', IRN: 'Iran', CZE: 'Czechoslovakia', IRL: 'Irish Free State', PHL: 'Philippine Commonwealth', ZAF: 'Union of South Africa', EGY: 'Kingdom of Egypt', IRQ: 'Kingdom of Iraq', MNG: "Mongolian People's Republic", YEM: 'Kingdom of Yemen', HUN: 'Kingdom of Hungary', ROU: 'Kingdom of Romania', BGR: 'Kingdom of Bulgaria', GRC: 'Kingdom of Greece', ALB: 'Kingdom of Albania', ETH: 'Ethiopian Empire', OMN: 'Muscat and Oman' },
  1939: { DEU: 'German Reich', JPN: 'Empire of Japan', ITA: 'Kingdom of Italy', ESP: 'Spanish State', THA: 'Thailand', CZE: 'Czechoslovakia', SVK: 'Slovak Republic', IRL: 'Ireland', PHL: 'Philippine Commonwealth', ZAF: 'Union of South Africa', EGY: 'Kingdom of Egypt', IRQ: 'Kingdom of Iraq', MNG: "Mongolian People's Republic", YEM: 'Kingdom of Yemen', HUN: 'Kingdom of Hungary', ROU: 'Kingdom of Romania', BGR: 'Kingdom of Bulgaria', GRC: 'Kingdom of Greece', OMN: 'Muscat and Oman' },
};

// Modern (2026) government ideologies that are not democratic
export const MODERN_GOV = {
  communist: 'CHN VNM LAO CUB PRK',
  monarchy: 'SAU ARE QAT KWT BHR OMN BRN SWZ JOR MAR VAT',
  authoritarian: 'RUS BLR IRN EGY AZE KAZ UZB TKM TJK KGZ ERI RWA UGA TCD SDN MMR AFG VEN NIC CMR DJI GNQ BDI ZWE COG GAB MLI BFA NER GIN CAF PSX KHM DZA TUN ETH SSD CYN',
  nonaligned: 'SYR HTI LBY SOM YEM SOL',
};
export const IDEOLOGIES = ['democratic', 'monarchy', 'communist', 'fascist', 'authoritarian', 'nonaligned'];
export const IDEO_INFO = {
  democratic: { name: 'Democracy', color: '#4a8fd8', icon: '⚖', elections: true, desc: 'Elected governments, free press and regular elections. Stable but slow to mobilise and reluctant to start wars.' },
  monarchy: { name: 'Monarchy', color: '#b38bd6', icon: '♔', elections: false, desc: 'A crown rules with the support of aristocracy and tradition. Stable while the dynasty is respected.' },
  communist: { name: 'Communism', color: '#d4443a', icon: '☭', elections: false, desc: 'A single party directs the economy. Strong industrial planning and mobilisation; lower approval.' },
  fascist: { name: 'Fascism', color: '#7a6a3a', icon: '⚔', elections: false, desc: 'Ultranationalist dictatorship. Fast militarisation and high war support, but diplomatic isolation.' },
  authoritarian: { name: 'Authoritarianism', color: '#8a8a8a', icon: '⛨', elections: false, desc: 'A strongman, junta or single dominant party rules without real elections.' },
  nonaligned: { name: 'Non-aligned', color: '#c8b45a', icon: '◎', elections: false, desc: 'Provisional, technocratic or neutral governments outside the great ideological blocs.' },
};
export const GOV_TITLES = {
  democratic: ['Republic', 'Federal Republic', 'Commonwealth'], monarchy: ['Kingdom', 'Empire', 'Sultanate'],
  communist: ["People's Republic", 'Socialist Republic'], fascist: ['National State', 'Reich'],
  authoritarian: ['State', 'Republic'], nonaligned: ['Provisional Government', 'Union'],
};

// Language families
const FAM = {
  Germanic: 'English German Dutch Danish Swedish Norwegian Icelandic Faroese Luxembourgish Afrikaans',
  Romance: 'French Spanish Portuguese Italian Romanian Catalan Galician Corsican Haitian_Creole Mauritian_Creole Seychellois_Creole Papiamento',
  Slavic: 'Russian Ukrainian Belarusian Polish Czech Slovak Slovene Croatian Serbian Bosnian Montenegrin Macedonian Bulgarian',
  Baltic: 'Latvian Lithuanian', Celtic: 'Welsh Scottish_Gaelic Breton', Hellenic: 'Greek', Albanian: 'Albanian', Armenian: 'Armenian',
  Iranian: 'Persian Pashto Kurdish Balochi Tajik Ossetian',
  'Indo-Aryan': 'Hindi Urdu Bengali Punjabi Marathi Gujarati Odia Assamese Nepali Sinhala Sindhi Kashmiri Konkani Dhivehi Shina',
  Dravidian: 'Tamil Telugu Kannada Malayalam', Uralic: 'Finnish Estonian Hungarian',
  Turkic: 'Turkish Azerbaijani Kazakh Uzbek Turkmen Kyrgyz Tatar Bashkir Chuvash Yakut Tuvan Uyghur Gagauz',
  Mongolic: 'Mongolian Kalmyk', Semitic: 'Arabic Hebrew Amharic Tigrinya Maltese', Cushitic: 'Somali Oromo Afar',
  'Sino-Tibetan': 'Mandarin Cantonese Min Wu Tibetan Burmese Dzongkha Ladakhi Meitei', Japonic: 'Japanese', Koreanic: 'Korean',
  'Tai-Kadai': 'Thai Lao', Austroasiatic: 'Vietnamese Khmer',
  Austronesian: 'Indonesian Malay Filipino Javanese Sundanese Malagasy Tetum Fijian Samoan Tongan Gilbertese Marshallese Palauan Nauruan Tuvaluan Cook_Islands_Maori Niuean Wallisian',
  Bantu: 'Swahili Lingala Kinyarwanda Kirundi Luganda Zulu Xhosa Shona Bemba Chichewa Tswana Sesotho Sepedi Swazi Oshiwambo Comorian',
  'Niger-Congo': 'Yoruba Igbo Akan Ewe Fon Wolof Fula Mandinka Bambara Mossi Sango Krio', 'Nilo-Saharan': 'Dinka Kanuri', Chadic: 'Hausa',
  Caucasian: 'Georgian Chechen Avar Kabardian', Amerindian: 'Quechua Aymara Guarani', 'Eskimo-Aleut': 'Greenlandic Inuktitut',
  Papuan: 'Papuan Tok_Pisin Bislama', Isolate: 'Basque',
};
export const LANG_FAMILY = {};
for (const f in FAM) for (const l of FAM[f].split(' ')) LANG_FAMILY[l.replace(/_/g, ' ')] = f;
export const FAMILY_COLORS = {
  Germanic: '#4f7fc2', Romance: '#d0a040', Slavic: '#c0504a', Baltic: '#c98a6a', Celtic: '#3f9f7a', Hellenic: '#5bb0d8', Albanian: '#a0605a', Armenian: '#d08a4a',
  Iranian: '#3f9a6a', 'Indo-Aryan': '#e3903a', Dravidian: '#b06a2a', Uralic: '#8aa0c8', Turkic: '#4ab0b0', Mongolic: '#6a90b0', Semitic: '#8fb050',
  Cushitic: '#b0a060', 'Sino-Tibetan': '#d8c050', Japonic: '#e0b0c0', Koreanic: '#9a80d0', 'Tai-Kadai': '#5a8ad0', Austroasiatic: '#c86a5a',
  Austronesian: '#b05a8a', Bantu: '#6a9a3a', 'Niger-Congo': '#8a7a3a', 'Nilo-Saharan': '#a08a6a', Chadic: '#c0a07a', Caucasian: '#7a6aa0',
  Amerindian: '#9a5a3a', 'Eskimo-Aleut': '#c0d0e0', Papuan: '#6a6a4a', Isolate: '#e06a6a', Other: '#888888',
};
// Culture spheres derived from Natural Earth subregions
export const SPHERE_OF_SUBREGION = {
  'Northern Europe': 'Nordic & British', 'Western Europe': 'Western European', 'Southern Europe': 'Mediterranean', 'Eastern Europe': 'Eastern European',
  'Northern America': 'Anglo-American', 'Central America': 'Latin American', Caribbean: 'Caribbean', 'South America': 'Latin American',
  'Western Asia': 'Middle Eastern', 'Central Asia': 'Central Asian', 'Southern Asia': 'South Asian', 'South-Eastern Asia': 'Southeast Asian',
  'Eastern Asia': 'East Asian', 'Northern Africa': 'North African', 'Western Africa': 'West African', 'Eastern Africa': 'East African',
  'Middle Africa': 'Central African', 'Southern Africa': 'Southern African', 'Australia and New Zealand': 'Oceanian', Melanesia: 'Pacific Islander',
  Micronesia: 'Pacific Islander', Polynesia: 'Pacific Islander', 'Seven seas (open ocean)': 'Pacific Islander', Antarctica: 'Other',
};
export const SPHERE_COLORS = {
  'Nordic & British': '#5a8fc8', 'Western European': '#7a7ad0', Mediterranean: '#d0a040', 'Eastern European': '#c0504a', 'Anglo-American': '#4ab0d0',
  'Latin American': '#5aa050', Caribbean: '#3ac0a0', 'Middle Eastern': '#c8b060', 'Central Asian': '#4ab0b0', 'South Asian': '#e3903a',
  'Southeast Asian': '#b05a8a', 'East Asian': '#d8c050', 'North African': '#d6a070', 'West African': '#8a7a3a', 'East African': '#6a9a3a',
  'Central African': '#4a8a4a', 'Southern African': '#9aa040', Oceanian: '#3a9a8a', 'Pacific Islander': '#b07ac0', Other: '#888888',
};

// Name pools (for procedurally generated leaders, generals and admirals — all fictional)
const NP = {
  anglo: ['James John Robert William Thomas George Edward Henry Arthur Charles Margaret Elizabeth Mary Helen Catherine', 'Smith Johnson Brown Taylor Wilson Clarke Hughes Walker Harris Fletcher Bennett Grant Hayes Cooper Morgan Hastings Reed'],
  german: ['Friedrich Wilhelm Karl Heinrich Otto Ernst Hans Walter Ludwig Franz Greta Anna Helga Ingrid', 'Müller Schmidt Weber Wagner Becker Hoffmann Krause Richter Brandt Vogel Lehmann Kessler Falk Albrecht Steiner'],
  french: ['Jean Pierre Louis Henri Jacques Marcel André Paul Claire Marie Sophie Juliette', 'Martin Bernard Dubois Moreau Laurent Lefebvre Girard Roux Fournier Mercier Dupont Lambert Fontaine Rousseau'],
  iberian: ['José Juan Carlos Luis Antonio Manuel Miguel Francisco Isabel Lucía Carmen Ana', 'García Fernández López Martínez Sánchez Pérez Gómez Ruiz Díaz Moreno Álvarez Romero Navarro Torres Silva Costa'],
  italian: ['Giuseppe Giovanni Antonio Mario Luigi Carlo Vittorio Enrico Lucia Giulia Francesca', 'Rossi Russo Ferrari Esposito Bianchi Romano Colombo Ricci Marino Greco Bruno Gallo Conti Mancini'],
  slavic: ['Ivan Dmitri Sergei Nikolai Alexei Mikhail Pavel Yuri Boris Anna Olga Natalia Irina', 'Ivanov Petrov Sokolov Volkov Morozov Novak Kowalski Horvat Kovač Popović Lebedev Orlov Zelenko Wiśniewski'],
  nordic: ['Erik Lars Nils Olaf Gustav Anders Henrik Johan Ingrid Astrid Karin', 'Johansson Andersson Nilsson Larsen Hansen Lindqvist Berg Dahl Holm Virtanen Korhonen Eklund'],
  arabic: ['Ahmad Muhammad Ali Hassan Omar Khalid Faisal Youssef Ibrahim Karim Fatima Layla Amira', 'Al-Hashimi Haddad Mansour Nasser Khalil Saleh Rahman Aziz Qasim Farouk Hamdan Darwish'],
  persian: ['Reza Ali Hossein Dariush Cyrus Kamran Babak Parisa Shirin', 'Tehrani Ahmadi Hosseini Karimi Rostami Farahani Moradi Jafari Shirazi Navabi'],
  turkic: ['Mehmet Ahmet Mustafa Kemal Osman Emre Nurlan Timur Aigerim Ayşe Zeynep', 'Yılmaz Demir Kaya Şahin Çelik Arslan Aydın Nazarbek Tokayev Karimov Abenov'],
  chinese: ['Wei Jian Ming Hua Jun Hao Lei Tao Mei Ling Xiu', 'Wang Li Zhang Liu Chen Yang Zhao Huang Zhou Wu Xu Sun Ma Zhu Hu Lin'],
  japanese: ['Hiroshi Takeshi Kenji Haruki Isamu Kazuo Shigeru Yuki Akiko Hana', 'Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Matsuda'],
  korean: ['Min-jun Ji-ho Seo-jun Hyun Dong-hyun Sung Ji-woo Soo-ah', 'Kim Lee Park Choi Jung Kang Cho Yoon Jang Lim Han'],
  indian: ['Arjun Rahul Vikram Rajesh Sanjay Amit Ravi Anil Priya Lakshmi Anjali', 'Sharma Verma Patel Singh Gupta Reddy Iyer Nair Rao Chatterjee Das Mehta Bose'],
  seasian: ['Nguyen Somchai Budi Jose Ramon Arief Thanh Rizal Siti Mai', 'Tran Wijaya Santos Reyes Chaiyaporn Pham Hartono Cruz Lim Tan Suharto'],
  african: ['Kwame Jomo Nelson Ade Chidi Kofi Thabo Amadou Moussa Amina Zainab Nia', 'Mensah Okafor Abubakar Diallo Kamara Mwangi Banda Dlamini Traoré Nkosi Keita Mbeki Adeyemi'],
  greek: ['Georgios Konstantinos Dimitrios Nikolaos Ioannis Eleni Maria', 'Papadopoulos Pappas Georgiou Nikolaidis Konstantinou Vlachos Kostas'],
  latin: ['Carlos Juan Luis Diego Jorge Eduardo Andrés Fernando Ricardo Gabriela Valentina Sofía', 'Rodríguez González Hernández Ramírez Flores Vargas Castillo Ortega Medina Rojas Herrera Mendoza'],
};
export const NAME_POOLS = Object.fromEntries(Object.entries(NP).map(([k, [f, l]]) => [k, { first: f.split(' '), last: l.split(' ') }]));
export function namePoolFor(lang, subregion) {
  const L = lang || '';
  if (/English|Welsh|Scottish/.test(L)) return 'anglo';
  if (/German|Dutch|Luxem|Afrikaans/.test(L)) return 'german';
  if (/French|Breton|Corsican|Haitian/.test(L)) return 'french';
  if (/Italian|Maltese|Sammar/.test(L)) return 'italian';
  if (/Swedish|Danish|Norweg|Iceland|Finnish|Estonian|Faroese/.test(L)) return 'nordic';
  if (/Greek/.test(L)) return 'greek';
  if (/Arabic|Hebrew/.test(L)) return 'arabic';
  if (/Persian|Pashto|Kurdish|Tajik|Balochi/.test(L)) return 'persian';
  if (/Turkish|Azerbaijani|Kazakh|Uzbek|Turkmen|Kyrgyz|Tatar|Uyghur/.test(L)) return 'turkic';
  if (/Mandarin|Cantonese|Min|Wu|Tibetan/.test(L)) return 'chinese';
  if (/Japanese/.test(L)) return 'japanese';
  if (/Korean/.test(L)) return 'korean';
  if (/Hindi|Urdu|Bengali|Punjabi|Marathi|Gujarati|Tamil|Telugu|Kannada|Malayalam|Nepali|Sinhala|Odia|Assamese|Sindhi/.test(L)) return 'indian';
  if (/Vietnam|Thai|Lao|Khmer|Indonesian|Malay|Filipino|Javanese|Burmese|Tetum/.test(L)) return 'seasian';
  if (/Russian|Ukrainian|Belarus|Polish|Czech|Slovak|Slovene|Croat|Serbian|Bosnian|Montenegrin|Macedonian|Bulgarian|Latvian|Lithuanian|Romanian|Hungarian|Georgian|Armenian|Albanian/.test(L)) return 'slavic';
  if (/Spanish|Portuguese|Catalan|Galician|Quechua|Guarani|Aymara/.test(L)) return /South America|Central America|Caribbean/.test(subregion || '') ? 'latin' : 'iberian';
  if (/Africa/.test(subregion || '')) return 'african';
  return 'anglo';
}
export function genPersonName(rng, pool) {
  const P = NAME_POOLS[pool] || NAME_POOLS.anglo;
  return rng.pick(P.first) + ' ' + rng.pick(P.last);
}

export function colorFor(tag) {
  if (COLORS[tag]) return hexToRgb(COLORS[tag]);
  const h = hashStr(tag + 'gd');
  return hsl(h % 360, 0.32 + ((h >> 9) % 30) / 100, 0.42 + ((h >> 17) % 18) / 100);
}

// Party name templates per ideology
export const PARTY_NAMES = {
  democratic: [['Liberal Party', 'Social Democratic Party', 'Conservative Party', 'Christian Democratic Union', 'Labour Party', 'Radical Party', 'Progressive Alliance', 'Green Party', 'People\'s Party', 'Centre Party']],
  monarchy: [['Royalist League', 'Crown Party', 'Loyalist Union', 'Party of the Throne']],
  communist: [['Communist Party of {N}', 'Workers\' Party of {N}', 'Socialist Unity Party', 'Revolutionary Front']],
  fascist: [['{A} National Front', '{A} National Union', 'Party of National Rebirth', '{A} Nationalist Movement']],
  authoritarian: [['{A} Patriotic Front', 'Party of Order', 'National Salvation Council', 'Union for {N}', 'Military Council']],
  nonaligned: [['Independent Bloc', 'Technocratic Union', 'Provisional Council', 'Unity Movement']],
};
