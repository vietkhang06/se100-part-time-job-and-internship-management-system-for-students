import * as React from 'react';
import { Search, RotateCcw, Filter, X } from 'lucide-react';
import { JobType } from '@campusjob/contracts';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { JOB_TYPE_MAP } from '@/lib/m03-labels';
import type { PublicJobFilterParams } from '@/lib/m03-api';

const CITIES = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Cần Thơ', 'Hải Phòng', 'Bình Dương'] as const;
const INDUSTRIES = [
  'Công nghệ thông tin',
  'Marketing / Truyền thông',
  'Bán hàng / Dịch vụ',
  'Giáo dục / Đào tạo',
  'Tài chính / Kế toán',
  'Thiết kế / Sáng tạo',
] as const;
const SCHEDULES = [
  { value: 'Ca sáng', label: 'Ca sáng' },
  { value: 'Ca chiều', label: 'Ca chiều' },
  { value: 'Ca tối', label: 'Ca tối' },
  { value: 'Cuối tuần', label: 'Cuối tuần' },
  { value: 'Linh hoạt', label: 'Linh hoạt theo lịch học' },
] as const;

export interface JobFilterBarProps {
  filters: PublicJobFilterParams;
  onFilterChange: (newFilters: PublicJobFilterParams) => void;
  onReset: () => void;
  isLoading?: boolean;
  layout?: 'horizontal' | 'sidebar';
}

export function JobFilterBar({
  filters,
  onFilterChange,
  onReset,
  isLoading = false,
  layout = 'horizontal',
}: JobFilterBarProps) {
  const [localKeyword, setLocalKeyword] = React.useState(filters.keyword || '');
  const [showAdvanced, setShowAdvanced] = React.useState(false);

  React.useEffect(() => {
    setLocalKeyword(filters.keyword || '');
  }, [filters.keyword]);

  const hasActiveFilters = Boolean(
    filters.keyword ||
      filters.industry ||
      filters.city ||
      filters.type ||
      filters.salaryMin ||
      filters.salaryMax ||
      filters.schedule,
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onFilterChange({
      ...filters,
      keyword: localKeyword.trim() || undefined,
      page: 1,
    });
  };

  const handleSelectChange = (key: keyof PublicJobFilterParams, val: string) => {
    onFilterChange({
      ...filters,
      [key]: val ? val : undefined,
      page: 1,
    });
  };

  const activeChips: Array<{ key: keyof PublicJobFilterParams; label: string }> = [];
  if (filters.keyword) activeChips.push({ key: 'keyword', label: `Từ khóa: ${filters.keyword}` });
  if (filters.city) activeChips.push({ key: 'city', label: `Địa điểm: ${filters.city}` });
  if (filters.type) {
    activeChips.push({
      key: 'type',
      label: `Hình thức: ${JOB_TYPE_MAP[filters.type as JobType] || filters.type}`,
    });
  }
  if (filters.industry) activeChips.push({ key: 'industry', label: `Ngành: ${filters.industry}` });
  if (filters.schedule) activeChips.push({ key: 'schedule', label: `Lịch: ${filters.schedule}` });

  const filterSelectFields = (
    <div
      className={
        layout === 'sidebar'
          ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1'
          : 'pt-3 border-t border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in-50 duration-150'
      }
    >
      <Select
        label="Hình thức làm việc"
        value={filters.type || ''}
        onChange={(e) => handleSelectChange('type', e.target.value)}
        aria-label="Hình thức làm việc"
      >
        <option value="">Tất cả hình thức</option>
        <option value={JobType.PART_TIME}>{JOB_TYPE_MAP[JobType.PART_TIME]}</option>
        <option value={JobType.INTERNSHIP}>{JOB_TYPE_MAP[JobType.INTERNSHIP]}</option>
        <option value={JobType.FULL_TIME}>{JOB_TYPE_MAP[JobType.FULL_TIME]}</option>
      </Select>

      <Select
        label="Địa điểm / Thành phố"
        value={filters.city || ''}
        onChange={(e) => handleSelectChange('city', e.target.value)}
        aria-label="Thành phố"
      >
        <option value="">Tất cả địa điểm</option>
        {filters.city && !CITIES.includes(filters.city as (typeof CITIES)[number]) && (
          <option value={filters.city}>{filters.city}</option>
        )}
        {CITIES.map((cityName) => (
          <option key={cityName} value={cityName}>
            {cityName}
          </option>
        ))}
      </Select>

      <Select
        label="Ngành nghề"
        value={filters.industry || ''}
        onChange={(e) => handleSelectChange('industry', e.target.value)}
        aria-label="Ngành nghề"
      >
        <option value="">Tất cả ngành nghề</option>
        {filters.industry && !INDUSTRIES.includes(filters.industry as (typeof INDUSTRIES)[number]) && (
          <option value={filters.industry}>{filters.industry}</option>
        )}
        {INDUSTRIES.map((industryName) => (
          <option key={industryName} value={industryName}>
            {industryName}
          </option>
        ))}
      </Select>

      <Select
        label="Lịch làm việc"
        value={filters.schedule || ''}
        onChange={(e) => handleSelectChange('schedule', e.target.value)}
        aria-label="Lịch làm việc"
      >
        <option value="">Mọi khung giờ</option>
        {SCHEDULES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
    </div>
  );

  return (
    <div className="bg-card border border-border rounded-xl p-4 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">Bộ lọc tìm kiếm</span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>

      {/* Keyword search */}
      <form
        onSubmit={handleSearchSubmit}
        className={layout === 'sidebar' ? 'space-y-2.5' : 'flex flex-col sm:flex-row gap-3'}
      >
        <div className="relative flex-1">
          <Input
            placeholder="Chức danh, từ khóa, công ty..."
            value={localKeyword}
            onChange={(e) => setLocalKeyword(e.target.value)}
            className="w-full"
            aria-label="Từ khóa tìm kiếm"
          />
        </div>

        <div className={layout === 'sidebar' ? 'flex items-center gap-2' : 'flex items-center gap-2'}>
          <Button
            type="submit"
            variant="primary"
            disabled={isLoading}
            className={layout === 'sidebar' ? 'gap-2 flex-1' : 'gap-2 shrink-0'}
          >
            <Search className="w-4 h-4" />
            <span>Tìm kiếm</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            className={layout === 'sidebar' ? 'gap-2 shrink-0 lg:hidden' : 'gap-2 shrink-0'}
            onClick={() => setShowAdvanced(!showAdvanced)}
            aria-expanded={showAdvanced}
            aria-label="Bộ lọc nâng cao"
          >
            <Filter className="w-4 h-4" />
            <span className="hidden sm:inline">Bộ lọc</span>
          </Button>
        </div>
      </form>

      {layout === 'sidebar' ? (
        <div className={showAdvanced ? 'block pt-3 border-t border-border' : 'hidden lg:block lg:pt-3 lg:border-t lg:border-border'}>
          {filterSelectFields}
        </div>
      ) : (
        showAdvanced && filterSelectFields
      )}

      {activeChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border" aria-label="Bộ lọc đang áp dụng">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => handleSelectChange(chip.key, '')}
              className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
              aria-label={`Bỏ lọc ${chip.label}`}
            >
              <span className="truncate max-w-[200px]">{chip.label}</span>
              <X className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
