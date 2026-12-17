'use client';

import type { MatchingResultDto } from '@campusjob/contracts';

const names = { R: 'Kỹ năng bắt buộc', P: 'Kỹ năng ưu tiên', E: 'Kinh nghiệm', D: 'Học vấn (từ khóa)', J: 'Độ phủ từ khóa CV', S: 'Tương đồng nội dung' };
const reasons: Record<string, string> = {
  EMBEDDING_UNAVAILABLE: 'Dịch vụ tính điểm chưa sẵn sàng; hệ thống sẽ thử lại.',
  PGVECTOR_UNAVAILABLE: 'Chưa có kết quả hoàn chỉnh; hệ thống đang hiển thị điểm tạm.',
  RETRY_EXHAUSTED: 'Đã thử 5 lần chưa thành công. Có thể yêu cầu xử lý lại khi dịch vụ sẵn sàng.',
  INPUT_NOT_CAPTURED: 'Hồ sơ cũ chưa lưu bản chụp JD và chính sách chấm điểm.',
  INSUFFICIENT_DATA: 'CV hoặc mô tả công việc thiếu nội dung chuyên môn.',
  INVALID_POLICY: 'Chính sách chấm điểm không hợp lệ.', VECTOR_NOT_READY: 'Đang chờ xử lý điểm phù hợp.',
  NATIVE_VECTOR_UNAVAILABLE: 'Chưa có kết quả hoàn chỉnh; hệ thống đang hiển thị điểm tạm.',
};

export function matchingLabel(score?: MatchingResultDto) {
  if (score?.state === 'AVAILABLE' && typeof score.value === 'number' && Number.isFinite(score.value)) {
    return `${score.value.toFixed(1)}/100`;
  }
  if (score?.state === 'PROVISIONAL' && typeof score.coreScore === 'number' && Number.isFinite(score.coreScore)) {
    return `Tạm tính ${score.coreScore.toFixed(1)}/100`;
  }
  return 'Chưa có điểm';
}
export function MatchingScoreDetails({ score }: { score?: MatchingResultDto }) {
  return <section className="space-y-3 rounded-lg border p-3 text-sm" aria-label="Chi tiết điểm phù hợp">
    <h3 className="font-semibold">Điểm phù hợp: {matchingLabel(score)}</h3>
    {score?.reason && <p role="status">{reasons[score.reason] ?? 'Chưa có kết quả hoàn tất.'}</p>}
    {score?.state === 'AVAILABLE' && <p>{score.classification === 'PHU_HOP' ? 'Phù hợp' : score.classification === 'CAN_NHAC' ? 'Cần cân nhắc' : 'Chưa phù hợp'}</p>}
    <p className="text-muted-foreground">Điểm tham khảo CV–tin tuyển dụng, không phải xác suất được tuyển. Quyết định thuộc nhà tuyển dụng. GitHub chưa có bằng chứng xác minh nên không tính.</p>
    {score?.evaluatedAt && <p>Hoàn tất lúc: {new Date(score.evaluatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
    {!!score?.factors.length && <>
      <p>Kỹ năng bắt buộc khớp: {score.required.matched}/{score.required.total}. Còn thiếu: {score.required.missing.join(', ') || 'Không có'}.</p>
      <div className="overflow-x-auto"><table className="w-full text-left"><caption className="sr-only">Sáu tiêu chí và đóng góp vào điểm tổng</caption>
        <thead><tr><th scope="col" className="pr-2">Tiêu chí</th><th scope="col" className="px-2 text-right">Điểm</th><th scope="col" className="px-2 text-right">Trọng số</th><th scope="col" className="pl-2 text-right">Đóng góp</th></tr></thead>
        <tbody>{score.factors.map(f => <tr key={f.name}><th scope="row" className="py-1 font-normal">{names[f.name]}{f.status === 'NOT_APPLICABLE' ? ' (không áp dụng)' : f.status === 'MISSING_EVIDENCE' ? ' (thiếu minh chứng)' : ''}</th>
          <td className="whitespace-nowrap px-2 text-right tabular-nums">{f.score.toFixed(2)}</td><td className="whitespace-nowrap px-2 text-right tabular-nums">{(f.effectiveWeight * 100).toFixed(2)}%</td><td className="whitespace-nowrap pl-2 text-right tabular-nums">{f.weightedContribution.toFixed(2)}</td></tr>)}</tbody>
      </table></div>
      <p className="text-muted-foreground">Học vấn chỉ xét từ khóa; chưa xác minh cấp bằng. Độ phủ từ khóa dùng toàn CV, chưa đánh giá riêng chất lượng dự án.</p>

    </>}
  </section>;
}
