import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ApprovalRequest, ApprovalStatus } from '../types';
import { getLocalApprovalAttachment } from '../utils/aiDocumentClient';
import { exportElementToPdf } from '../utils/pdfExport';
import type { ApprovalDecisionInput } from '../store/useAppStore';

interface PriceApprovalMemoModalProps {
  request: ApprovalRequest;
  onClose: () => void;
  onSaveDecision: (id: string, decision: ApprovalDecisionInput) => void;
  onCopySuccess?: (msg: string) => void;
}

const CheckboxMark: React.FC<{ checked: boolean; label: string }> = ({ checked, label }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center w-3.5 h-3.5 border text-[10px] leading-none font-bold ${
        checked ? 'border-[#C91E24] bg-[#C91E24] text-white' : 'border-gray-500 bg-white text-transparent'
      }`}
    >
      ✓
    </span>
    <span>{label}</span>
  </span>
);

export const PriceApprovalMemoModal: React.FC<PriceApprovalMemoModalProps> = ({
  request,
  onClose,
  onSaveDecision,
  onCopySuccess,
}) => {
  const localAtt = getLocalApprovalAttachment(request.id);
  const [decisionStatus, setDecisionStatus] = useState<ApprovalStatus>(
    request.status === 'รออนุมัติ' ? 'อนุมัติแล้ว' : request.status
  );
  const [approvedPrice, setApprovedPrice] = useState<string>(
    request.approvedPrice || String(request.requestedPrice || '')
  );
  const [approvedDateRange, setApprovedDateRange] = useState<string>(
    request.approvedDateRange || request.dateRange || ''
  );
  const [approvalNote, setApprovalNote] = useState<string>(request.approvalNote || '');
  const [showDecisionEditor, setShowDecisionEditor] = useState(request.status === 'รออนุมัติ');
  const [copiedLine, setCopiedLine] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const printSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDecisionStatus(request.status === 'รออนุมัติ' ? 'อนุมัติแล้ว' : request.status);
    setApprovedPrice(request.approvedPrice || String(request.requestedPrice || ''));
    setApprovedDateRange(request.approvedDateRange || request.dateRange || '');
    setApprovalNote(request.approvalNote || '');
  }, [request]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-approval-memo');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      cleanup();
      window.removeEventListener('afterprint', cleanup);
    };
  }, []);

  const items =
    request.priceItems && request.priceItems.length > 0
      ? request.priceItems
      : [
          {
            product: request.product,
            announcedPrice: request.announcedPrice,
            customerTargetPrice: request.requestedPrice,
            requestedPrice: request.requestedPrice,
          },
        ];

  const isKeepOldPrice =
    request.requestType === 'ขอยืนราคาเดิม' || request.requestType === 'ยืนราคาทั้งสัปดาห์';
  const isLowerPrice =
    request.requestType === 'ขอราคาต่ำกว่าราคาประกาศ' ||
    request.requestType === 'ขอราคาต่างจากประกาศ';
  const isOtherType = request.requestType === 'อื่น ๆ';

  const isVerbal = request.marketSourceFlag === 'verbal' || request.marketSourceFlag === 'both';
  const isCompetitorFlag =
    request.marketSourceFlag === 'competitor' || request.marketSourceFlag === 'both';

  const evType = request.evidenceType || (request.attachmentName ? 'other' : 'none');

  const handleDownloadPdf = async () => {
    if (!printSheetRef.current || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      const fileBase = `${request.docNumber || 'SF-SPA'}-${request.customer || 'approval'}`;
      await exportElementToPdf(printSheetRef.current, `${fileBase}.pdf`);
      onCopySuccess?.('ดาวน์โหลดไฟล์ PDF เรียบร้อยแล้ว');
    } catch {
      onCopySuccess?.('ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองปุ่มพิมพ์แทน');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handlePrintPdf = () => {
    document.body.classList.add('printing-approval-memo');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-approval-memo');
      }, 800);
    }, 80);
  };

  const handleCopyForLine = async () => {
    const itemsText = items
      .map(
        (it, idx) =>
          `${idx + 1}. ${it.product}: ประกาศ ${it.announcedPrice} บ. | ลูกค้าขอ ${it.customerTargetPrice} บ. | เสนออนุมัติ ${it.requestedPrice} บ./กก.`
      )
      .join('\n');

    const lines = [
      `📄 บันทึกข้อความ S&F-SPA (${request.docNumber || request.id})`,
      `วันที่: ${request.docDate || '-'}`,
      `เรื่อง: ขออนุมัติยืนราคา / ราคาขายพิเศษ`,
      `เรียน: คุณนรินทร์ ยุรยาตร์สัมพันธ์`,
      `ผู้เสนอ: ${request.requesterName || 'ฝ่ายขาย SIAM FEED & FOOD'}${request.salesZone ? ` (${request.salesZone})` : ''}`,
      `ลูกค้า: ${request.customer}${request.customerContact ? ` (${request.customerContact})` : ''}`,
      `ประเภทคำขอ: ${request.requestType || 'ขอราคาต่ำกว่าราคาประกาศ'}${request.requestTypeOther ? ` (${request.requestTypeOther})` : ''}`,
      `รายละเอียดราคา:`,
      itemsText,
      ...(request.expectedQty ? [`ปริมาณคาดการณ์: ${request.expectedQty}`] : []),
      `ช่วงเวลาที่ขอใช้ราคา: ${request.dateRange}`,
      ...(request.marketSource
        ? [
            `ข้อมูลอ้างอิงตลาด/คู่แข่ง: ${request.marketSource}${request.marketRefPrice ? ` @ ${request.marketRefPrice} บ./กก.` : ''}${request.marketRefProduct ? ` (${request.marketRefProduct})` : ''}`,
          ]
        : []),
      `เหตุผล: ${request.reason}`,
      ...(request.attachmentSummary ? [`สรุปไฟล์แนบ: ${request.attachmentSummary}`] : []),
      `สถานะปัจจุบัน: ${request.status}`,
      ...(request.status !== 'รออนุมัติ'
        ? [
            `ผลพิจารณา: ${request.approvedPrice ? `อนุมัติ ${request.approvedPrice} บ./กก.` : request.status}${request.approvedDateRange ? ` (${request.approvedDateRange})` : ''}`,
            ...(request.approvalNote ? [`เงื่อนไข/หมายเหตุ: ${request.approvalNote}`] : []),
          ]
        : ['กรุณาพิจารณาอนุมัติด้วยครับ/ค่ะ']),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopiedLine(true);
      onCopySuccess?.('คัดลอกข้อความ S&F-SPA สำหรับส่ง LINE คุณนรินทร์แล้ว');
      setTimeout(() => setCopiedLine(false), 2500);
    } catch {
      onCopySuccess?.('ไม่สามารถเข้าถึงคลิปบอร์ดอัตโนมัติ กรุณากดพิมพ์เป็น PDF แทน');
    }
  };

  const handleSaveDecisionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveDecision(request.id, {
      status: decisionStatus,
      approvedPrice: approvedPrice.trim(),
      approvedDateRange: approvedDateRange.trim(),
      approvalNote: approvalNote.trim(),
      approvedBy: 'คุณนรินทร์ ยุรยาตร์สัมพันธ์',
    });
    setShowDecisionEditor(false);
  };

  const emptyPadRows = Math.max(0, 3 - items.length);

  const modalContent = (
    <div
      id="approval-memo-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="บันทึกข้อความขออนุมัติยืนราคา / ราคาขายพิเศษ"
      className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="approval-memo-shell"
        className="w-full max-w-4xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-xl border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl overflow-hidden my-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (Hidden when printing) */}
        <div className="no-print bg-[#1F2937] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-title text-title-md truncate">
              บันทึกข้อความ {request.docNumber || 'S&F-SPA'} — {request.customer}
            </h3>
            <p className="font-label text-label-sm text-white/75 truncate">
              เรียน คุณนรินทร์ ยุรยาตร์สัมพันธ์ • สถานะ: {request.status}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyForLine()}
              className="min-h-[38px] px-3 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-label text-label-sm flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">content_copy</span>
              <span>{copiedLine ? 'คัดลอกแล้ว' : 'คัดลอกส่ง LINE'}</span>
            </button>
            <button
              type="button"
              disabled={isDownloadingPdf}
              onClick={() => void handleDownloadPdf()}
              className="min-h-[38px] px-3 rounded-md bg-[#C91E24] hover:bg-[#AF101A] text-white font-label text-label-sm flex items-center gap-1.5 disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isDownloadingPdf ? 'hourglass_top' : 'download'}
              </span>
              <span>{isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลดไฟล์ PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="min-h-[38px] px-3 rounded-md bg-white/15 hover:bg-white/25 text-white font-label text-label-sm flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">print</span>
              <span>พิมพ์</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDecisionEditor((v) => !v)}
              className="min-h-[38px] px-3 rounded-md bg-white/15 hover:bg-white/25 text-white font-label text-label-sm flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[18px]">edit_document</span>
              <span>ส่วนที่ 05 อนุมัติ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างบันทึกข้อความ"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Interactive Section 05 Decision Editor (for Khun Narin / Supervisor, non-printing) */}
        {showDecisionEditor && (
          <form
            onSubmit={handleSaveDecisionSubmit}
            className="no-print bg-amber-50 dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                บันทึกผลการพิจารณาอนุมัติ (ส่วนที่ 05 — คุณนรินทร์ ยุรยาตร์สัมพันธ์)
              </span>
              <button
                type="button"
                onClick={() => setShowDecisionEditor(false)}
                className="font-label text-label-sm underline text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                ซ่อนแถบแก้ไข
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { value: 'อนุมัติแล้ว', label: 'อนุมัติ' },
                  { value: 'อนุมัติโดยมีเงื่อนไข', label: 'อนุมัติโดยมีเงื่อนไข' },
                  { value: 'ขอข้อมูลเพิ่มเติม', label: 'ขอข้อมูลเพิ่มเติม' },
                  { value: 'ไม่อนุมัติ', label: 'ไม่อนุมัติ' },
                ] as { value: ApprovalStatus; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDecisionStatus(opt.value)}
                  className={`min-h-[38px] px-2.5 rounded-md font-label text-label-sm border transition-colors ${
                    decisionStatus === opt.value
                      ? 'bg-[#C91E24] text-white border-[#C91E24]'
                      : 'bg-white dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={approvedPrice}
                onChange={(e) => setApprovedPrice(e.target.value)}
                placeholder="ราคาที่อนุมัติ (บาท/กก.)"
                className="min-h-[40px] px-3 rounded-md bg-white dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              />
              <input
                type="text"
                value={approvedDateRange}
                onChange={(e) => setApprovedDateRange(e.target.value)}
                placeholder="ระยะเวลาอนุมัติ เช่น 29 พ.ย. – 5 ธ.ค."
                className="min-h-[40px] px-3 rounded-md bg-white dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              />
              <input
                type="text"
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                placeholder="เงื่อนไข / หมายเหตุการอนุมัติ"
                className="min-h-[40px] px-3 rounded-md bg-white dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white font-label text-label-lg"
              >
                บันทึกผลการพิจารณาลงใบขออนุมัติ
              </button>
            </div>
          </form>
        )}

        {/* Official A4 Printable Document Sheet (SIAM FEED & FOOD S&F-SPA) */}
        <div id="approval-memo-sheet-wrap" className="p-3 sm:p-5 bg-gray-100">
          <div
            ref={printSheetRef}
            id="approval-memo-print-root"
            style={{ backgroundColor: '#ffffff', color: '#111827', colorScheme: 'light' }}
            className="bg-white text-[#111827] max-w-[794px] mx-auto border border-gray-300 shadow-sm p-4 sm:p-6 font-body text-[12px] leading-[1.45]"
          >
            {/* Header Strip */}
            <div className="grid grid-cols-12">
              <div className="col-span-8 bg-[#C91E24] text-white px-3 py-1.5 font-bold tracking-wide text-[14px]">
                SIAM FEED &amp; FOOD
              </div>
              <div className="col-span-4 bg-[#1F2937] text-white px-3 py-1.5 text-right font-semibold text-[11px] flex items-center justify-end">
                เอกสารภายในบริษัท
              </div>
            </div>

            {/* Memo Title + Blush Subtitle Band */}
            <div className="text-center pt-2 pb-1.5">
              <h1 className="text-[20px] font-bold text-[#111827] tracking-tight">บันทึกข้อความ</h1>
            </div>
            <div className="bg-[#FCE8E8] text-[#991B1B] text-center font-bold py-1 text-[13px] border-y border-[#F5C6C8]">
              ขออนุมัติยืนราคา / ราคาขายพิเศษ
            </div>

            {/* Doc Metadata Grid */}
            <table className="w-full border-collapse mt-2 text-[11.5px]">
              <tbody>
                <tr>
                  <td className="border border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[16%]">
                    เลขที่เอกสาร
                  </td>
                  <td className="border border-gray-300 px-2 py-1 w-[34%] font-mono">
                    {request.docNumber || 'S&F-SPA-____________'}
                  </td>
                  <td className="border border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[14%]">
                    วันที่
                  </td>
                  <td className="border border-gray-300 px-2 py-1 w-[36%] font-mono">
                    {request.docDate || '____ / ____ / ______'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-gray-300 bg-gray-50 font-semibold px-2 py-1">
                    เรื่อง
                  </td>
                  <td className="border border-gray-300 px-2 py-1">
                    ขออนุมัติยืนราคา / ราคาขายพิเศษ
                  </td>
                  <td className="border border-gray-300 bg-gray-50 font-semibold px-2 py-1">
                    เรียน
                  </td>
                  <td className="border border-gray-300 px-2 py-1 font-semibold">
                    คุณนรินทร์ ยุรยาตร์สัมพันธ์
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Section 01 */}
            <div className="mt-2.5 border border-gray-300">
              <div className="flex items-center bg-[#F9F3F3] border-b border-gray-300">
                <span className="bg-[#C91E24] text-white font-bold px-3 py-1 text-[12px] min-w-[44px] text-center">
                  01
                </span>
                <span className="px-2.5 py-1 font-bold text-[#111827] text-[12px]">
                  ผู้เสนอเรื่องและข้อมูลลูกค้า
                </span>
              </div>
              <table className="w-full border-collapse text-[11.5px]">
                <tbody>
                  <tr>
                    <td className="border-b border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[20%]">
                      ผู้เสนอขออนุมัติ
                    </td>
                    <td className="border-b border-r border-gray-300 px-2 py-1 w-[30%]">
                      {request.requesterName || 'ฝ่ายขาย SIAM FEED & FOOD'}
                    </td>
                    <td className="border-b border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[20%]">
                      ลูกค้า / ชื่อร้าน
                    </td>
                    <td className="border-b border-gray-300 px-2 py-1 w-[30%] font-semibold">
                      {request.customer}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1">
                      ศูนย์ / เขตการขาย
                    </td>
                    <td className="border-r border-gray-300 px-2 py-1">
                      {request.salesZone || '-'}
                    </td>
                    <td className="border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1">
                      รหัสลูกค้า / เบอร์ติดต่อ
                    </td>
                    <td className="px-2 py-1">{request.customerContact || '-'}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Section 02 */}
            <div className="mt-2.5 border border-gray-300">
              <div className="flex items-center bg-[#F9F3F3] border-b border-gray-300">
                <span className="bg-[#C91E24] text-white font-bold px-3 py-1 text-[12px] min-w-[44px] text-center">
                  02
                </span>
                <span className="px-2.5 py-1 font-bold text-[#111827] text-[12px]">
                  ประเภทคำขอและรายละเอียดราคา
                </span>
              </div>
              <div className="px-2.5 py-1.5 border-b border-gray-300 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
                <span className="font-semibold">ประเภทคำขอ:</span>
                <CheckboxMark checked={isKeepOldPrice} label="ขอยืนราคาเดิม" />
                <CheckboxMark checked={isLowerPrice} label="ขอราคาต่ำกว่าราคาประกาศ" />
                <CheckboxMark
                  checked={isOtherType}
                  label={`อื่น ๆ ${request.requestTypeOther ? `(${request.requestTypeOther})` : '__________'}`}
                />
              </div>
              <table className="w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-[#1F2937] text-white">
                    <th className="border-r border-gray-600 px-2 py-1 text-left font-semibold w-[36%]">
                      สินค้า / ชิ้นส่วนไก่
                    </th>
                    <th className="border-r border-gray-600 px-2 py-1 text-center font-semibold w-[21%]">
                      ราคาประกาศ S&amp;F (บาท/กก.)
                    </th>
                    <th className="border-r border-gray-600 px-2 py-1 text-center font-semibold w-[21%]">
                      ราคาที่ลูกค้าต้องการ (บาท/กก.)
                    </th>
                    <th className="px-2 py-1 text-center font-semibold w-[22%]">
                      ราคาที่เสนอขออนุมัติ (บาท/กก.)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={`${item.product}-${idx}`} className="bg-[#FFFBEB]">
                      <td className="border-b border-r border-gray-300 px-2 py-1 font-semibold">
                        {item.product}
                      </td>
                      <td className="border-b border-r border-gray-300 px-2 py-1 text-center font-mono tabular-nums">
                        {item.announcedPrice}
                      </td>
                      <td className="border-b border-r border-gray-300 px-2 py-1 text-center font-mono tabular-nums">
                        {item.customerTargetPrice}
                      </td>
                      <td className="border-b border-gray-300 px-2 py-1 text-center font-mono font-bold text-[#B91C1C] tabular-nums">
                        {item.requestedPrice}
                      </td>
                    </tr>
                  ))}
                  {Array.from({ length: emptyPadRows }).map((_, idx) => (
                    <tr key={`pad-${idx}`} className="bg-[#FFFDF5]">
                      <td className="border-b border-r border-gray-300 px-2 py-1.5">&nbsp;</td>
                      <td className="border-b border-r border-gray-300 px-2 py-1.5">&nbsp;</td>
                      <td className="border-b border-r border-gray-300 px-2 py-1.5">&nbsp;</td>
                      <td className="border-b border-gray-300 px-2 py-1.5">&nbsp;</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="w-full border-collapse text-[11.5px]">
                <tbody>
                  <tr>
                    <td className="border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[24%]">
                      ปริมาณที่คาดว่าจะซื้อ
                    </td>
                    <td className="border-r border-gray-300 px-2 py-1 w-[26%]">
                      {request.expectedQty || '________ กก. / สัปดาห์'}
                    </td>
                    <td className="border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[22%]">
                      ช่วงเวลาที่ขอใช้ราคา
                    </td>
                    <td className="px-2 py-1 w-[28%]">{request.dateRange}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Section 03 */}
            <div className="mt-2.5 border border-gray-300">
              <div className="flex items-center bg-[#F9F3F3] border-b border-gray-300">
                <span className="bg-[#C91E24] text-white font-bold px-3 py-1 text-[12px] min-w-[44px] text-center">
                  03
                </span>
                <span className="px-2.5 py-1 font-bold text-[#111827] text-[12px]">
                  ข้อมูลราคาอ้างอิงจากตลาด / คู่แข่ง
                </span>
              </div>
              <table className="w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-[#1F2937] text-white">
                    <th className="border-r border-gray-600 px-2 py-1 text-left font-semibold w-[30%]">
                      แหล่งข้อมูล / คู่แข่ง
                    </th>
                    <th className="border-r border-gray-600 px-2 py-1 text-center font-semibold w-[20%]">
                      ราคาอ้างอิง (บาท/กก.)
                    </th>
                    <th className="border-r border-gray-600 px-2 py-1 text-left font-semibold w-[28%]">
                      สินค้า / สเปกที่เปรียบเทียบ
                    </th>
                    <th className="px-2 py-1 text-center font-semibold w-[22%]">
                      วันที่ได้รับข้อมูล
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-[#FFFBEB]">
                    <td className="border-b border-r border-gray-300 px-2 py-1">
                      {request.marketSource || '\u00A0'}
                    </td>
                    <td className="border-b border-r border-gray-300 px-2 py-1 text-center font-mono tabular-nums">
                      {request.marketRefPrice ? request.marketRefPrice : '\u00A0'}
                    </td>
                    <td className="border-b border-r border-gray-300 px-2 py-1">
                      {request.marketRefProduct || '\u00A0'}
                    </td>
                    <td className="border-b border-gray-300 px-2 py-1 text-center font-mono">
                      {request.marketRefDate || '\u00A0'}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="px-2.5 py-1.5 text-[11px] flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-4">
                  <CheckboxMark checked={isVerbal} label="ลูกค้าแจ้งด้วยวาจา" />
                  <CheckboxMark checked={isCompetitorFlag} label="คู่แข่ง / มีหลักฐาน" />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold">หลักฐานประกอบ:</span>
                  <CheckboxMark checked={evType === 'quotation'} label="ใบเสนอราคา" />
                  <CheckboxMark checked={evType === 'chat'} label="ภาพแชต" />
                  <CheckboxMark
                    checked={evType === 'other'}
                    label={`เอกสารอื่น ๆ ${request.evidenceOtherText ? `(${request.evidenceOtherText})` : '________'}`}
                  />
                  <CheckboxMark checked={evType === 'none'} label="ไม่มีหลักฐาน" />
                </div>
              </div>
            </div>

            {/* Section 04 */}
            <div className="mt-2.5 border border-gray-300">
              <div className="flex items-center bg-[#F9F3F3] border-b border-gray-300">
                <span className="bg-[#C91E24] text-white font-bold px-3 py-1 text-[12px] min-w-[44px] text-center">
                  04
                </span>
                <span className="px-2.5 py-1 font-bold text-[#111827] text-[12px]">
                  เหตุผลและข้อมูลประกอบการขออนุมัติ
                </span>
              </div>
              <div className="bg-[#FFFBEB] px-2.5 py-2 min-h-[44px] text-[11.5px]">
                <p>{request.reason}</p>
                {request.attachmentSummary && (
                  <p className="mt-1 text-gray-700 text-[11px]">
                    <span className="font-semibold">สรุปจากเอกสารแนบ:</span> {request.attachmentSummary}
                  </p>
                )}
              </div>
            </div>

            {/* Section 05 */}
            <div className="mt-2.5 border border-gray-300">
              <div className="flex items-center bg-[#F9F3F3] border-b border-gray-300">
                <span className="bg-[#C91E24] text-white font-bold px-3 py-1 text-[12px] min-w-[44px] text-center">
                  05
                </span>
                <span className="px-2.5 py-1 font-bold text-[#111827] text-[12px]">
                  ผลการพิจารณาอนุมัติ
                </span>
              </div>
              <div className="px-2.5 py-1.5 border-b border-gray-300 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11.5px] font-semibold">
                <CheckboxMark checked={request.status === 'อนุมัติแล้ว'} label="อนุมัติ" />
                <CheckboxMark checked={request.status === 'ไม่อนุมัติ'} label="ไม่อนุมัติ" />
                <CheckboxMark
                  checked={request.status === 'อนุมัติโดยมีเงื่อนไข'}
                  label="อนุมัติโดยมีเงื่อนไข"
                />
                <CheckboxMark
                  checked={request.status === 'ขอข้อมูลเพิ่มเติม'}
                  label="ขอข้อมูลเพิ่มเติม"
                />
              </div>
              <table className="w-full border-collapse text-[11.5px]">
                <tbody>
                  <tr>
                    <td className="border-b border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[18%]">
                      ราคาที่อนุมัติ
                    </td>
                    <td className="border-b border-r border-gray-300 px-2 py-1 w-[32%] font-mono">
                      {request.approvedPrice ? `${request.approvedPrice} บาท/กก.` : '____________ บาท/กก.'}
                    </td>
                    <td className="border-b border-r border-gray-300 bg-gray-50 font-semibold px-2 py-1 w-[18%]">
                      ระยะเวลาอนุมัติ
                    </td>
                    <td className="border-b border-gray-300 px-2 py-1 w-[32%]">
                      {request.approvedDateRange || 'ตั้งแต่ ____ / ____ ถึง ____ / ____'}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="bg-[#FFFBEB] px-2.5 py-1.5 min-h-[38px] text-[11px]">
                <span className="font-semibold text-gray-700">เงื่อนไข / หมายเหตุการอนุมัติ: </span>
                <span>{request.approvalNote || ''}</span>
              </div>
            </div>

            {/* Dual Signature Blocks */}
            <div className="mt-3 grid grid-cols-2 border border-gray-300 text-center text-[11.5px]">
              <div className="border-r border-gray-300">
                <div className="bg-gray-100 border-b border-gray-300 font-bold py-1">
                  ผู้เสนอขออนุมัติ
                </div>
                <div className="py-3 px-2 flex flex-col gap-1">
                  <div>ลงชื่อ {request.requesterName || '__________________________'}</div>
                  <div>({request.requesterName || '______________________________'})</div>
                  <div className="font-mono">วันที่ {request.docDate || '____ / ____ / ______'}</div>
                </div>
              </div>
              <div>
                <div className="bg-gray-100 border-b border-gray-300 font-bold py-1">
                  ผู้อนุมัติ
                </div>
                <div className="py-3 px-2 flex flex-col gap-1">
                  <div>
                    ลงชื่อ{' '}
                    {request.status !== 'รออนุมัติ'
                      ? `${request.status} (ในระบบ)`
                      : '__________________________'}
                  </div>
                  <div className="font-semibold">(คุณนรินทร์ ยุรยาตร์สัมพันธ์)</div>
                  <div className="font-mono">
                    วันที่ {request.approvedAtLabel || '____ / ____ / ______'}
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Local Image Evidence Thumbnail */}
            {localAtt?.dataUrl && localAtt.mimeType.startsWith('image/') && (
              <div className="mt-2.5 border border-gray-300 p-2 bg-gray-50">
                <p className="text-[10.5px] font-semibold text-gray-700 mb-1">
                  ภาพหลักฐานแนบ ({localAtt.name}):
                </p>
                <img
                  src={localAtt.dataUrl}
                  alt={localAtt.name}
                  className="max-h-56 w-auto mx-auto border border-gray-300"
                />
              </div>
            )}

            {/* Official Footer Note */}
            <div className="mt-2.5 bg-gray-50 border border-gray-200 px-2.5 py-1.5 text-[10.5px] text-gray-700">
              หมายเหตุ: การเสนอขออนุมัติยังไม่ถือว่าได้รับอนุมัติ ต้องรอผลการพิจารณาก่อนแจ้งยืนยันราคาพิเศษแก่ลูกค้า
            </div>
            <div className="mt-1 text-[10.5px] text-gray-600 flex flex-wrap justify-between gap-2">
              <span>
                เอกสารแนบ (ถ้ามี):{' '}
                {request.attachmentName || 'ใบเสนอราคา / ภาพแชต / หลักฐานราคาคู่แข่ง / เอกสารประกอบอื่น ๆ'}
              </span>
              <span className="font-semibold">SIAM FEED &amp; FOOD | เอกสารภายในบริษัท</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
