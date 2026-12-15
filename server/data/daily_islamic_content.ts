import type {
  DailyIslamicContentPayload,
  IslamicCalendarEventItem,
} from '../../src/types/islamic.ts';
import { getSurahById } from '../services/quranRepository.ts';
import { VERIFIED_ADHKAR } from './adhkar_verified.ts';

const DAILY_AYAH_REFS: Array<{ surahId: number; verseNumber: number }> = [
  { surahId: 2, verseNumber: 286 },
  { surahId: 94, verseNumber: 5 },
  { surahId: 13, verseNumber: 28 },
  { surahId: 3, verseNumber: 139 },
  { surahId: 65, verseNumber: 3 },
  { surahId: 2, verseNumber: 152 },
  { surahId: 39, verseNumber: 53 },
  { surahId: 54, verseNumber: 17 },
  { surahId: 29, verseNumber: 69 },
  { surahId: 16, verseNumber: 97 },
  { surahId: 67, verseNumber: 2 },
  { surahId: 55, verseNumber: 60 },
  { surahId: 17, verseNumber: 9 },
  { surahId: 35, verseNumber: 29 },
];

const VERIFIED_HADITHS = [
  {
    text: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    narrator: 'عن عثمان بن عفان رضي الله عنه',
    reference: 'صحيح البخاري (٥٠٢٧)',
  },
  {
    text: 'الْمَاهِرُ بِالْقُرْآنِ مَعَ السَّفَرَةِ الْكِرَامِ الْبَرَرَةِ، وَالَّذِي يَقْرَأُ الْقُرْآنَ وَيَتَتَعْتَعُ فِيهِ وَهُوَ عَلَيْهِ شَاقٌّ لَهُ أَجْرَانِ',
    narrator: 'عن عائشة رضي الله عنها',
    reference: 'صحيح مسلم (٧٩٨)',
  },
  {
    text: 'اقْرَءُوا الْقُرْآنَ فَإِنَّهُ يَأْتِي يَوْمَ الْقِيَامَةِ شَفِيعًا لِأَصْحَابِهِ',
    narrator: 'عن أبي أمامة الباهلي رضي الله عنه',
    reference: 'صحيح مسلم (٨٠٤)',
  },
  {
    text: 'تَعَاهَدُوا الْقُرْآنَ، فَوَالَّذِي نَفْسِي بِيَدِهِ لَهُوَ أَشَدُّ تَفَصِّيًا مِنَ الإِبِلِ فِي عُقُلِهَا',
    narrator: 'عن أبي موسى الأشعري رضي الله عنه',
    reference: 'صحيح البخاري (٥٠٣٣)',
  },
  {
    text: 'مَا اجْتَمَعَ قَوْمٌ فِي بَيْتٍ مِنْ بُيُوتِ اللَّهِ يَتْلُونَ كِتَابَ اللَّهِ وَيَتَدَارَسُونَهُ بَيْنَهُمْ إِلَّا نَزَلَتْ عَلَيْهِمُ السَّكِينَةُ وَغَشِيَتْهُمُ الرَّحْمَةُ',
    narrator: 'عن أبي هريرة رضي الله عنه',
    reference: 'صحيح مسلم (٢٦٩٩)',
  },
  {
    text: 'أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ تَعَالَى أَدْوَمُهَا وَإِنْ قَلَّ',
    narrator: 'عن عائشة رضي الله عنها',
    reference: 'صحيح البخاري (٦٤٦٤) وصحيح مسلم (٧٨٣)',
  },
  {
    text: 'مَثَلُ الَّذِي يَذْكُرُ رَبَّهُ وَالَّذِي لَا يَذْكُرُ رَبَّهُ مَثَلُ الْحَيِّ وَالْمَيِّتِ',
    narrator: 'عن أبي موسى الأشعري رضي الله عنه',
    reference: 'صحيح البخاري (٦٤٠٧)',
  },
];

const VERIFIED_DUAS = [
  {
    title: 'دعاء الهداية والثبات',
    text: 'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً ۚ إِنَّكَ أَنتَ الْوَهَّابُ',
    reference: 'سورة آل عمران: ٨',
  },
  {
    title: 'دعاء العلم النافع',
    text: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
    reference: 'سنن ابن ماجه (٩٢٥) وصححه الألباني',
  },
  {
    title: 'دعاء خيري الدنيا والآخرة',
    text: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
    reference: 'سورة البقرة: ٢٠١ · صحيح البخاري (٤٥٢٢)',
  },
  {
    title: 'دعاء الإعانة على الذكر',
    text: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ',
    reference: 'سنن أبي داود (١٥٢٢) والنسائي',
  },
  {
    title: 'دعاء شرح الصدر',
    text: 'رَبِّ اشْرَحْ لِي صَدْرِي ۝ وَيَسِّرْ لِي أَمْرِي ۝ وَاحْلُلْ عُقْدَةً مِّن لِّسَانِي ۝ يَفْقَهُوا قَوْلِي',
    reference: 'سورة طه: ٢٥–٢٨',
  },
];

const MEMORIZATION_TIPS = [
  {
    title: 'قاعدة الربط بين الآيات',
    body: 'بعد حفظ كل آية جديدة، كررها مع الآية السابقة ثلاث مرات متواصلة دون توقف لترسيخ الانتقال الذهني بين نهايات الآيات وبداياتها.',
  },
  {
    title: 'تثبيت الحفظ بالصلاة',
    body: 'اجعل المقطع الذي تحفظه اليوم وردك في السنن الرواتب أو قيام الليل؛ فالقراءة في الصلاة تنقل الآيات من الذاكرة المؤقتة إلى الذاكرة الدائمة.',
  },
  {
    title: 'المراجعة المتباعدة قبل الجديد',
    body: 'خصّص الثلثين الأولين من وقتك لمراجعة المحفوظ القديم والآيات المتعثرة قبل البدء في حفظ وجه جديد.',
  },
  {
    title: 'الاستماع المتأني قبل التسميع',
    body: 'استمع إلى المقطع من قارئ متقن ثلاث مرات وأنت تنظر في المصحف لتتطابق الصورة البصرية مع السمعية قبل التسميع الغيبي.',
  },
  {
    title: 'القليل الدائم خير من الكثير المنقطع',
    body: 'حفظ خمس آيات يومياً مع إتقانها وتكرارها أسبوعياً أثبتُ وأبرك من حفظ صفحة كاملة دون تعاهد.',
  },
];

export const ISLAMIC_OCCASIONS: IslamicCalendarEventItem[] = [
  {
    id: 'new_year',
    hijriMonth: 1,
    hijriDay: 1,
    titleAr: 'رأس السنة الهجرية',
    descriptionAr: 'بداية شهر محرم والعام الهجري الجديد.',
    category: 'major',
  },
  {
    id: 'tasua',
    hijriMonth: 1,
    hijriDay: 9,
    titleAr: 'يوم تاسوعاء',
    descriptionAr: 'يُستحب صيامه مع يوم عاشوراء اقتداءً بسنة النبي ﷺ.',
    category: 'fasting',
  },
  {
    id: 'ashura',
    hijriMonth: 1,
    hijriDay: 10,
    titleAr: 'يوم عاشوراء',
    descriptionAr: 'صيامه يكفّر السنة الماضية (صحيح مسلم ١١٦٢).',
    category: 'fasting',
  },
  {
    id: 'shaban_15',
    hijriMonth: 8,
    hijriDay: 15,
    titleAr: 'منتصف شعبان',
    descriptionAr: 'من الأيام البيض في شهر شعبان المبارك.',
    category: 'fasting',
  },
  {
    id: 'ramadan_start',
    hijriMonth: 9,
    hijriDay: 1,
    titleAr: 'غرة شهر رمضان المبارك',
    descriptionAr: 'شهر الصيام والقيام ونزول القرآن الكريم.',
    category: 'major',
  },
  {
    id: 'ramadan_last10',
    hijriMonth: 9,
    hijriDay: 21,
    titleAr: 'بداية العشر الأواخر من رمضان',
    descriptionAr: 'تُتحرى فيها ليلة القدر في الليالي الوترية.',
    category: 'season',
  },
  {
    id: 'eid_fitr',
    hijriMonth: 10,
    hijriDay: 1,
    titleAr: 'عيد الفطر المبارك',
    descriptionAr: 'أول أيام شهر شوال ويوم الجائزة بعد صيام رمضان.',
    category: 'major',
  },
  {
    id: 'dhul_hijjah_start',
    hijriMonth: 12,
    hijriDay: 1,
    titleAr: 'أوائل عشر ذي الحجة',
    descriptionAr: 'ما من أيام العمل الصالح فيهن أحب إلى الله من هذه الأيام (البخاري).',
    category: 'season',
  },
  {
    id: 'arafah',
    hijriMonth: 12,
    hijriDay: 9,
    titleAr: 'يوم عرفة',
    descriptionAr: 'صيامه يكفر السنة الماضية والباقية لغير الحاج (صحيح مسلم ١١٦٢).',
    category: 'major',
  },
  {
    id: 'eid_adha',
    hijriMonth: 12,
    hijriDay: 10,
    titleAr: 'عيد الأضحى المبارك',
    descriptionAr: 'يوم النحر الأعظم وتليه أيام التشريق (١١–١٣ ذو الحجة).',
    category: 'major',
  },
];

export function getDailyIslamicContent(date = new Date()): DailyIslamicContentPayload {
  const dateKey = date.toISOString().slice(0, 10);
  const startOfYear = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor(
    (date.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)
  );

  const ayahRef = DAILY_AYAH_REFS[dayOfYear % DAILY_AYAH_REFS.length];
  const surah = getSurahById(ayahRef.surahId);
  const ayahObj = surah?.ayahs.find((a) => a.numberInSurah === ayahRef.verseNumber);

  const hadith = VERIFIED_HADITHS[dayOfYear % VERIFIED_HADITHS.length];
  const dua = VERIFIED_DUAS[dayOfYear % VERIFIED_DUAS.length];
  const dhikr = VERIFIED_ADHKAR[dayOfYear % VERIFIED_ADHKAR.length];
  const memorizationTip = MEMORIZATION_TIPS[dayOfYear % MEMORIZATION_TIPS.length];

  return {
    dateKey,
    ayah: {
      surahId: ayahRef.surahId,
      surahName: surah?.name ?? 'سورة البقرة',
      verseNumber: ayahRef.verseNumber,
      uthmaniText:
        ayahObj?.uthmani ??
        'لَا يُكَلِّفُ ٱللَّهُ نَفْسًا إِلَّا وُسْعَهَا',
    },
    hadith,
    dua,
    dhikr,
    memorizationTip,
  };
}
