# سامانه جامع راهبری، عملیات و ارزیابی اثربخشی «طرح هزار روستا»
**متعلق به گروه اقتصاد مردمی (کشاورزی، دامداری، شیلات، گردشگری)**

این مخزن شامل معماری یکپارچه، کدهای اجرایی، اپلیکیشن آفلاین اندروید، سرویس هوش مصنوعی سازمانی، زیرساخت استقرار و مستندات کامل سامانه طرح هزار روستا است.

## اجزای سامانه
| بخش | فناوری | مسیر | توضیح |
|---|---|---|---|
| **Backend API** | Laravel 11 (Modular Monolith) + PostgreSQL/PostGIS (با سازگاری SQLite لوکال) | `backend/` | هسته RBAC+ABAC، عملیات پروژه، روستاها، GIS، اثربخشی، پشتیبانی و درگاه عمومی |
| **Frontend & Public Portal** | Next.js + TypeScript + Tailwind RTL + Leaflet | `frontend/` | پنل‌های نقش‌محور مدیریتی، نقشه چندلایه ایران، داشبوردها و درگاه عمومی مردم |
| **AI & Secure RAG** | Python 3.13 + FastAPI | `ai-service/` | تحلیل تناسب طرح، حافظه سازمانی مجوزمحور، تشخیص مغایرت و تحلیل بازخورد مردم |
| **Android Field App** | Kotlin + Jetpack Compose + Room + WorkManager + Keystore | `android/` | ثبت میدانی آفلاین (عکس، GPS، فرم) و همگام‌سازی Idempotent با مدیریت تعارض |
| **Infrastructure & Security** | Docker Compose + Nginx + WAF + Prometheus/Grafana/Loki | `infra/` | استقرار کانتینری، Reverse Proxy امن، پایش، CI/CD و Backup/Restore |
| **Documentation** | Markdown + OpenAPI + Mermaid | `Documentation/` | ۱۶ سند الزامی مهندسی، امنیت STRIDE، ERD، آزمون و بهره‌برداری |

## وضعیت محیط توسعه فعلی (لوکال)
- **موجود روی سیستم میزبان:** PHP 8.3/8.4، Composer 2.10، Node.js 22، Python 3.13، Java 17، Android SDK (API 34–37)، Redis 5، MySQL 8.4، Nginx 1.30، Git.
- **نکته مهم محیطی:** سرویس Docker Daemon و PostgreSQL محلی در این ماشین فعال نیستند (جزئیات در `OPEN_DECISIONS.md`). بنابراین پروژه طوری مهندسی شده که:
  1. در **Staging/Production** با `infra/docker-compose.yml` روی **PostgreSQL + PostGIS + Redis + MinIO + Nginx** اجرا شود.
  2. در **محیط توسعه و آزمون لوکال** تمام سرویس‌ها بومی (Laravel + SQLite Spatial Abstraction، Next.js، FastAPI، Pytest، PHPUnit) بدون خطا اجرا و راستی‌آزمایی شوند.

## شروع سریع لوکال
جزئیات کامل راه‌اندازی در `Documentation/10_DEPLOYMENT_AND_INSTALL_GUIDE.md` آمده است.
- Backend: `cd backend && php artisan serve`
- AI Service: `cd ai-service && uvicorn app.main:app --port 8001`
- Frontend: `cd frontend && npm run dev`
