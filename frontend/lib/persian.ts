export const SECTOR_LABELS: Record<string, string> = {
  agriculture: "کشاورزی",
  livestock: "دامپروری",
  fisheries: "شیلات",
  tourism: "گردشگری",
  holding: "هلدینگ",
};

export const AI_BREAKDOWN_LABELS: Record<string, string> = {
  resource_fit: "تناسب با منابع روستا",
  infrastructure_fit: "آمادگی زیرساخت",
  market_fit: "کشش و دسترسی بازار",
  budget_efficiency: "بهره‌وری و توجیه بودجه",
  execution_risk: "امتیاز کنترل ریسک اجرا",
  sector_capacity: "ظرفیت تخصصی بخش",
  water_compatibility: "سازگاری با منابع آب",
  infrastructure: "وضعیت زیرساخت",
  market_access: "دسترسی به بازار فروش",
  social_readiness: "آمادگی اجتماعی و راهبری",
};

export const SECTOR_COLORS: Record<string, string> = {
  agriculture: "#059669",
  livestock: "#d97706",
  fisheries: "#0284c7",
  tourism: "#7c3aed",
};

export const PROJECT_STATUS_LABELS: Record<string, string> = {
  draft: "پیش‌نویس",
  submitted: "ارسال‌شده",
  under_review: "در دست بررسی",
  approved: "مصوب",
  rejected: "ردشده",
  in_progress: "در حال اجرا",
  paused: "متوقف موقت",
  revision_requested: "نیازمند اصلاحیه",
  completed: "تکمیل‌شده",
};

export const PROJECT_ACTION_LABELS: Record<string, string> = {
  submit: "ارسال پیشنهاد برای بررسی",
  review: "آغاز بررسی تخصصی",
  approve: "تصویب طرح",
  reject: "رد طرح",
  start: "آغاز عملیات اجرایی",
  pause: "توقف موقت پروژه",
  resume: "ازسرگیری اجرا",
  request_revision: "درخواست اصلاحیه",
  complete: "تکمیل و تحویل نهایی",
};

export const ROLE_LABELS: Record<string, string> = {
  holding_admin: "مدیر کل سامانه هلدینگ",
  holding_exec: "هیئت‌مدیره / مدیر اجرایی هلدینگ",
  company_ceo: "مدیرعامل شرکت تابعه",
  finance_deputy: "معاون مالی و سرمایه‌گذاری",
  planning_deputy: "معاون طرح و برنامه",
  company_pm: "مدیر پروژه شرکت تابعه",
  provincial_manager: "مدیر استانی",
  provincial_rep: "نماینده استانی",
  village_lead: "راهبر و کمربسته روستا",
  executor: "مجری میدانی پروژه",
  supervisor: "ناظر فنی و کیفیت",
  evaluator: "ارزیاب اثربخشی و پایداری",
  support_agent: "کارشناس پشتیبانی و SLA",
  public_user: "کاربر عادی / شهروند",
};

export const WATER_STATUS_LABELS: Record<string, string> = {
  abundant: "فراوان و پایدار",
  moderate: "متوسط",
  scarce: "کم‌آب",
  critical: "بحرانی (تنش آبی)",
};

export const SELECTION_STATUS_LABELS: Record<string, string> = {
  candidate: "نامزد اولیه",
  shortlisted: "فهرست کوتاه",
  selected: "منتخب نهایی",
  rejected: "عدم انتخاب",
};

export const REPORT_TYPE_LABELS: Record<string, string> = {
  daily: "گزارش روزانه",
  periodic: "گزارش دوره‌ای",
  milestone: "گزارش نقطه عطف",
  final: "گزارش نهایی",
};

export const INSPECTION_STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار بازرسی",
  approved: "تأیید ناظر",
  rejected: "رد ناظر",
  discrepancy: "ثبت مغایرت",
  revision_requested: "درخواست اصلاحیه",
};

export const SEVERITY_LABELS: Record<string, string> = {
  low: "کم",
  medium: "متوسط",
  high: "زیاد",
  critical: "بحرانی",
};

export const DISCREPANCY_STATUS_LABELS: Record<string, string> = {
  open: "باز",
  in_progress: "در حال رفع",
  resolved: "رفع‌شده",
  verified: "تأیید نهایی ناظر",
};

export const VERDICT_LABELS: Record<string, string> = {
  self_reliant: "خوداتکا و پایدار",
  transitioning: "در حال گذار به خوداتکایی",
  dependent: "وابسته به حمایت بیرونی",
};

export const TICKET_CATEGORY_LABELS: Record<string, string> = {
  technical: "فنی و زیرساخت",
  financial: "مالی و بودجه",
  governance: "حاکمیتی و مجوزها",
  field: "عملیات میدانی",
  complaint: "شکایت / مغایرت",
};

export const TICKET_PRIORITY_LABELS: Record<string, string> = {
  urgent: "فوری",
  normal: "عادی",
  suggestion: "پیشنهاد",
};

export const TICKET_STATUS_LABELS: Record<string, string> = {
  open: "باز",
  assigned: "ارجاع‌شده",
  in_progress: "در حال پیگیری",
  resolved: "حل‌شده",
  closed: "بسته",
};

export const FEEDBACK_CATEGORY_LABELS: Record<string, string> = {
  suggestion: "پیشنهاد مردمی",
  complaint: "شکایت یا گزارش مشکل",
  question: "پرسش عمومی",
  appreciation: "قدردانی",
};

export const FEEDBACK_STATUS_LABELS: Record<string, string> = {
  received: "ثبت اولیه",
  assigned: "ارجاع به شرکت تابعه",
  in_progress: "در دست بررسی",
  answered: "پاسخ‌داده‌شده",
  closed: "بسته‌شده",
};

export const CLASSIFICATION_LABELS: Record<string, string> = {
  public: "عمومی",
  internal: "داخلی",
  confidential: "محرمانه",
};

export const VALIDATION_STATUS_LABELS: Record<string, string> = {
  draft: "پیش‌نویس",
  verified: "راستی‌آزمایی‌شده",
  audited: "ممیزی‌شده",
};

export function formatFaNumber(value: number | string | null | undefined, digits = 0): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(num)) return String(value);
  return num.toLocaleString("fa-IR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatRial(value: number | null | undefined): string {
  if (value === null || value === undefined) return "محرمانه / نامشخص";
  if (value >= 1_000_000_000) {
    return `${formatFaNumber(value / 1_000_000_000, 2)} میلیارد ریال`;
  }
  if (value >= 1_000_000) {
    return `${formatFaNumber(value / 1_000_000, 1)} میلیون ریال`;
  }
  return `${formatFaNumber(value)} ریال`;
}

export function formatFaDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "short",
      day: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}
