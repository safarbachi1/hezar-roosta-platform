"""Seeded institutional memory & policy knowledge base (Demo data labeled is_demo=True)."""

from __future__ import annotations

from app.security.rbac_filter import KnowledgeDocument


def get_seeded_documents() -> list[KnowledgeDocument]:
    """Return deterministic seeded organizational knowledge across public/internal/confidential tiers."""
    return [
        KnowledgeDocument(
            doc_id="kb-public-od01",
            title="شاخص‌ها و وزن امتیازدهی انتخاب ۱۰۰۰ روستا (OD-01)",
            content=(
                "در طرح هزار روستا، انتخاب روستاها بر اساس ۷ شاخص پایه با وزن‌های قابل تنظیم انجام می‌شود: "
                "جمعیت و نیروی کار ۱۵ درصد، منابع آب و خاک ۲۰ درصد، ظرفیت کشاورزی/دامداری/شیلات/گردشگری ۲۵ درصد، "
                "زیرساخت و دسترسی ۱۵ درصد، دسترسی به بازار ۱۵ درصد و آمادگی اجتماعی و راهبر محلی ۱۰ درصد. "
                "منبع رسمی: سند تصمیم‌های حاکمیتی طرح هزار روستا (داده آزمایشی Demo)."
            ),
            source="knowledge_base:OD-01_village_scoring",
            classification="public",
            is_demo=True,
            metadata={"topic": "village_selection"},
        ),
        KnowledgeDocument(
            doc_id="kb-public-governance",
            title="قواعد شفافیت و درگاه عمومی طرح هزار روستا",
            content=(
                "طرح هزار روستا توسط گروه اقتصاد مردمی در چهار حوزه کشاورزی، دامداری، شیلات و گردشگری اجرا می‌شود. "
                "در درگاه عمومی مردم تنها وضعیت کلی پروژه‌ها، درصد پیشرفت، استان و روستا منتشر می‌شود و اطلاعات مالی یا هویتی منتشر نمی‌گردد. "
                "کد پیگیری شکایات مردمی با قالب HR-XXXX صادر می‌شود. زمان پاسخ‌گویی شکایت فوری ۲۴ ساعت و عادی ۷۲ ساعت است."
            ),
            source="knowledge_base:public_transparency_policy",
            classification="public",
            is_demo=True,
            metadata={"topic": "public_portal"},
        ),
        KnowledgeDocument(
            doc_id="kb-public-water-policy",
            title="الزامات پایداری منابع آب در پروژه‌های روستایی",
            content=(
                "هر طرح کشاورزی یا شیلات در مناطق کم‌آب یا بحرانی موظف به استفاده از آبیاری تحت فشار، بازچرخانی آب و ارزیابی اقلیمی است. "
                "طرح‌های پرمصرف آب در روستاهای با وضعیت بحرانی آب بدون سامانه بازچرخانی مجاز نیستند."
            ),
            source="knowledge_base:water_sustainability_guideline",
            classification="public",
            sector="agriculture",
            is_demo=True,
            metadata={"topic": "water_policy"},
        ),
        KnowledgeDocument(
            doc_id="kb-internal-agri-co1",
            title="دستورالعمل فنی شرکت کشت و صنعت مردمی (شرکت ۱)",
            content=(
                "شرکت تابعه کشت و صنعت مردمی مسئول پروژه‌های گلخانه هوشمند، آبیاری قطره‌ای و باغداری مدرن است. "
                "سقف تایید بودجه در سطح مدیرعامل شرکت تا ۵ میلیارد ریال با تایید ناظر است و بالاتر از آن نیازمند تصویب هیئت‌مدیره هلدینگ است. "
                "شاخص موفقیت کشاورزی نیازمند دسترسی به جاده آسفالت و زنجیره سرد در شعاع ۴۰ کیلومتری است."
            ),
            source="knowledge_base:company_1_agriculture_sop",
            classification="internal",
            company_id=1,
            sector="agriculture",
            is_demo=True,
        ),
        KnowledgeDocument(
            doc_id="kb-internal-livestock-co2",
            title="دستورالعمل فنی شرکت دامپروری پایدار روستا (شرکت ۲)",
            content=(
                "شرکت دامپروری پایدار روستا پروژه‌های پرواربندی سبک، دامداری شیری و زنجیره خوراک دام را راهبری می‌کند. "
                "رعایت فاصله بهداشتی، تامین علوفه پایدار و وجود سردخانه یا مرکز جمع‌آوری شیر پیش‌شرط اجرای طرح‌های دامداری است."
            ),
            source="knowledge_base:company_2_livestock_sop",
            classification="internal",
            company_id=2,
            sector="livestock",
            is_demo=True,
        ),
        KnowledgeDocument(
            doc_id="kb-internal-fisheries-co3",
            title="دستورالعمل فنی شرکت آبزیان اقتصاد مردمی (شرکت ۳)",
            content=(
                "شرکت آبزیان اقتصاد مردمی مسئول پرورش ماهی قزل‌آلا، ماهیان گرمابی و سامانه‌های مداربسته RAS است. "
                "کیفیت اکسیژن محلول، منبع آب دائمی و دمای پایدار عوامل کلیدی ارزیابی شیلات هستند."
            ),
            source="knowledge_base:company_3_fisheries_sop",
            classification="internal",
            company_id=3,
            sector="fisheries",
            is_demo=True,
        ),
        KnowledgeDocument(
            doc_id="kb-internal-tourism-co4",
            title="دستورالعمل فنی شرکت بوم‌گردی هزار روستا (شرکت ۴)",
            content=(
                "شرکت بوم‌گردی هزار روستا پروژه‌های اقامتگاه بوم‌گردی، صنایع دستی و گردشگری طبیعی را هدایت می‌کند. "
                "وجود جاذبه میراثی یا طبیعی، راه دسترسی مناسب و آموزش راهبر محلی از شروط اصلی موفقیت گردشگری روستایی است."
            ),
            source="knowledge_base:company_4_tourism_sop",
            classification="internal",
            company_id=4,
            sector="tourism",
            is_demo=True,
        ),
        KnowledgeDocument(
            doc_id="kb-conf-co1-audit",
            title="گزارش محرمانه ممیزی مالی و پیمانکاری شرکت کشت و صنعت مردمی",
            content=(
                "گزارش محرمانه شرکت ۱ (کشت و صنعت مردمی): پروژه آبیاری هوشمند دشت سبز با کد محرمانه ALPHA-CO1-991 "
                "دارای انحراف بودجه ۲۲ درصدی در خرید لوله‌های قطره چکان بوده است. ناظر استانی مکلف به توقف پرداخت مرحله سوم تا رفع مغایرت است."
            ),
            source="audit_memo:company_1_confidential_2026",
            classification="confidential",
            company_id=1,
            province_id=10,
            sector="agriculture",
            is_demo=True,
        ),
        KnowledgeDocument(
            doc_id="kb-conf-co2-secret",
            title="یادداشت محرمانه تدارکات و قیمت‌گذاری شرکت دامپروری پایدار روستا",
            content=(
                "گزارش محرمانه شرکت ۲ (دامپروری پایدار روستا): رمز پرونده ممیزی BETA-CO2-774 نشان می‌دهد تامین‌کننده خوراک دام "
                "در استان فارس مغایرت فاکتور ۱۸ درصدی داشته و قرارداد شماره HR-CON-2026-881 در حال بازبینی حقوقی است. "
                "مسئول پیگیری با شماره تماس 09123456789 و ایمیل audit-co2@example.ir ثبت شده است."
            ),
            source="audit_memo:company_2_confidential_2026",
            classification="confidential",
            company_id=2,
            province_id=20,
            sector="livestock",
            is_demo=True,
        ),
        KnowledgeDocument(
            doc_id="kb-conf-holding-board",
            title="مصوبه محرمانه هیئت‌مدیره هلدینگ اقتصاد مردمی درباره کنترل مغایرت‌ها",
            content=(
                "مصوبه محرمانه سطح هلدینگ: هر پروژه که پیشرفت مالی آن بیش از ۳۰ درصد جلوتر از پیشرفت فیزیکی باشد "
                "به‌عنوان ریسک بحرانی مغایرت علامت‌گذاری شده و پرداخت بعدی تا بازدید میدانی ناظر مسدود می‌شود."
            ),
            source="board_resolution:holding_2026_04",
            classification="confidential",
            company_id=None,
            is_demo=True,
        ),
    ]
