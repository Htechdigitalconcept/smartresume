/** Shared regular expressions and classifiers for resume parsing. */
import { monthFromName, parseDate, toStored } from '@/lib/model/dates';

const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE = `(?:${MONTH}\\.?,?\\s*'?\\d{2,4}|\\d{1,2}[/.]\\d{4}|\\d{4}[/-]\\d{1,2}(?!\\d)|(?:19|20)\\d{2})`;
const PRESENT = '(?:present|current(?:ly)?|till\\s+date|to\\s+date|till\\s+now|until\\s+now|now|ongoing|date)';

const RANGE = new RegExp(`\\(?\\b(${DATE})\\s*(?:-|–|—|\\bto\\b|\\buntil\\b|\\btill\\b)\\s*(${DATE}\\b|${PRESENT}\\b)\\)?`, 'i');
const MONTH_RANGE = new RegExp(`\\b(${MONTH})\\s*(?:-|–|—|to)\\s*(${MONTH})\\.?,?\\s*((?:19|20)\\d{2})\\b`, 'i');
const SINCE = new RegExp(`\\bsince\\s+(${DATE})\\b`, 'i');
const SINGLE = new RegExp(`\\(?\\b(${DATE})\\b\\)?`, 'i');
const PRESENT_ONLY = new RegExp(`^${PRESENT}$`, 'i');

export interface FoundDates {
  start: string;
  end: string;
  current: boolean;
  /** the input with the date text removed */
  rest: string;
}

const stored = (value: string) => {
  const parsed = parseDate(value.replace(/,/g, ' ').replace(/\s+/g, ' '));
  return parsed ? toStored(parsed) : '';
};

const cleanRest = (s: string) =>
  s
    .replace(/\(\s*\)/g, '')
    .replace(/\s*[|,–—-]\s*(?=\t|$)/g, '')
    .replace(/^\s*[|,–—-]\s*/, '')
    .replace(/ {2,}/g, ' ')
    .replace(/^[\t ]+|[\t ]+$/g, '');

export function findDates(text: string, allowSingle = false): FoundDates | null {
  let m = RANGE.exec(text);
  if (m) {
    const current = PRESENT_ONLY.test(m[2]!.trim());
    return {
      start: stored(m[1]!),
      end: current ? '' : stored(m[2]!),
      current,
      rest: cleanRest(text.slice(0, m.index) + text.slice(m.index + m[0].length)),
    };
  }
  m = MONTH_RANGE.exec(text);
  if (m) {
    const year = Number(m[3]);
    return {
      start: toStored({ year, month: monthFromName(m[1]!) }),
      end: toStored({ year, month: monthFromName(m[2]!) }),
      current: false,
      rest: cleanRest(text.slice(0, m.index) + text.slice(m.index + m[0].length)),
    };
  }
  m = SINCE.exec(text);
  if (m) {
    return { start: stored(m[1]!), end: '', current: true, rest: cleanRest(text.replace(m[0], '')) };
  }
  if (allowSingle) {
    m = SINGLE.exec(text);
    if (m) {
      return { start: '', end: stored(m[1]!), current: false, rest: cleanRest(text.slice(0, m.index) + text.slice(m.index + m[0].length)) };
    }
  }
  return null;
}

export const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
export const PHONE = /(?:\+|00)?\s?\(?\d{1,4}\)?(?:[\s.-]?\(?\d{2,4}\)?){2,5}/;
export const URL_PATTERN =
  /\b(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|io|dev|me|net|org|co|ng|uk|app|ai|tech|design|info|xyz|site|online|africa|gh|ke|za|ca|us|in|de|fr|edu|gov)\b(?:\/[^\s|,;()]*)?/i;

export function findPhone(text: string): string | null {
  const m = PHONE.exec(text);
  if (!m) return null;
  const digits = m[0].replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) return null;
  if (findDates(m[0])) return null;
  return m[0].trim();
}

const PLACES =
  /\b(lagos|abuja|port harcourt|ibadan|nsukka|zaria|ile[- ]ife|ogbomoso|ago[- ]iwoye|ota|ijebu[- ]ode|sagamu|onitsha|nnewi|aba|umuahia|warri|ekpoma|abraka|ondo|bauchi|gombe|katsina|dutse|lafia|jalingo|yenagoa|abakaliki|damaturu|birnin kebbi|kano|enugu|benin city|abeokuta|ilorin|jos|kaduna|owerri|uyo|calabar|asaba|akure|osogbo|ado[- ]ekiti|awka|makurdi|minna|lokoja|yola|sokoto|maiduguri|ikeja|lekki|yaba|ogun|oyo|rivers|delta|anambra|edo|kwara|plateau|nigeria|accra|kumasi|ghana|nairobi|mombasa|kenya|kigali|rwanda|kampala|uganda|dar es salaam|tanzania|johannesburg|cape town|pretoria|south africa|cairo|egypt|dakar|senegal|abidjan|london|manchester|birmingham|leeds|glasgow|united kingdom|england|scotland|new york|san francisco|seattle|austin|boston|chicago|united states|usa|toronto|vancouver|montreal|canada|berlin|munich|germany|dubai|abu dhabi|uae|qatar|doha|riyadh|india|bangalore|bengaluru|mumbai|delhi|pune|paris|france|amsterdam|netherlands|dublin|ireland|madrid|spain|lisbon|portugal|stockholm|sweden|sydney|melbourne|australia|remote|hybrid)\b/i;

export function looksLikeLocation(s: string): boolean {
  const t = s.trim();
  if (!t || t.length > 60 || /@|https?:|www\./i.test(t) || t.split(/\s+/).length > 6) return false;
  if (PLACES.test(t)) return !ORG_WORDS.test(t.replace(/\bnigeria\b/i, ''));
  return /^[\p{Lu}][\p{L} .'-]+,\s*(?:[A-Z]{2}|[\p{Lu}][\p{L} ]* State)$/u.test(t);
}

export const TITLE_WORDS =
  /\b(engineer(?:ing)?|developer|manager|officer|analyst|assistant|intern(?:ship)?|lead|director|specialist|consultant|designer|accountant|teacher|nurse|coordinator|supervisor|executive|representative|administrator|associate|head|president|founder|co-?founder|volunteer|instructor|lecturer|technician|clerk|cashier|agent|marketer|writer|editor|researcher|trainee|corps member|architect|scientist|strategist|advis[oe]r|controller|auditor|secretary|receptionist|operator|pharmacist|doctor|lawyer|counsel|paralegal|chef|driver|tutor|treasurer|captain|ambassador|freelancer|contractor|producer|planner|recruiter|generalist|trader|banker|teller|surveyor|inspector|estimator|foreman|mechanic|electrician|photographer|videographer|animator|tester|devops|cto|ceo|coo|cfo|cmo|vp)s?\b/i;

export const ORG_WORDS =
  /\b(ltd|limited|inc|llc|llp|plc|gmbh|corp|corporation|company|group|holdings|bank|technologies|solutions|systems|services|consult(?:ing|ancy)|agency|ministry|commission|university|college|polytechnic|school|academy|institute|hospital|clinic|foundation|ngo|initiative|network|media|studios?|labs|enterprises?|industries|international|ventures|partners|associates|church|club|society|association|council|authority|board|hub|digital|motors|telecom|insurance|microfinance|energy)\b/i;

export const DEGREE =
  /(?<![\p{L}])(b\.?\s?f\.?\s?a\.?|m\.?\s?f\.?\s?a\.?|b\.?\s?des\.?|m\.?\s?des\.?|b\.?\s?com\.?|b\.?\s?sc\.?|b\.?a\.?(?![\p{L}])|b\.?\s?eng\.?|b\.?\s?tech\.?|b\.?\s?ed\.?|ll\.?\s?b\.?|mbbs|b\.?\s?pharm\.?|m\.?\s?sc\.?|m\.a\.|mba|m\.?\s?eng\.?|m\.?\s?phil\.?|ph\.?\s?d\.?|doctorate|hnd|ond|nce|pgd|postgraduate diploma|national diploma|higher national diploma|diploma|bachelor(?:'|’)?s?(?: of (?:science|arts|engineering|technology|education|laws|business administration|medicine|pharmacy|commerce))?(?: degree)?|master(?:'|’)?s?(?: of (?:science|arts|engineering|technology|education|laws|business administration|public health|philosophy))?(?: degree)?|associate(?:'|’)?s? degree|ssce|wassce|waec|neco|gce a[- ]?levels?|a-levels?|high school diploma|senior secondary school certificate(?: examination)?|secondary school(?: certificate)?|first school leaving certificate|fslc)(?![\p{L}])/iu;

export const SCHOOL =
  /\b(university|college|polytechnic|institute|academy|school|unilag|covenant|babcock|futa|futo|lasu|unn|oau|uniben|unilorin|uniport|abu)\b/i;

export const GRADE =
  /\b(first[- ]class(?: honou?rs)?|second[- ]class(?: honou?rs)?,?(?:\s*\((?:upper|lower)(?: division)?\)|\s+(?:upper|lower)(?: division)?)?|2[:.]1|2[:.]2|third[- ]class|distinction|upper credit|lower credit|merit|c?gpa\s*[:-]?\s*\d(?:\.\d+)?(?:\s*(?:\/|out of)\s*\d(?:\.\d+)?)?)/i;
