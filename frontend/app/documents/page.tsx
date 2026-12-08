"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Eye, FileText, FolderOpen, Loader2, Printer, Trash2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { downloadRtlWordDoc, printRtlPdf } from "@/lib/document-export";
import { formatFaDate } from "@/lib/persian";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

interface SavedDocumentItem {
  id: number;
  title: string;
  doc_type: string;
  format: string;
  author_name?: string | null;
  created_at: string;
  content_html: string;
  metadata_json?: Record<string, unknown> | null;
}

export default function DocumentsPage() {
  const { user } = useAuth();
  const [docs, setDocs] = useState<SavedDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<SavedDocumentItem | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<SavedDocumentItem[]>("/documents?per_page=50");
      setDocs(res.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت فهرست مستندات.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadDocs();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadDocs]);

  async function handleDelete(id: number) {
    try {
      await apiFetch(`/documents/${id}`, { method: "DELETE" });
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در حذف سند.");
    }
  }

  return (
    <AppShell
      title="مستندات و آرشیو گزارش‌های ارزیابی"
      subtitle="اسناد ذخیره‌شده مقایسه امتیاز انسانی و هوش مصنوعی با قابلیت دریافت خروجی Word و PDF راست‌چین فارسی"
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : docs.length === 0 ? (
        <Card>
          <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
            <FolderOpen className="mx-auto mb-2 h-8 w-8 opacity-40" />
            هنوز مستندی ذخیره نشده است. پس از ارزیابی مقایسه‌ای روستاها می‌توانید گزارش را در این بخش ذخیره کنید.
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {docs.map((doc) => (
            <Card key={doc.id}>
              <div className="flex h-full flex-col justify-between gap-3 text-xs">
                <div>
                  <div className="font-extrabold text-[var(--text-primary)]">{doc.title}</div>
                  <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    ثبت‌کننده: {doc.author_name || "کاربر سامانه"} • {formatFaDate(doc.created_at)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-color)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    مشاهده
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadRtlWordDoc(`doc-${doc.id}`, doc.content_html)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 font-bold text-sky-800 hover:bg-sky-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Word
                  </button>
                  <button
                    type="button"
                    onClick={() => printRtlPdf(doc.content_html)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-800 hover:bg-rose-100"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(doc.id)}
                    className="mr-auto rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                    title="حذف سند"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || "پیش‌نمایش سند"}
        maxWidth="max-w-4xl"
      >
        {previewDoc && (
          <div className="space-y-3">
            <iframe
              title={previewDoc.title}
              srcDoc={previewDoc.content_html}
              className="h-[520px] w-full rounded-xl border border-[var(--border-color)] bg-white"
            />
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => downloadRtlWordDoc(`doc-${previewDoc.id}`, previewDoc.content_html)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 font-bold text-white hover:bg-sky-700"
              >
                <FileText className="h-4 w-4" />
                دریافت فایل Word فارسی
              </button>
              <button
                type="button"
                onClick={() => printRtlPdf(previewDoc.content_html)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700"
              >
                <Printer className="h-4 w-4" />
                چاپ / دریافت PDF فارسی
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
