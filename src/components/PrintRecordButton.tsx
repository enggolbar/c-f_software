import React from 'react';
import { Printer } from 'lucide-react';

export interface PrintField {
  label: string;
  value: string | number;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] || char);
}

export function printRecord(title: string, reference: string, fields: PrintField[]) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  const rows = fields.map(({ label, value }) =>
    `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(String(value ?? '—')).replace(/\n/g, '<br>')}</td></tr>`
  ).join('');
  const generatedAt = new Date().toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' });
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)} - ${escapeHtml(reference)}</title>
    <style>
      @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font-family:"Noto Sans Bengali",Arial,sans-serif;color:#172033;margin:0;font-size:12px}
      header{border-bottom:2px solid #12345b;padding-bottom:14px;margin-bottom:22px}header strong{font-size:20px;color:#12345b}header p{margin:5px 0 0;color:#64748b}
      h1{font-size:18px;margin:0 0 4px} .ref{font-size:13px;color:#475569;margin:0 0 20px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:9px 11px;text-align:left;vertical-align:top;line-height:1.5}
      th{width:32%;background:#f1f5f9;font-weight:600}.footer{border-top:1px solid #cbd5e1;margin-top:28px;padding-top:10px;color:#64748b;font-size:10px;display:flex;justify-content:space-between}
      .actions{margin-top:20px}.actions button{border:0;background:#12345b;color:white;border-radius:5px;padding:9px 14px;cursor:pointer}@media print{.actions{display:none}}
    </style></head><body><header><strong>ANZ C&amp;F ERP</strong><p>Clearing &amp; Forwarding Management · Bangladesh</p></header>
      <h1>${escapeHtml(title)}</h1><p class="ref">Reference: <strong>${escapeHtml(reference)}</strong></p><table><tbody>${rows}</tbody></table>
      <div class="footer"><span>Generated from ANZ C&amp;F ERP</span><span>${escapeHtml(generatedAt)} · Asia/Dhaka</span></div>
      <div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div>
      <script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250));</script></body></html>`);
  printWindow.document.close();
}

export const PrintRecordButton: React.FC<{
  title: string;
  reference: string;
  fields: PrintField[];
}> = ({ title, reference, fields }) => {
  return (
    <button
      type="button"
      onClick={() => printRecord(title, reference, fields)}
      title={`Print ${title} / save as PDF`}
      aria-label={`Print ${title} ${reference}`}
      className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
    >
      <Printer className="w-3.5 h-3.5" />
      <span>Print</span>
    </button>
  );
};
