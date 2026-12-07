export interface DemoAccountPreset {
  role: string;
  roleLabel: string;
  name: string;
  email: string;
  password: string;
  scope: string;
  mfa: boolean;
}

export const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    role: "holding_admin",
    roleLabel: "مدیر کل سامانه هلدینگ",
    name: "علی محمدی",
    email: "admin@hezarroosta.ir",
    password: "Demo@Admin1405!",
    scope: "کل هلدینگ",
    mfa: true,
  },
  {
    role: "holding_exec",
    roleLabel: "هیئت‌مدیره هلدینگ",
    name: "دکتر سارا کریمی",
    email: "exec@hezarroosta.ir",
    password: "Demo@Exec1405!",
    scope: "کل هلدینگ",
    mfa: true,
  },
  {
    role: "company_ceo",
    roleLabel: "مدیرعامل کشت و صنعت",
    name: "مهندس رضا اکبری",
    email: "ceo.agri@hezarroosta.ir",
    password: "Demo@CeoAgri1405!",
    scope: "شرکت کشاورزی",
    mfa: true,
  },
  {
    role: "company_pm",
    roleLabel: "مدیر پروژه کشاورزی",
    name: "حسین ناصری",
    email: "pm.agri@hezarroosta.ir",
    password: "Demo@PmAgri1405!",
    scope: "شرکت کشاورزی",
    mfa: false,
  },
  {
    role: "company_pm",
    roleLabel: "مدیر پروژه شیلات",
    name: "ندا قاسمی",
    email: "pm.fish@hezarroosta.ir",
    password: "Demo@PmFish1405!",
    scope: "شرکت آبزیان",
    mfa: false,
  },
  {
    role: "provincial_rep",
    roleLabel: "نماینده استان گیلان",
    name: "جواد حسینی",
    email: "rep.gilan@hezarroosta.ir",
    password: "Demo@RepGilan1405!",
    scope: "استان گیلان",
    mfa: false,
  },
  {
    role: "village_lead",
    roleLabel: "راهبر روستای ماسوله",
    name: "محمد تقی‌پور",
    email: "lead.masouleh@hezarroosta.ir",
    password: "Demo@Lead1405!",
    scope: "روستای ماسوله",
    mfa: false,
  },
  {
    role: "executor",
    roleLabel: "مجری میدانی کشاورزی",
    name: "کاظم فرهادی",
    email: "executor.agri@hezarroosta.ir",
    password: "Demo@ExecAgri1405!",
    scope: "پروژه قلات",
    mfa: false,
  },
  {
    role: "supervisor",
    roleLabel: "ناظر فنی و کیفیت",
    name: "مهندس امیر صادقی",
    email: "supervisor.north@hezarroosta.ir",
    password: "Demo@Super1405!",
    scope: "پروژه‌های تخصیص‌یافته",
    mfa: true,
  },
  {
    role: "evaluator",
    roleLabel: "ارزیاب اثربخشی",
    name: "دکتر فاطمه علوی",
    email: "evaluator@hezarroosta.ir",
    password: "Demo@Eval1405!",
    scope: "کل هلدینگ",
    mfa: false,
  },
  {
    role: "support_agent",
    roleLabel: "کارشناس پشتیبانی و SLA",
    name: "زهرا مرادی",
    email: "support@hezarroosta.ir",
    password: "Demo@Support1405!",
    scope: "مرکز پشتیبانی",
    mfa: false,
  },
];
